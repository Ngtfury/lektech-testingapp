import { NextResponse } from "next/server";
import { z } from "zod";
import { requireApiRole } from "@/lib/auth/session";
import { isDemoMode } from "@/lib/env";
import { getDemoState, saveDemoState } from "@/lib/demo/store";
import { recordAuditLog } from "@/lib/services/audit";
import { computeLetterGrade } from "@/lib/services/grading";

const schema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("PUBLISH"),
    isPublished: z.boolean(),
    visibility: z.enum(["HIDDEN", "MARKS_ONLY", "FULL_BREAKDOWN"]).optional(),
  }),
  z.object({
    action: z.literal("ADJUST_SCORE"),
    resultId: z.string(),
    questionId: z.string(),
    adjustment: z.number().min(-100).max(200),
    reason: z.string().min(5).max(500),
  }),
]);

export async function POST(
  request: Request,
  context: { params: Promise<{ examId: string }> }
) {
  const auth = await requireApiRole(["SUPER_ADMIN", "EXAMINER"]);
  if ("error" in auth) return auth.error;

  const { examId } = await context.params;
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid request payload" }, { status: 400 });
  }

  if (isDemoMode()) {
    const state = getDemoState();
    const exam = state.exams.find(
      (e) => e.id === examId && e.organizationId === auth.user.organizationId
    );
    if (!exam) {
      return NextResponse.json({ error: "Exam not found" }, { status: 404 });
    }

    const now = new Date().toISOString();
    const payload = parsed.data;

    if (payload.action === "PUBLISH") {
      if (payload.visibility) {
        exam.resultVisibility = payload.visibility;
      }
      for (const r of state.results) {
        if (r.examId === exam.id) {
          r.isPublished = payload.isPublished;
          r.publishedAt = payload.isPublished ? now : null;
        }
      }
      await recordAuditLog({
        actor: auth.user,
        action: payload.isPublished ? "RESULTS_PUBLISHED" : "RESULTS_UNPUBLISHED",
        resourceType: "exam",
        resourceId: exam.id,
        details: { visibility: exam.resultVisibility },
      });
    } else if (payload.action === "ADJUST_SCORE") {
      const result = state.results.find(
        (r) => r.id === payload.resultId && r.examId === exam.id
      );
      if (!result) {
        return NextResponse.json({ error: "Result not found" }, { status: 404 });
      }
      const qEntry = result.questionScores[payload.questionId] ?? {
        score: 0,
        maxMarks: 20,
        manualAdjustment: 0,
      };
      qEntry.manualAdjustment = payload.adjustment;
      qEntry.adjustmentReason = payload.reason;
      result.questionScores[payload.questionId] = qEntry;

      const total = Object.values(result.questionScores).reduce(
        (sum, q) => sum + Math.max(0, Math.min(q.maxMarks, q.score + q.manualAdjustment)),
        0
      );
      result.totalScore = Math.round(total * 100) / 100;
      result.percentage = result.maxMarks > 0 ? Math.round((result.totalScore / result.maxMarks) * 10000) / 100 : 0;
      result.grade = computeLetterGrade(result.percentage);

      await recordAuditLog({
        actor: auth.user,
        action: "RESULT_SCORE_ADJUSTED",
        resourceType: "exam_result",
        resourceId: result.id,
        details: {
          questionId: payload.questionId,
          adjustment: payload.adjustment,
          reason: payload.reason,
        },
      });
    }

    saveDemoState(state);
    return NextResponse.json({ ok: true });
  }

  return NextResponse.json({ error: "Not implemented" }, { status: 501 });
}
