import { NextResponse } from "next/server";
import { z } from "zod";
import { requireApiRole } from "@/lib/auth/session";
import { isDemoMode } from "@/lib/env";
import { getDemoState, saveDemoState } from "@/lib/demo/store";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import {
  checkAttemptDeadlineOrWarningExpired,
  isAttemptFinalized,
} from "@/lib/services/attempt-state-machine";
import type { ExamAttempt } from "@/types/domain";

const heartbeatSchema = z.object({
  sessionId: z.string(),
  currentQuestionId: z.string().optional(),
  cameraStatus: z.enum(["ACTIVE", "INTERRUPTED", "DISABLED", "NOT_REQUIRED"]).optional(),
  networkStatus: z.enum(["ONLINE", "OFFLINE", "RECONNECTING"]).optional(),
});

export async function POST(
  request: Request,
  context: { params: Promise<{ attemptId: string }> }
) {
  const auth = await requireApiRole(["STUDENT"]);
  if ("error" in auth) return auth.error;

  const { attemptId } = await context.params;
  const parsed = heartbeatSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid heartbeat payload" }, { status: 400 });
  }

  const now = new Date();
  const nowIso = now.toISOString();

  if (isDemoMode()) {
    const state = getDemoState();
    const attempt = state.attempts.find(
      (a) => a.id === attemptId && a.studentId === auth.user.id
    );
    if (!attempt) {
      return NextResponse.json({ error: "Attempt not found" }, { status: 404 });
    }

    const expiry = checkAttemptDeadlineOrWarningExpired(attempt, now);
    if (expiry.expired && !isAttemptFinalized(attempt.status)) {
      attempt.status = expiry.targetStatus ?? "AUTO_SUBMITTED";
      attempt.submissionReason = expiry.reason ?? "DEADLINE_EXPIRED";
      attempt.finalizedAt = nowIso;
      attempt.recordingStatus = "STOPPED";
      attempt.warningDeadlineAt = null;
      attempt.updatedAt = nowIso;
      saveDemoState(state);
    }

    if (isAttemptFinalized(attempt.status)) {
      return NextResponse.json({
        finalized: true,
        status: attempt.status,
        submissionReason: attempt.submissionReason,
        remainingSeconds: 0,
      });
    }

    if (attempt.activeSessionId && attempt.activeSessionId !== parsed.data.sessionId) {
      return NextResponse.json(
        { error: "COMPETING_SESSION", message: "Another active examination session was detected." },
        { status: 409 }
      );
    }

    attempt.lastHeartbeatAt = nowIso;
    if (parsed.data.currentQuestionId) attempt.currentQuestionId = parsed.data.currentQuestionId;
    if (parsed.data.cameraStatus) attempt.cameraStatus = parsed.data.cameraStatus;
    if (parsed.data.networkStatus) attempt.networkStatus = parsed.data.networkStatus;
    attempt.updatedAt = nowIso;
    saveDemoState(state);

    const remainingSeconds = attempt.deadlineAt
      ? Math.max(0, Math.floor((new Date(attempt.deadlineAt).getTime() - now.getTime()) / 1000))
      : 0;

    return NextResponse.json({
      finalized: false,
      status: attempt.status,
      remainingSeconds,
      warningDeadlineAt: attempt.warningDeadlineAt,
      announcements: [],
    });
  }

  // Production Supabase
  const admin = createSupabaseAdminClient();
  const { data: row } = await admin
    .from("exam_attempts")
    .select("*")
    .eq("id", attemptId)
    .eq("student_id", auth.user.id)
    .single();

  if (!row) {
    return NextResponse.json({ error: "Attempt not found" }, { status: 404 });
  }

  const mapped = {
    status: row.status,
    deadlineAt: row.deadline_at,
    warningDeadlineAt: row.warning_deadline_at,
    submissionReason: row.submission_reason,
  } as ExamAttempt;

  const expiry = checkAttemptDeadlineOrWarningExpired(mapped, now);
  if (expiry.expired && !isAttemptFinalized(row.status)) {
    const { data: fin } = await admin.rpc("finalize_exam_attempt", {
      p_attempt_id: attemptId,
      p_final_status: expiry.targetStatus ?? "AUTO_SUBMITTED",
      p_reason: expiry.reason ?? "DEADLINE_EXPIRED",
    });
    return NextResponse.json({
      finalized: true,
      status: fin?.status ?? "AUTO_SUBMITTED",
      submissionReason: fin?.submission_reason ?? expiry.reason,
      remainingSeconds: 0,
    });
  }

  if (isAttemptFinalized(row.status)) {
    return NextResponse.json({
      finalized: true,
      status: row.status,
      submissionReason: row.submission_reason,
      remainingSeconds: 0,
    });
  }

  if (row.active_session_id && row.active_session_id !== parsed.data.sessionId) {
    return NextResponse.json(
      { error: "COMPETING_SESSION", message: "Another active examination session was detected." },
      { status: 409 }
    );
  }

  await admin
    .from("exam_attempts")
    .update({
      last_heartbeat_at: nowIso,
      current_question_id: parsed.data.currentQuestionId ?? row.current_question_id,
      camera_status: parsed.data.cameraStatus ?? row.camera_status,
      network_status: parsed.data.networkStatus ?? row.network_status,
      updated_at: nowIso,
    })
    .eq("id", attemptId);

  const remainingSeconds = row.deadline_at
    ? Math.max(0, Math.floor((new Date(row.deadline_at).getTime() - now.getTime()) / 1000))
    : 0;

  return NextResponse.json({
    finalized: false,
    status: row.status,
    remainingSeconds,
    warningDeadlineAt: row.warning_deadline_at,
    announcements: [],
  });
}
