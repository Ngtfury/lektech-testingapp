import { NextResponse } from "next/server";
import { randomUUID } from "crypto";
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

const violationSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("REPORT"),
    eventType: z.enum([
      "TAB_HIDDEN",
      "FULLSCREEN_EXITED",
      "WINDOW_BLUR",
      "RESTRICTED_PASTE",
      "CAMERA_INTERRUPTED",
      "NETWORK_INTERRUPTED",
    ]),
    dedupeKey: z.string().max(128).optional(),
    clientTimestamp: z.string().optional(),
    metadata: z.record(z.string(), z.unknown()).optional(),
  }),
  z.object({
    action: z.literal("RESOLVE_WARNING"),
  }),
]);

export async function POST(
  request: Request,
  context: { params: Promise<{ attemptId: string }> }
) {
  const auth = await requireApiRole(["STUDENT"]);
  if ("error" in auth) return auth.error;

  const { attemptId } = await context.params;
  const parsed = violationSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid violation payload" }, { status: 400 });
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

    const exam = state.exams.find((e) => e.id === attempt.examId);
    const expiry = checkAttemptDeadlineOrWarningExpired(attempt, now);
    if (expiry.expired) {
      if (!isAttemptFinalized(attempt.status)) {
        attempt.status = expiry.targetStatus ?? "AUTO_SUBMITTED";
        attempt.submissionReason = expiry.reason ?? "SECURITY_WARNING_EXPIRED";
        attempt.finalizedAt = nowIso;
        attempt.recordingStatus = "STOPPED";
        attempt.warningDeadlineAt = null;
        attempt.updatedAt = nowIso;
        saveDemoState(state);
      }
      return NextResponse.json(
        { finalized: true, status: attempt.status, submissionReason: attempt.submissionReason },
        { status: 403 }
      );
    }

    const payload = parsed.data;
    if (payload.action === "RESOLVE_WARNING") {
      if (attempt.status === "SECURITY_WARNING") {
        attempt.status = "ACTIVE";
        attempt.warningDeadlineAt = null;
        attempt.updatedAt = nowIso;
        saveDemoState(state);
      }
      return NextResponse.json({ finalized: false, status: attempt.status, warningDeadlineAt: null });
    }

    const isScreenSwitch =
      payload.eventType === "TAB_HIDDEN" ||
      payload.eventType === "FULLSCREEN_EXITED" ||
      payload.eventType === "WINDOW_BLUR";

    state.violations.unshift({
      id: randomUUID(),
      organizationId: attempt.organizationId,
      studentId: attempt.studentId,
      examId: attempt.examId,
      attemptId: attempt.id,
      eventType: payload.eventType,
      severity: isScreenSwitch ? "HIGH" : "MEDIUM",
      occurredAt: nowIso,
      clientTimestamp: payload.clientTimestamp ?? null,
      dedupeKey: payload.dedupeKey ?? null,
      metadata: payload.metadata ?? {},
      reviewStatus: "PENDING",
    });

    if (isScreenSwitch) {
      attempt.violationCount += 1;
      if (attempt.status !== "SECURITY_WARNING") {
        const graceSec = exam?.screenSwitchGraceSeconds ?? 10;
        attempt.status = "SECURITY_WARNING";
        attempt.warningDeadlineAt = new Date(now.getTime() + graceSec * 1000).toISOString();
      }
    } else if (payload.eventType === "CAMERA_INTERRUPTED") {
      attempt.cameraStatus = "INTERRUPTED";
    } else if (payload.eventType === "NETWORK_INTERRUPTED") {
      attempt.networkStatus = "RECONNECTING";
    }

    attempt.updatedAt = nowIso;
    saveDemoState(state);

    return NextResponse.json({
      finalized: false,
      status: attempt.status,
      violationCount: attempt.violationCount,
      warningDeadlineAt: attempt.warningDeadlineAt,
    });
  }

  // Production Supabase
  const admin = createSupabaseAdminClient();
  const { data: row } = await admin
    .from("exam_attempts")
    .select("*, exams(screen_switch_grace_seconds)")
    .eq("id", attemptId)
    .eq("student_id", auth.user.id)
    .single();

  if (!row) {
    return NextResponse.json({ error: "Attempt not found" }, { status: 404 });
  }

  const expiry = checkAttemptDeadlineOrWarningExpired(
    {
      status: row.status,
      deadlineAt: row.deadline_at,
      warningDeadlineAt: row.warning_deadline_at,
      submissionReason: row.submission_reason,
    } as ExamAttempt,
    now
  );

  if (expiry.expired) {
    if (!isAttemptFinalized(row.status)) {
      await admin.rpc("finalize_exam_attempt", {
        p_attempt_id: attemptId,
        p_final_status: expiry.targetStatus ?? "AUTO_SUBMITTED",
        p_reason: expiry.reason ?? "SECURITY_WARNING_EXPIRED",
      });
    }
    return NextResponse.json(
      { finalized: true, status: "AUTO_SUBMITTED", submissionReason: expiry.reason },
      { status: 403 }
    );
  }

  const payload = parsed.data;
  if (payload.action === "RESOLVE_WARNING") {
    if (row.status === "SECURITY_WARNING") {
      await admin
        .from("exam_attempts")
        .update({ status: "ACTIVE", warning_deadline_at: null, updated_at: nowIso })
        .eq("id", attemptId);
    }
    return NextResponse.json({ finalized: false, status: "ACTIVE", warningDeadlineAt: null });
  }

  const isScreenSwitch =
    payload.eventType === "TAB_HIDDEN" ||
    payload.eventType === "FULLSCREEN_EXITED" ||
    payload.eventType === "WINDOW_BLUR";

  await admin.from("violation_events").upsert(
    {
      organization_id: row.organization_id,
      student_id: row.student_id,
      exam_id: row.exam_id,
      attempt_id: row.id,
      event_type: payload.eventType,
      severity: isScreenSwitch ? "HIGH" : "MEDIUM",
      occurred_at: nowIso,
      client_timestamp: payload.clientTimestamp ?? null,
      dedupe_key: payload.dedupeKey ?? null,
      metadata: payload.metadata ?? {},
      review_status: "PENDING",
    },
    { onConflict: "attempt_id,dedupe_key", ignoreDuplicates: true }
  );

  let warningDeadline = row.warning_deadline_at;
  let newStatus = row.status;
  let newCount = Number(row.violation_count ?? 0);

  if (isScreenSwitch) {
    newCount += 1;
    if (row.status !== "SECURITY_WARNING") {
      const graceSec = (row.exams as { screen_switch_grace_seconds?: number })?.screen_switch_grace_seconds ?? 10;
      newStatus = "SECURITY_WARNING";
      warningDeadline = new Date(now.getTime() + graceSec * 1000).toISOString();
    }
  }

  await admin
    .from("exam_attempts")
    .update({
      status: newStatus,
      violation_count: newCount,
      warning_deadline_at: warningDeadline,
      camera_status: payload.eventType === "CAMERA_INTERRUPTED" ? "INTERRUPTED" : row.camera_status,
      network_status: payload.eventType === "NETWORK_INTERRUPTED" ? "RECONNECTING" : row.network_status,
      updated_at: nowIso,
    })
    .eq("id", attemptId);

  return NextResponse.json({
    finalized: false,
    status: newStatus,
    violationCount: newCount,
    warningDeadlineAt: warningDeadline,
  });
}
