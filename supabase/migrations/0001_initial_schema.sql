-- CodeSentinel Initial Database Schema
-- Normalized PostgreSQL schema for Supabase with UUID primary keys,
-- strict foreign keys, unique constraints, and performance indexes.

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- Enums
DO $$ BEGIN
  CREATE TYPE user_role AS ENUM ('SUPER_ADMIN', 'EXAMINER', 'PROCTOR', 'STUDENT');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE exam_status AS ENUM ('DRAFT', 'SCHEDULED', 'OPEN', 'IN_PROGRESS', 'LOCKED', 'COMPLETED', 'CANCELLED');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE timing_mode AS ENUM ('FIXED_WINDOW', 'INDIVIDUAL_DURATION');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE grading_policy AS ENUM ('LATEST_SUBMISSION', 'HIGHEST_SCORE');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE result_visibility AS ENUM ('HIDDEN', 'MARKS_ONLY', 'FULL_BREAKDOWN');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE attempt_status AS ENUM (
    'NOT_STARTED', 'PRECHECK', 'STARTING', 'ACTIVE',
    'SECURITY_WARNING', 'CONNECTION_INTERRUPTED',
    'SUBMITTING', 'SUBMITTED', 'AUTO_SUBMITTED', 'TERMINATED'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE difficulty_level AS ENUM ('EASY', 'MEDIUM', 'HARD');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE comparison_mode AS ENUM ('EXACT', 'NORMALIZED_WHITESPACE', 'NUMERIC_TOLERANCE');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE execution_verdict AS ENUM (
    'QUEUED', 'PROCESSING', 'ACCEPTED', 'WRONG_ANSWER',
    'COMPILATION_ERROR', 'RUNTIME_ERROR', 'TIME_LIMIT_EXCEEDED',
    'MEMORY_LIMIT_EXCEEDED', 'INTERNAL_ERROR'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE severity_level AS ENUM ('LOW', 'MEDIUM', 'HIGH', 'CRITICAL');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE incident_review_status AS ENUM ('PENDING', 'REVIEWED', 'DISMISSED', 'INVESTIGATING');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- 1. Organizations
CREATE TABLE IF NOT EXISTS organizations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  timezone TEXT NOT NULL DEFAULT 'Asia/Kolkata',
  allow_minor_exams BOOLEAN NOT NULL DEFAULT FALSE,
  minor_exam_authorized_by UUID,
  privacy_policy_url TEXT,
  default_retention_days INTEGER NOT NULL DEFAULT 30 CHECK (default_retention_days > 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. Profiles (linked to auth.users)
CREATE TABLE IF NOT EXISTS profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email TEXT NOT NULL UNIQUE,
  full_name TEXT NOT NULL,
  registration_number TEXT,
  department TEXT,
  semester TEXT,
  division TEXT,
  batch TEXT,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  must_change_password BOOLEAN NOT NULL DEFAULT FALSE,
  mfa_enabled BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_profiles_reg_num ON profiles(registration_number);

-- 3. Organization Memberships
CREATE TABLE IF NOT EXISTS organization_memberships (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  role user_role NOT NULL DEFAULT 'STUDENT',
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (organization_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_org_memberships_user ON organization_memberships(user_id);
CREATE INDEX IF NOT EXISTS idx_org_memberships_org_role ON organization_memberships(organization_id, role);

-- 4. Student Groups
CREATE TABLE IF NOT EXISTS student_groups (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  department TEXT,
  semester TEXT,
  division TEXT,
  batch TEXT,
  created_by UUID REFERENCES profiles(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (organization_id, name)
);

-- 5. Group Members
CREATE TABLE IF NOT EXISTS group_members (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  group_id UUID NOT NULL REFERENCES student_groups(id) ON DELETE CASCADE,
  student_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  added_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (group_id, student_id)
);

-- 6. Platform Settings (singleton per deployment or org)
CREATE TABLE IF NOT EXISTS platform_settings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID REFERENCES organizations(id) ON DELETE CASCADE,
  platform_locked BOOLEAN NOT NULL DEFAULT FALSE,
  lock_reason TEXT,
  locked_at TIMESTAMPTZ,
  locked_by UUID REFERENCES profiles(id),
  default_timezone TEXT NOT NULL DEFAULT 'Asia/Kolkata',
  default_duration_minutes INTEGER NOT NULL DEFAULT 60,
  default_screen_switch_grace_seconds INTEGER NOT NULL DEFAULT 10,
  default_retention_days INTEGER NOT NULL DEFAULT 30,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 7. Exams
CREATE TABLE IF NOT EXISTS exams (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  instructions TEXT NOT NULL DEFAULT '',
  status exam_status NOT NULL DEFAULT 'DRAFT',
  timing_mode timing_mode NOT NULL DEFAULT 'FIXED_WINDOW',
  grading_policy grading_policy NOT NULL DEFAULT 'HIGHEST_SCORE',
  result_visibility result_visibility NOT NULL DEFAULT 'HIDDEN',
  starts_at TIMESTAMPTZ NOT NULL,
  ends_at TIMESTAMPTZ NOT NULL,
  duration_minutes INTEGER NOT NULL DEFAULT 60 CHECK (duration_minutes > 0),
  late_entry_minutes INTEGER NOT NULL DEFAULT 15 CHECK (late_entry_minutes >= 0),
  max_marks INTEGER NOT NULL DEFAULT 100 CHECK (max_marks > 0),
  allowed_languages TEXT[] NOT NULL DEFAULT ARRAY['c', 'cpp', 'python3', 'java', 'javascript'],
  randomize_questions BOOLEAN NOT NULL DEFAULT FALSE,
  proctoring_required BOOLEAN NOT NULL DEFAULT TRUE,
  camera_required BOOLEAN NOT NULL DEFAULT TRUE,
  fullscreen_required BOOLEAN NOT NULL DEFAULT TRUE,
  disable_external_paste BOOLEAN NOT NULL DEFAULT TRUE,
  screen_switch_grace_seconds INTEGER NOT NULL DEFAULT 10 CHECK (screen_switch_grace_seconds >= 0),
  camera_grace_seconds INTEGER NOT NULL DEFAULT 30 CHECK (camera_grace_seconds >= 0),
  network_grace_seconds INTEGER NOT NULL DEFAULT 60 CHECK (network_grace_seconds >= 0),
  max_violations INTEGER NOT NULL DEFAULT 5 CHECK (max_violations > 0),
  max_cumulative_violation_seconds INTEGER NOT NULL DEFAULT 60 CHECK (max_cumulative_violation_seconds > 0),
  max_submission_attempts_per_question INTEGER NOT NULL DEFAULT 25 CHECK (max_submission_attempts_per_question > 0),
  retention_days INTEGER NOT NULL DEFAULT 30 CHECK (retention_days > 0),
  entry_locked BOOLEAN NOT NULL DEFAULT FALSE,
  leaderboard_enabled BOOLEAN NOT NULL DEFAULT FALSE,
  created_by UUID NOT NULL REFERENCES profiles(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CHECK (ends_at > starts_at)
);

CREATE INDEX IF NOT EXISTS idx_exams_org_status ON exams(organization_id, status);
CREATE INDEX IF NOT EXISTS idx_exams_window ON exams(starts_at, ends_at);

-- 8. Exam Enrollments
CREATE TABLE IF NOT EXISTS exam_enrollments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  exam_id UUID NOT NULL REFERENCES exams(id) ON DELETE CASCADE,
  student_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  group_id UUID REFERENCES student_groups(id) ON DELETE SET NULL,
  enrolled_by UUID REFERENCES profiles(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (exam_id, student_id)
);

CREATE INDEX IF NOT EXISTS idx_exam_enrollments_student ON exam_enrollments(student_id);

-- 9. Exam Accommodations
CREATE TABLE IF NOT EXISTS exam_accommodations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  exam_id UUID NOT NULL REFERENCES exams(id) ON DELETE CASCADE,
  student_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  extra_minutes INTEGER NOT NULL DEFAULT 0 CHECK (extra_minutes >= 0),
  bypass_fullscreen BOOLEAN NOT NULL DEFAULT FALSE,
  bypass_camera BOOLEAN NOT NULL DEFAULT FALSE,
  alternative_assessment_note TEXT,
  granted_by UUID NOT NULL REFERENCES profiles(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (exam_id, student_id)
);

-- 10. Questions
CREATE TABLE IF NOT EXISTS questions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  slug TEXT NOT NULL,
  current_version_id UUID,
  created_by UUID NOT NULL REFERENCES profiles(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (organization_id, slug)
);

-- 11. Question Versions (immutable snapshot per version)
CREATE TABLE IF NOT EXISTS question_versions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  question_id UUID NOT NULL REFERENCES questions(id) ON DELETE CASCADE,
  version_number INTEGER NOT NULL DEFAULT 1,
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  difficulty difficulty_level NOT NULL DEFAULT 'MEDIUM',
  topic_tags TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  input_format TEXT NOT NULL DEFAULT '',
  output_format TEXT NOT NULL DEFAULT '',
  constraints TEXT NOT NULL DEFAULT '',
  examples JSONB NOT NULL DEFAULT '[]'::JSONB,
  max_marks INTEGER NOT NULL DEFAULT 20 CHECK (max_marks > 0),
  time_limit_ms INTEGER NOT NULL DEFAULT 2000 CHECK (time_limit_ms > 0),
  memory_limit_kb INTEGER NOT NULL DEFAULT 262144 CHECK (memory_limit_kb > 0),
  comparison_mode comparison_mode NOT NULL DEFAULT 'NORMALIZED_WHITESPACE',
  numeric_tolerance DOUBLE PRECISION,
  supported_languages TEXT[] NOT NULL DEFAULT ARRAY['c', 'cpp', 'python3', 'java', 'javascript'],
  reference_solution TEXT,
  created_by UUID REFERENCES profiles(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (question_id, version_number)
);

-- 12. Test Cases (hidden test cases protected by RLS)
CREATE TABLE IF NOT EXISTS test_cases (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  question_version_id UUID NOT NULL REFERENCES question_versions(id) ON DELETE CASCADE,
  input TEXT NOT NULL,
  expected_output TEXT NOT NULL,
  is_hidden BOOLEAN NOT NULL DEFAULT TRUE,
  weight INTEGER NOT NULL DEFAULT 1 CHECK (weight > 0),
  order_index INTEGER NOT NULL DEFAULT 0
);

CREATE INDEX IF NOT EXISTS idx_test_cases_qv ON test_cases(question_version_id, is_hidden);

-- 13. Code Templates
CREATE TABLE IF NOT EXISTS code_templates (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  question_version_id UUID NOT NULL REFERENCES question_versions(id) ON DELETE CASCADE,
  language TEXT NOT NULL,
  starter_code TEXT NOT NULL,
  UNIQUE (question_version_id, language)
);

-- 14. Exam Questions (pins specific question_version_id to an exam)
CREATE TABLE IF NOT EXISTS exam_questions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  exam_id UUID NOT NULL REFERENCES exams(id) ON DELETE CASCADE,
  question_id UUID NOT NULL REFERENCES questions(id) ON DELETE RESTRICT,
  question_version_id UUID NOT NULL REFERENCES question_versions(id) ON DELETE RESTRICT,
  order_index INTEGER NOT NULL DEFAULT 0,
  marks_override INTEGER CHECK (marks_override > 0),
  UNIQUE (exam_id, question_id)
);

-- 15. Exam Attempts
CREATE TABLE IF NOT EXISTS exam_attempts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  exam_id UUID NOT NULL REFERENCES exams(id) ON DELETE CASCADE,
  student_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  status attempt_status NOT NULL DEFAULT 'NOT_STARTED',
  started_at TIMESTAMPTZ,
  deadline_at TIMESTAMPTZ,
  last_heartbeat_at TIMESTAMPTZ,
  current_question_id UUID REFERENCES questions(id),
  active_session_id TEXT,
  violation_count INTEGER NOT NULL DEFAULT 0,
  cumulative_violation_seconds INTEGER NOT NULL DEFAULT 0,
  warning_deadline_at TIMESTAMPTZ,
  warning_incident_id UUID,
  camera_status TEXT NOT NULL DEFAULT 'NOT_REQUIRED',
  network_status TEXT NOT NULL DEFAULT 'ONLINE',
  media_room_id TEXT,
  recording_status TEXT NOT NULL DEFAULT 'NOT_STARTED',
  submission_reason TEXT,
  finalized_at TIMESTAMPTZ,
  marked_for_review_ids UUID[] NOT NULL DEFAULT ARRAY[]::UUID[],
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (exam_id, student_id)
);

CREATE INDEX IF NOT EXISTS idx_exam_attempts_exam_status ON exam_attempts(exam_id, status);
CREATE INDEX IF NOT EXISTS idx_exam_attempts_student ON exam_attempts(student_id);
CREATE INDEX IF NOT EXISTS idx_exam_attempts_warning_deadline ON exam_attempts(warning_deadline_at) WHERE status = 'SECURITY_WARNING';

-- 16. Attempt Sessions (tracks active browser session to prevent competing tabs/devices)
CREATE TABLE IF NOT EXISTS attempt_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  attempt_id UUID NOT NULL REFERENCES exam_attempts(id) ON DELETE CASCADE,
  session_token TEXT NOT NULL UNIQUE,
  user_agent TEXT,
  ip_address TEXT,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  last_seen_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 17. Code Drafts (autosaved code with optimistic concurrency version)
CREATE TABLE IF NOT EXISTS code_drafts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  attempt_id UUID NOT NULL REFERENCES exam_attempts(id) ON DELETE CASCADE,
  question_id UUID NOT NULL REFERENCES questions(id) ON DELETE CASCADE,
  language TEXT NOT NULL,
  source_code TEXT NOT NULL,
  version INTEGER NOT NULL DEFAULT 1,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (attempt_id, question_id, language)
);

-- 18. Execution Jobs (Judge0 async job tracking)
CREATE TABLE IF NOT EXISTS execution_jobs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  attempt_id UUID NOT NULL REFERENCES exam_attempts(id) ON DELETE CASCADE,
  student_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  question_id UUID NOT NULL REFERENCES questions(id) ON DELETE CASCADE,
  language TEXT NOT NULL,
  mode TEXT NOT NULL CHECK (mode IN ('RUN_CUSTOM', 'RUN_PUBLIC', 'SUBMIT')),
  external_token TEXT,
  status execution_verdict NOT NULL DEFAULT 'QUEUED',
  idempotency_key TEXT UNIQUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  completed_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_execution_jobs_attempt ON execution_jobs(attempt_id, created_at DESC);

-- 19. Execution Results
CREATE TABLE IF NOT EXISTS execution_results (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  execution_job_id UUID NOT NULL REFERENCES execution_jobs(id) ON DELETE CASCADE,
  test_case_id UUID REFERENCES test_cases(id) ON DELETE SET NULL,
  is_hidden BOOLEAN NOT NULL DEFAULT FALSE,
  verdict execution_verdict NOT NULL,
  stdout TEXT,
  stderr TEXT,
  compile_output TEXT,
  execution_time_ms INTEGER,
  memory_kb INTEGER,
  score_awarded DOUBLE PRECISION NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 20. Code Submissions
CREATE TABLE IF NOT EXISTS code_submissions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  attempt_id UUID NOT NULL REFERENCES exam_attempts(id) ON DELETE CASCADE,
  exam_id UUID NOT NULL REFERENCES exams(id) ON DELETE CASCADE,
  student_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  question_id UUID NOT NULL REFERENCES questions(id) ON DELETE CASCADE,
  execution_job_id UUID REFERENCES execution_jobs(id) ON DELETE SET NULL,
  language TEXT NOT NULL,
  source_code TEXT NOT NULL,
  verdict execution_verdict NOT NULL DEFAULT 'QUEUED',
  score DOUBLE PRECISION NOT NULL DEFAULT 0,
  max_marks DOUBLE PRECISION NOT NULL DEFAULT 0,
  public_passed INTEGER NOT NULL DEFAULT 0,
  public_total INTEGER NOT NULL DEFAULT 0,
  hidden_passed INTEGER NOT NULL DEFAULT 0,
  hidden_total INTEGER NOT NULL DEFAULT 0,
  execution_time_ms INTEGER,
  memory_kb INTEGER,
  compiler_output TEXT,
  is_final_snapshot BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_code_submissions_attempt_q ON code_submissions(attempt_id, question_id, created_at DESC);

-- 21. Final Submissions (frozen at attempt finalization)
CREATE TABLE IF NOT EXISTS final_submissions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  attempt_id UUID NOT NULL REFERENCES exam_attempts(id) ON DELETE CASCADE,
  question_id UUID NOT NULL REFERENCES questions(id) ON DELETE CASCADE,
  submission_id UUID REFERENCES code_submissions(id) ON DELETE SET NULL,
  language TEXT NOT NULL,
  frozen_source_code TEXT NOT NULL,
  final_score DOUBLE PRECISION NOT NULL DEFAULT 0,
  max_marks DOUBLE PRECISION NOT NULL DEFAULT 0,
  manual_adjustment DOUBLE PRECISION NOT NULL DEFAULT 0,
  adjustment_reason TEXT,
  adjusted_by UUID REFERENCES profiles(id),
  frozen_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (attempt_id, question_id)
);

-- 22. Violation Events
CREATE TABLE IF NOT EXISTS violation_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  student_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  exam_id UUID NOT NULL REFERENCES exams(id) ON DELETE CASCADE,
  attempt_id UUID NOT NULL REFERENCES exam_attempts(id) ON DELETE CASCADE,
  event_type TEXT NOT NULL,
  severity severity_level NOT NULL DEFAULT 'MEDIUM',
  occurred_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  client_timestamp TIMESTAMPTZ,
  duration_seconds INTEGER,
  dedupe_key TEXT,
  metadata JSONB NOT NULL DEFAULT '{}'::JSONB,
  review_status incident_review_status NOT NULL DEFAULT 'PENDING',
  reviewer_notes TEXT,
  reviewed_by UUID REFERENCES profiles(id),
  reviewed_at TIMESTAMPTZ,
  UNIQUE (attempt_id, dedupe_key)
);

CREATE INDEX IF NOT EXISTS idx_violation_events_attempt ON violation_events(attempt_id, occurred_at DESC);

-- 23. Security Warnings
CREATE TABLE IF NOT EXISTS security_warnings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  attempt_id UUID NOT NULL REFERENCES exam_attempts(id) ON DELETE CASCADE,
  violation_event_id UUID REFERENCES violation_events(id) ON DELETE SET NULL,
  issued_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  deadline_at TIMESTAMPTZ NOT NULL,
  resolved_at TIMESTAMPTZ,
  expired_at TIMESTAMPTZ,
  status TEXT NOT NULL CHECK (status IN ('ACTIVE', 'RESOLVED', 'EXPIRED'))
);

-- 24. Proctor Assignments
CREATE TABLE IF NOT EXISTS proctor_assignments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  exam_id UUID NOT NULL REFERENCES exams(id) ON DELETE CASCADE,
  proctor_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  assigned_by UUID REFERENCES profiles(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (exam_id, proctor_id)
);

-- 25. Proctor Sessions
CREATE TABLE IF NOT EXISTS proctor_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  proctor_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  exam_id UUID NOT NULL REFERENCES exams(id) ON DELETE CASCADE,
  started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  ended_at TIMESTAMPTZ
);

-- 26. Recording Jobs (LiveKit Egress)
CREATE TABLE IF NOT EXISTS recording_jobs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  exam_id UUID NOT NULL REFERENCES exams(id) ON DELETE CASCADE,
  attempt_id UUID NOT NULL REFERENCES exam_attempts(id) ON DELETE CASCADE,
  media_session_id TEXT NOT NULL,
  egress_job_id TEXT UNIQUE,
  storage_prefix TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'STARTING',
  started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  ended_at TIMESTAMPTZ,
  error_message TEXT
);

-- 27. Recording Segments (logical 180s intervals)
CREATE TABLE IF NOT EXISTS recording_segments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  recording_job_id UUID NOT NULL REFERENCES recording_jobs(id) ON DELETE CASCADE,
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  exam_id UUID NOT NULL REFERENCES exams(id) ON DELETE CASCADE,
  attempt_id UUID NOT NULL REFERENCES exam_attempts(id) ON DELETE CASCADE,
  segment_sequence INTEGER NOT NULL,
  interval_start_seconds INTEGER NOT NULL,
  interval_end_seconds INTEGER NOT NULL,
  storage_key TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'PROCESSING' CHECK (status IN ('PROCESSING', 'AVAILABLE', 'MISSING', 'DELETED')),
  duration_seconds INTEGER NOT NULL DEFAULT 0,
  file_size_bytes BIGINT,
  started_at TIMESTAMPTZ NOT NULL,
  ended_at TIMESTAMPTZ NOT NULL,
  retention_expires_at TIMESTAMPTZ NOT NULL,
  preserved_for_review BOOLEAN NOT NULL DEFAULT FALSE,
  UNIQUE (recording_job_id, segment_sequence)
);

CREATE INDEX IF NOT EXISTS idx_recording_segments_attempt ON recording_segments(attempt_id, segment_sequence);
CREATE INDEX IF NOT EXISTS idx_recording_segments_retention ON recording_segments(retention_expires_at) WHERE preserved_for_review = FALSE AND status = 'AVAILABLE';

-- 28. Recording Access Logs
CREATE TABLE IF NOT EXISTS recording_access_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  recording_segment_id UUID REFERENCES recording_segments(id) ON DELETE SET NULL,
  attempt_id UUID NOT NULL REFERENCES exam_attempts(id) ON DELETE CASCADE,
  accessed_by UUID NOT NULL REFERENCES profiles(id),
  action TEXT NOT NULL CHECK (action IN ('VIEW_PLAYBACK', 'DOWNLOAD', 'PRESERVE', 'DELETE')),
  ip_address TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 29. Announcements
CREATE TABLE IF NOT EXISTS announcements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  exam_id UUID NOT NULL REFERENCES exams(id) ON DELETE CASCADE,
  sender_id UUID NOT NULL REFERENCES profiles(id),
  target_student_id UUID REFERENCES profiles(id),
  message TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 30. Exam Results
CREATE TABLE IF NOT EXISTS exam_results (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  exam_id UUID NOT NULL REFERENCES exams(id) ON DELETE CASCADE,
  attempt_id UUID NOT NULL UNIQUE REFERENCES exam_attempts(id) ON DELETE CASCADE,
  student_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  total_score DOUBLE PRECISION NOT NULL DEFAULT 0,
  max_marks DOUBLE PRECISION NOT NULL DEFAULT 0,
  percentage DOUBLE PRECISION NOT NULL DEFAULT 0,
  grade TEXT,
  is_published BOOLEAN NOT NULL DEFAULT FALSE,
  published_at TIMESTAMPTZ,
  published_by UUID REFERENCES profiles(id),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 31. Privacy Acknowledgements
CREATE TABLE IF NOT EXISTS privacy_acknowledgements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  exam_id UUID NOT NULL REFERENCES exams(id) ON DELETE CASCADE,
  student_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  acknowledged_rules BOOLEAN NOT NULL DEFAULT FALSE,
  acknowledged_recording BOOLEAN NOT NULL DEFAULT FALSE,
  user_agent TEXT,
  ip_address TEXT,
  acknowledged_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (exam_id, student_id)
);

-- 32. Incident Reviews
CREATE TABLE IF NOT EXISTS incident_reviews (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  attempt_id UUID NOT NULL REFERENCES exam_attempts(id) ON DELETE CASCADE,
  violation_event_id UUID REFERENCES violation_events(id) ON DELETE SET NULL,
  reviewer_id UUID NOT NULL REFERENCES profiles(id),
  status incident_review_status NOT NULL,
  notes TEXT NOT NULL,
  appeal_requested BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 33. Audit Logs
CREATE TABLE IF NOT EXISTS audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID REFERENCES organizations(id) ON DELETE SET NULL,
  actor_id UUID REFERENCES profiles(id) ON DELETE SET NULL,
  actor_email TEXT NOT NULL,
  actor_role user_role NOT NULL,
  action TEXT NOT NULL,
  resource_type TEXT NOT NULL,
  resource_id TEXT,
  details JSONB NOT NULL DEFAULT '{}'::JSONB,
  ip_address TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_audit_logs_org_created ON audit_logs(organization_id, created_at DESC);

-- 34. Integration Events (idempotent webhook deduplication)
CREATE TABLE IF NOT EXISTS integration_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  provider TEXT NOT NULL CHECK (provider IN ('LIVEKIT', 'JUDGE0', 'S3')),
  external_event_id TEXT NOT NULL,
  event_type TEXT NOT NULL,
  payload JSONB NOT NULL,
  processed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (provider, external_event_id)
);

-- 35. Background Jobs (durable job queue with leases)
CREATE TABLE IF NOT EXISTS background_jobs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  job_type TEXT NOT NULL,
  payload JSONB NOT NULL DEFAULT '{}'::JSONB,
  status TEXT NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'RUNNING', 'COMPLETED', 'FAILED')),
  attempts INTEGER NOT NULL DEFAULT 0,
  max_attempts INTEGER NOT NULL DEFAULT 5,
  run_after TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  lease_owner TEXT,
  lease_expires_at TIMESTAMPTZ,
  last_error TEXT,
  idempotency_key TEXT UNIQUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_background_jobs_pending ON background_jobs(status, run_after) WHERE status IN ('PENDING', 'FAILED');
