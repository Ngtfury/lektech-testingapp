-- CodeSentinel Transactional State Machine & Job Leasing Functions

-- 1. Transactional Exam Attempt Start (prevents duplicate active attempts & enforces server deadlines)
CREATE OR REPLACE FUNCTION public.start_exam_attempt(
  p_exam_id UUID,
  p_student_id UUID,
  p_session_id TEXT
)
RETURNS exam_attempts
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_exam exams%ROWTYPE;
  v_attempt exam_attempts%ROWTYPE;
  v_accom exam_accommodations%ROWTYPE;
  v_platform platform_settings%ROWTYPE;
  v_now TIMESTAMPTZ := NOW();
  v_deadline TIMESTAMPTZ;
  v_extra_minutes INTEGER := 0;
BEGIN
  -- Check platform lock
  SELECT * INTO v_platform FROM platform_settings LIMIT 1;
  IF v_platform.platform_locked THEN
    RAISE EXCEPTION 'PLATFORM_LOCKED: %', COALESCE(v_platform.lock_reason, 'Platform is locked for new entries');
  END IF;

  -- Lock exam row
  SELECT * INTO v_exam FROM exams WHERE id = p_exam_id FOR SHARE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'EXAM_NOT_FOUND';
  END IF;

  IF v_exam.entry_locked OR v_exam.status IN ('DRAFT', 'LOCKED', 'COMPLETED', 'CANCELLED') THEN
    RAISE EXCEPTION 'EXAM_ENTRY_LOCKED';
  END IF;

  IF v_now < v_exam.starts_at THEN
    RAISE EXCEPTION 'EXAM_NOT_OPEN_YET';
  END IF;

  IF v_now > v_exam.ends_at THEN
    RAISE EXCEPTION 'EXAM_ALREADY_ENDED';
  END IF;

  -- Check enrollment
  IF NOT EXISTS (
    SELECT 1 FROM exam_enrollments WHERE exam_id = p_exam_id AND student_id = p_student_id
  ) THEN
    RAISE EXCEPTION 'STUDENT_NOT_ENROLLED';
  END IF;

  -- Check accommodation
  SELECT * INTO v_accom FROM exam_accommodations WHERE exam_id = p_exam_id AND student_id = p_student_id;
  IF FOUND THEN
    v_extra_minutes := v_accom.extra_minutes;
  END IF;

  -- Lock or create attempt row
  SELECT * INTO v_attempt
  FROM exam_attempts
  WHERE exam_id = p_exam_id AND student_id = p_student_id
  FOR UPDATE;

  IF FOUND THEN
    IF v_attempt.status IN ('SUBMITTED', 'AUTO_SUBMITTED', 'TERMINATED') THEN
      RAISE EXCEPTION 'ATTEMPT_ALREADY_FINALIZED';
    END IF;
    -- Resume existing active attempt with new session id
    UPDATE exam_attempts
    SET active_session_id = p_session_id,
        last_heartbeat_at = v_now,
        updated_at = v_now
    WHERE id = v_attempt.id
    RETURNING * INTO v_attempt;
    RETURN v_attempt;
  END IF;

  -- Late entry check for brand new attempt
  IF v_now > v_exam.starts_at + (v_exam.late_entry_minutes || ' minutes')::INTERVAL THEN
    RAISE EXCEPTION 'LATE_ENTRY_WINDOW_EXPIRED';
  END IF;

  -- Compute authoritative server deadline
  IF v_exam.timing_mode = 'FIXED_WINDOW' THEN
    v_deadline := v_exam.ends_at + (v_extra_minutes || ' minutes')::INTERVAL;
  ELSE
    v_deadline := LEAST(
      v_now + ((v_exam.duration_minutes + v_extra_minutes) || ' minutes')::INTERVAL,
      v_exam.ends_at + (v_extra_minutes || ' minutes')::INTERVAL
    );
  END IF;

  INSERT INTO exam_attempts (
    organization_id, exam_id, student_id, status, started_at, deadline_at,
    last_heartbeat_at, active_session_id, media_room_id,
    camera_status, recording_status
  ) VALUES (
    v_exam.organization_id,
    p_exam_id,
    p_student_id,
    'ACTIVE',
    v_now,
    v_deadline,
    v_now,
    p_session_id,
    'attempt-' || gen_random_uuid()::TEXT,
    CASE WHEN v_exam.camera_required AND NOT COALESCE(v_accom.bypass_camera, FALSE) THEN 'ACTIVE' ELSE 'NOT_REQUIRED' END,
    'NOT_STARTED'
  )
  RETURNING * INTO v_attempt;

  RETURN v_attempt;
END;
$$;

-- 2. Idempotent Attempt Finalization
CREATE OR REPLACE FUNCTION public.finalize_exam_attempt(
  p_attempt_id UUID,
  p_final_status attempt_status,
  p_reason TEXT
)
RETURNS exam_attempts
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_attempt exam_attempts%ROWTYPE;
  v_now TIMESTAMPTZ := NOW();
BEGIN
  IF p_final_status NOT IN ('SUBMITTED', 'AUTO_SUBMITTED', 'TERMINATED') THEN
    RAISE EXCEPTION 'INVALID_FINAL_STATUS';
  END IF;

  SELECT * INTO v_attempt FROM exam_attempts WHERE id = p_attempt_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'ATTEMPT_NOT_FOUND';
  END IF;

  -- Idempotency: if already finalized, return as-is without mutating snapshot
  IF v_attempt.status IN ('SUBMITTED', 'AUTO_SUBMITTED', 'TERMINATED') THEN
    RETURN v_attempt;
  END IF;

  -- Freeze latest drafts into final_submissions
  INSERT INTO final_submissions (attempt_id, question_id, language, frozen_source_code, max_marks, frozen_at)
  SELECT
    v_attempt.id,
    eq.question_id,
    COALESCE(cd.language, 'python3'),
    COALESCE(cd.source_code, ''),
    COALESCE(eq.marks_override, qv.max_marks),
    v_now
  FROM exam_questions eq
  JOIN question_versions qv ON qv.id = eq.question_version_id
  LEFT JOIN LATERAL (
    SELECT language, source_code
    FROM code_drafts
    WHERE attempt_id = v_attempt.id AND question_id = eq.question_id
    ORDER BY updated_at DESC
    LIMIT 1
  ) cd ON TRUE
  WHERE eq.exam_id = v_attempt.exam_id
  ON CONFLICT (attempt_id, question_id) DO NOTHING;

  UPDATE exam_attempts
  SET status = p_final_status,
      submission_reason = p_reason,
      finalized_at = v_now,
      warning_deadline_at = NULL,
      updated_at = v_now
  WHERE id = v_attempt.id
  RETURNING * INTO v_attempt;

  -- Schedule recording stop and final grading jobs idempotently
  INSERT INTO background_jobs (job_type, payload, idempotency_key)
  VALUES
    ('STOP_RECORDING', jsonb_build_object('attemptId', v_attempt.id), 'stop-rec-' || v_attempt.id),
    ('GRADE_FINAL_ATTEMPT', jsonb_build_object('attemptId', v_attempt.id), 'grade-final-' || v_attempt.id)
  ON CONFLICT (idempotency_key) DO NOTHING;

  RETURN v_attempt;
END;
$$;

-- 3. Distributed Background Job Lease Acquisition
CREATE OR REPLACE FUNCTION public.acquire_background_jobs(
  p_worker_id TEXT,
  p_batch_size INTEGER DEFAULT 10,
  p_lease_seconds INTEGER DEFAULT 60
)
RETURNS SETOF background_jobs
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
  RETURN QUERY
  WITH next_jobs AS (
    SELECT id
    FROM background_jobs
    WHERE (
      status IN ('PENDING', 'FAILED')
      AND attempts < max_attempts
      AND run_after <= NOW()
    ) OR (
      status = 'RUNNING'
      AND lease_expires_at < NOW()
    )
    ORDER BY run_after ASC
    LIMIT p_batch_size
    FOR UPDATE SKIP LOCKED
  )
  UPDATE background_jobs bj
  SET status = 'RUNNING',
      lease_owner = p_worker_id,
      lease_expires_at = NOW() + (p_lease_seconds || ' seconds')::INTERVAL,
      attempts = bj.attempts + 1,
      updated_at = NOW()
  FROM next_jobs
  WHERE bj.id = next_jobs.id
  RETURNING bj.*;
END;
$$;
