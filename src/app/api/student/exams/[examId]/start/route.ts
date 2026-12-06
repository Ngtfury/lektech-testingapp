import { NextResponse } from "next/server";
import { randomUUID } from "crypto";
import { z } from "zod";
import { requireApiRole } from "@/lib/auth/session";
import { isDemoMode } from "@/lib/env";
import { getDemoState, saveDemoState } from "@/lib/demo/store";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import {
  canStartNewAttempt,
  computeAuthoritativeDeadline,
} from "@/lib/services/attempt-state-machine";
import { recordAuditLog } from "@/lib/services/audit";
import type { ExamAttempt } from "@/types/domain";

const startSchema = z.object({
  acknowledgedRules: z.literal(true),
  acknowledgedRecording: z.literal(true),
  sessionId: z.string().min(6).max(128).optional(),
});

export async function POST(
  request: Request,
  context: { params: Promise<{ examId: string }> }
) {
  const auth = await requireApiRole(["STUDENT"]);
  if ("error" in auth) return auth.error;

  const { examId } = await context.params;
  const parsed = startSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json(
      { error: "You must acknowledge the examination rules and recording notice." },
      { status: 400 }
    );
  }

  const sessionId = parsed.data.sessionId ?? randomUUID();

  if (isDemoMode()) {
    const state = getDemoState();
    const exam = state.exams.find(
      (e) => e.id === examId && e.organizationId === auth.user.organizationId
    );
    if (!exam) {
      return NextResponse.json({ error: "Examination not found" }, { status: 404 });
    }

    const enrolled = (state.enrollments[exam.id] ?? []).includes(auth.user.id);
    if (!enrolled) {
      return NextResponse.json(
        { error: "You are not enrolled in this examination." },
        { status: 403 }
      );
    }

    const existing = state.attempts.find(
      (a) => a.examId === exam.id && a.studentId === auth.user.id
    );
    const check = canStartNewAttempt({
      exam,
      platformLocked: state.platformSettings.platformLocked,
      existingAttempt: existing,
    });

    if (!check.allowed) {
      return NextResponse.json({ error: check.reason }, { status: 403 });
    }

    const now = new Date();
    const nowIso = now.toISOString();

    if (!state.privacyAcknowledgements.some((p) => p.examId === exam.id && p.studentId === auth.user.id)) {
      state.privacyAcknowledgements.push({
        examId: exam.id,
        studentId: auth.user.id,
        acknowledgedAt: nowIso,
      });
    }

    let attempt = existing;
    if (attempt) {
      attempt.activeSessionId = sessionId;
      attempt.lastHeartbeatAt = nowIso;
      attempt.updatedAt = nowIso;
    } else {
      const accommodation = state.accommodations.find(
        (ac) => ac.examId === exam.id && ac.studentId === auth.user.id
      );
      const deadline = computeAuthoritativeDeadline({
        exam,
        startedAt: now,
        accommodation,
      });
      const attemptId = randomUUID();

      attempt = {
        id: attemptId,
        organizationId: exam.organizationId,
        examId: exam.id,
        studentId: auth.user.id,
        status: "ACTIVE",
        startedAt: nowIso,
        deadlineAt: deadline.toISOString(),
        lastHeartbeatAt: nowIso,
        currentQuestionId: exam.questionIds[0] ?? null,
        activeSessionId: sessionId,
        violationCount: 0,
        cumulativeViolationSeconds: 0,
        warningDeadlineAt: null,
        warningIncidentId: null,
        cameraStatus:
          exam.cameraRequired && !accommodation?.bypassCamera
            ? "ACTIVE"
            : "NOT_REQUIRED",
        networkStatus: "ONLINE",
        mediaRoomId: `attempt-${attemptId}`,
        recordingStatus: exam.proctoringRequired ? "RECORDING" : "NOT_STARTED",
        submissionReason: null,
        finalizedAt: null,
        markedForReviewIds: [],
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      state.attempts.push(attempt);
    }

    saveDemoState(state);
    await recordAuditLog({
      actor: auth.user,
      action: existing ? "ATTEMPT_RESUMED" : "ATTEMPT_STARTED",
      resourceType: "exam_attempt",
      resourceId: attempt.id,
      details: { examId: exam.id },
    });

    return NextResponse.json({ attempt: attempt as ExamAttempt, sessionId });
  }

  // Production Supabase
  const admin = createSupabaseAdminClient();
  await admin.from("privacy_acknowledgements").upsert(
    {
      exam_id: examId,
      student_id: auth.user.id,
      acknowledged_rules: true,
      acknowledged_recording: true,
    },
    { onConflict: "exam_id,student_id" }
  );

  const { data: row, error } = await admin.rpc("start_exam_attempt", {
    p_exam_id: examId,
    p_student_id: auth.user.id,
    p_session_id: sessionId,
  });

  if (error || !row) {
    return NextResponse.json(
      { error: error?.message ?? "Unable to start examination" },
      { status: 403 }
    );
  }

  await recordAuditLog({
    actor: auth.user,
    action: "ATTEMPT_STARTED",
    resourceType: "exam_attempt",
    resourceId: row.id,
    details: { examId },
  });

  return NextResponse.json({
    attempt: {
      id: row.id,
      organizationId: row.organization_id,
      examId: row.exam_id,
      studentId: row.student_id,
      status: row.status,
      startedAt: row.started_at,
      deadlineAt: row.deadline_at,
      lastHeartbeatAt: row.last_heartbeat_at,
      currentQuestionId: row.current_question_id,
      activeSessionId: row.active_session_id,
      violationCount: row.violation_count,
      cumulativeViolationSeconds: row.cumulative_violation_seconds,
      warningDeadlineAt: row.warning_deadline_at,
      warningIncidentId: row.warning_incident_id,
      cameraStatus: row.camera_status,
      networkStatus: row.network_status,
      mediaRoomId: row.media_room_id,
      recordingStatus: row.recording_status,
      submissionReason: row.submission_reason,
      finalizedAt: row.finalized_at,
      markedForReviewIds: row.marked_for_review_ids ?? [],
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    },
    sessionId,
  });
}
