import { NextResponse } from "next/server";
import { randomUUID } from "crypto";
import { z } from "zod";
import { requireApiRole } from "@/lib/auth/session";
import { isDemoMode } from "@/lib/env";
import { getDemoState, saveDemoState } from "@/lib/demo/store";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { recordAuditLog } from "@/lib/services/audit";
import { isAttemptFinalized } from "@/lib/services/attempt-state-machine";

const interveneSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("SEND_WARNING"),
    message: z.string().min(3).max(500),
  }),
  z.object({
    action: z.literal("EXTEND_TIME"),
    extraMinutes: z.number().int().min(1).max(180),
    reason: z.string().min(3).max(500),
  }),
  z.object({
    action: z.literal("FORCE_SUBMIT"),
    reason: z.string().min(3).max(500),
  }),
  z.object({
    action: z.literal("REVIEW_VIOLATION"),
    violationId: z.string(),
    reviewStatus: z.enum(["REVIEWED", "DISMISSED", "INVESTIGATING"]),
    notes: z.string().max(1000).default(""),
  }),
]);

export async function POST(
  request: Request,
  context: { params: Promise<{ attemptId: string }> }
) {
  const auth = await requireApiRole(["SUPER_ADMIN", "EXAMINER", "PROCTOR"]);
  if ("error" in auth) return auth.error;

  const { attemptId } = await context.params;
  const parsed = interveneSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid intervention payload" }, { status: 400 });
  }

  const payload = parsed.data;
  const now = new Date().toISOString();

  if (isDemoMode()) {
    const state = getDemoState();
    const attempt = state.attempts.find(
      (a) => a.id === attemptId && a.organizationId === auth.user.organizationId
    );
    if (!attempt) {
      return NextResponse.json({ error: "Attempt not found" }, { status: 404 });
    }

    if (payload.action === "SEND_WARNING") {
      state.announcements.unshift({
        id: randomUUID(),
        examId: attempt.examId,
        organizationId: auth.user.organizationId,
        senderId: auth.user.id,
        targetStudentId: attempt.studentId,
        message: `[ADMIN WARNING] ${payload.message}`,
        createdAt: now,
      });
      state.violations.unshift({
        id: randomUUID(),
        organizationId: auth.user.organizationId,
        studentId: attempt.studentId,
        examId: attempt.examId,
        attemptId: attempt.id,
        eventType: "ADMIN_INTERVENTION",
        severity: "HIGH",
        occurredAt: now,
        metadata: { action: "SEND_WARNING", message: payload.message },
        reviewStatus: "REVIEWED",
        reviewedBy: auth.user.id,
        reviewedAt: now,
      });
      await recordAuditLog({
        actor: auth.user,
        action: "ADMIN_WARNING_SENT",
        resourceType: "attempt",
        resourceId: attempt.id,
        details: { message: payload.message },
      });
    } else if (payload.action === "EXTEND_TIME") {
      if (isAttemptFinalized(attempt.status)) {
        return NextResponse.json({ error: "Cannot extend finalized attempt" }, { status: 409 });
      }
      const currentDeadline = attempt.deadlineAt
        ? new Date(attempt.deadlineAt).getTime()
        : Date.now();
      attempt.deadlineAt = new Date(
        currentDeadline + payload.extraMinutes * 60_000
      ).toISOString();
      attempt.updatedAt = now;

      await recordAuditLog({
        actor: auth.user,
        action: "ATTEMPT_TIME_EXTENDED",
        resourceType: "attempt",
        resourceId: attempt.id,
        details: { extraMinutes: payload.extraMinutes, reason: payload.reason },
      });
    } else if (payload.action === "FORCE_SUBMIT") {
      if (!isAttemptFinalized(attempt.status)) {
        attempt.status = "TERMINATED";
        attempt.submissionReason = `FORCE_SUBMITTED: ${payload.reason}`;
        attempt.finalizedAt = now;
        attempt.recordingStatus = "STOPPED";
        attempt.warningDeadlineAt = null;
        attempt.updatedAt = now;
      }
      await recordAuditLog({
        actor: auth.user,
        action: "ATTEMPT_FORCE_SUBMITTED",
        resourceType: "attempt",
        resourceId: attempt.id,
        details: { reason: payload.reason },
      });
    } else if (payload.action === "REVIEW_VIOLATION") {
      const v = state.violations.find(
        (item) => item.id === payload.violationId && item.attemptId === attempt.id
      );
      if (!v) {
        return NextResponse.json({ error: "Violation not found" }, { status: 404 });
      }
      v.reviewStatus = payload.reviewStatus;
      v.reviewerNotes = payload.notes;
      v.reviewedBy = auth.user.id;
      v.reviewedAt = now;
      await recordAuditLog({
        actor: auth.user,
        action: "VIOLATION_REVIEWED",
        resourceType: "violation_event",
        resourceId: v.id,
        details: { reviewStatus: payload.reviewStatus, notes: payload.notes },
      });
    }

    saveDemoState(state);
    return NextResponse.json({ attempt });
  }

  // Production Supabase
  const admin = createSupabaseAdminClient();
  const { data: attempt } = await admin
    .from("exam_attempts")
    .select("*")
    .eq("id", attemptId)
    .eq("organization_id", auth.user.organizationId)
    .maybeSingle();

  if (!attempt) {
    return NextResponse.json({ error: "Attempt not found" }, { status: 404 });
  }

  if (payload.action === "SEND_WARNING") {
    await admin.from("announcements").insert({
      organization_id: auth.user.organizationId,
      exam_id: attempt.exam_id,
      sender_id: auth.user.id,
      target_student_id: attempt.student_id,
      message: `[ADMIN WARNING] ${payload.message}`,
    });
    await admin.from("violation_events").insert({
      organization_id: auth.user.organizationId,
      student_id: attempt.student_id,
      exam_id: attempt.exam_id,
      attempt_id: attempt.id,
      event_type: "ADMIN_INTERVENTION",
      severity: "HIGH",
      occurred_at: now,
      metadata: { action: "SEND_WARNING", message: payload.message },
      review_status: "REVIEWED",
      reviewed_by: auth.user.id,
      reviewed_at: now,
    });
    await recordAuditLog({
      actor: auth.user,
      action: "ADMIN_WARNING_SENT",
      resourceType: "attempt",
      resourceId: attempt.id,
      details: { message: payload.message },
    });
  } else if (payload.action === "EXTEND_TIME") {
    if (isAttemptFinalized(attempt.status)) {
      return NextResponse.json({ error: "Cannot extend finalized attempt" }, { status: 409 });
    }
    const currentDeadline = attempt.deadline_at
      ? new Date(attempt.deadline_at).getTime()
      : Date.now();
    const newDeadline = new Date(
      currentDeadline + payload.extraMinutes * 60_000
    ).toISOString();

    await admin
      .from("exam_attempts")
      .update({ deadline_at: newDeadline, updated_at: now })
      .eq("id", attempt.id);

    await recordAuditLog({
      actor: auth.user,
      action: "ATTEMPT_TIME_EXTENDED",
      resourceType: "attempt",
      resourceId: attempt.id,
      details: { extraMinutes: payload.extraMinutes, reason: payload.reason },
    });
  } else if (payload.action === "FORCE_SUBMIT") {
    await admin.rpc("finalize_exam_attempt", {
      p_attempt_id: attempt.id,
      p_final_status: "TERMINATED",
      p_reason: `FORCE_SUBMITTED: ${payload.reason}`,
    });
    await recordAuditLog({
      actor: auth.user,
      action: "ATTEMPT_FORCE_SUBMITTED",
      resourceType: "attempt",
      resourceId: attempt.id,
      details: { reason: payload.reason },
    });
  } else if (payload.action === "REVIEW_VIOLATION") {
    await admin
      .from("violation_events")
      .update({
        review_status: payload.reviewStatus,
        reviewer_notes: payload.notes,
        reviewed_by: auth.user.id,
        reviewed_at: now,
      })
      .eq("id", payload.violationId)
      .eq("attempt_id", attempt.id);

    await recordAuditLog({
      actor: auth.user,
      action: "VIOLATION_REVIEWED",
      resourceType: "violation_event",
      resourceId: payload.violationId,
      details: { reviewStatus: payload.reviewStatus, notes: payload.notes },
    });
  }

  return NextResponse.json({ ok: true });
}
