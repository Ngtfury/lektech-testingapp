import { NextResponse } from "next/server";
import { randomUUID } from "crypto";
import { z } from "zod";
import { requireApiRole } from "@/lib/auth/session";
import { isDemoMode } from "@/lib/env";
import { getDemoState, saveDemoState } from "@/lib/demo/store";
import { recordAuditLog } from "@/lib/services/audit";
import { isAttemptFinalized } from "@/lib/services/attempt-state-machine";

const actionSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("LOCK_ENTRY"), locked: z.boolean() }),
  z.object({ action: z.literal("SET_STATUS"), status: z.enum(["OPEN", "LOCKED", "COMPLETED", "CANCELLED"]) }),
  z.object({ action: z.literal("ANNOUNCE"), message: z.string().min(1).max(1000), targetStudentId: z.string().nullable().optional() }),
  z.object({ action: z.literal("END_ALL_ATTEMPTS"), reason: z.string().min(3).max(500) }),
]);

export async function POST(
  request: Request,
  context: { params: Promise<{ examId: string }> }
) {
  const auth = await requireApiRole(["SUPER_ADMIN", "EXAMINER", "PROCTOR"]);
  if ("error" in auth) return auth.error;

  const { examId } = await context.params;
  const parsed = actionSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid action payload" }, { status: 400 });
  }

  if (isDemoMode()) {
    const state = getDemoState();
    const exam = state.exams.find(
      (e) => e.id === examId && e.organizationId === auth.user.organizationId
    );
    if (!exam) {
      return NextResponse.json({ error: "Exam not found" }, { status: 404 });
    }

    const payload = parsed.data;
    const now = new Date().toISOString();

    if (payload.action === "LOCK_ENTRY") {
      if (auth.user.role === "PROCTOR") {
        return NextResponse.json({ error: "Forbidden" }, { status: 403 });
      }
      exam.entryLocked = payload.locked;
      exam.updatedAt = now;
      await recordAuditLog({
        actor: auth.user,
        action: payload.locked ? "EXAM_ENTRY_LOCKED" : "EXAM_ENTRY_UNLOCKED",
        resourceType: "exam",
        resourceId: exam.id,
      });
    } else if (payload.action === "SET_STATUS") {
      if (auth.user.role === "PROCTOR") {
        return NextResponse.json({ error: "Forbidden" }, { status: 403 });
      }
      exam.status = payload.status;
      exam.updatedAt = now;
      await recordAuditLog({
        actor: auth.user,
        action: `EXAM_STATUS_${payload.status}`,
        resourceType: "exam",
        resourceId: exam.id,
      });
    } else if (payload.action === "ANNOUNCE") {
      state.announcements.unshift({
        id: randomUUID(),
        examId: exam.id,
        organizationId: auth.user.organizationId,
        senderId: auth.user.id,
        targetStudentId: payload.targetStudentId ?? null,
        message: payload.message,
        createdAt: now,
      });
      await recordAuditLog({
        actor: auth.user,
        action: "EXAM_ANNOUNCEMENT_SENT",
        resourceType: "exam",
        resourceId: exam.id,
        details: { targetStudentId: payload.targetStudentId ?? "ALL" },
      });
    } else if (payload.action === "END_ALL_ATTEMPTS") {
      if (auth.user.role === "PROCTOR") {
        return NextResponse.json({ error: "Forbidden" }, { status: 403 });
      }
      let terminatedCount = 0;
      for (const attempt of state.attempts) {
        if (attempt.examId === exam.id && !isAttemptFinalized(attempt.status)) {
          attempt.status = "AUTO_SUBMITTED";
          attempt.submissionReason = `ADMIN_END_ALL: ${payload.reason}`;
          attempt.finalizedAt = now;
          attempt.recordingStatus = "STOPPED";
          attempt.updatedAt = now;
          terminatedCount++;
        }
      }
      exam.status = "COMPLETED";
      exam.entryLocked = true;
      exam.updatedAt = now;
      await recordAuditLog({
        actor: auth.user,
        action: "EXAM_END_ALL_ATTEMPTS",
        resourceType: "exam",
        resourceId: exam.id,
        details: { reason: payload.reason, terminatedCount },
      });
    }

    saveDemoState(state);
    return NextResponse.json({ exam });
  }

  return NextResponse.json({ error: "Not implemented" }, { status: 501 });
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ examId: string }> }
) {
  const auth = await requireApiRole(["SUPER_ADMIN", "EXAMINER"]);
  if ("error" in auth) return auth.error;

  const { examId } = await context.params;

  if (isDemoMode()) {
    const state = getDemoState();
    const exam = state.exams.find(
      (e) => e.id === examId && e.organizationId === auth.user.organizationId
    );
    if (!exam) {
      return NextResponse.json({ error: "Exam not found" }, { status: 404 });
    }
    state.exams = state.exams.filter((e) => e.id !== examId);
    state.attempts = state.attempts.filter((a) => a.examId !== examId);
    state.submissions = state.submissions.filter((s) => s.examId !== examId);
    state.results = state.results.filter((r) => r.examId !== examId);
    state.recordings = state.recordings.filter((r) => r.examId !== examId);
    delete state.enrollments[examId];
    saveDemoState(state);

    await recordAuditLog({
      actor: auth.user,
      action: "EXAM_DELETED",
      resourceType: "exam",
      resourceId: examId,
      details: { title: exam.title },
    });

    return NextResponse.json({ ok: true });
  }

  const { createSupabaseAdminClient } = await import("@/lib/supabase/admin");
  const admin = createSupabaseAdminClient();
  const { error } = await admin
    .from("exams")
    .delete()
    .eq("id", examId)
    .eq("organization_id", auth.user.organizationId);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  await recordAuditLog({
    actor: auth.user,
    action: "EXAM_DELETED",
    resourceType: "exam",
    resourceId: examId,
  });

  return NextResponse.json({ ok: true });
}
