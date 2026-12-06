import { NextResponse } from "next/server";
import { randomUUID } from "crypto";
import { requireApiRole } from "@/lib/auth/session";
import { isDemoMode } from "@/lib/env";
import { getDemoState, saveDemoState } from "@/lib/demo/store";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { getExamById, getQuestionsForOrg } from "@/lib/db/repo";
import { isAttemptFinalized } from "@/lib/services/attempt-state-machine";
import { computeLetterGrade } from "@/lib/services/grading";
import { recordAuditLog } from "@/lib/services/audit";

export async function POST(
  request: Request,
  context: { params: Promise<{ attemptId: string }> }
) {
  const auth = await requireApiRole(["STUDENT"]);
  if ("error" in auth) return auth.error;

  const { attemptId } = await context.params;
  const body = (await request.json().catch(() => ({}))) as { reason?: string };

  if (isDemoMode()) {
    const state = getDemoState();
    const attempt = state.attempts.find(
      (a) => a.id === attemptId && a.studentId === auth.user.id
    );
    if (!attempt) {
      return NextResponse.json({ error: "Attempt not found" }, { status: 404 });
    }

    if (isAttemptFinalized(attempt.status)) {
      return NextResponse.json({ attempt, idempotent: true });
    }

    const now = new Date().toISOString();
    const exam = state.exams.find((e) => e.id === attempt.examId);
    attempt.status = "SUBMITTED";
    attempt.submissionReason = body.reason ?? "STUDENT_SUBMITTED";
    attempt.finalizedAt = now;
    attempt.recordingStatus = "STOPPED";
    attempt.warningDeadlineAt = null;
    attempt.updatedAt = now;

    if (exam) {
      const questionScores: Record<
        string,
        { score: number; maxMarks: number; manualAdjustment: number }
      > = {};
      let totalScore = 0;
      let maxMarks = 0;

      for (const qId of exam.questionIds) {
        const q = state.questions.find((item) => item.id === qId);
        const qMax = q?.maxMarks ?? 20;
        maxMarks += qMax;
        const qSubs = state.submissions.filter(
          (s) => s.attemptId === attempt.id && s.questionId === qId
        );
        let best = 0;
        if (qSubs.length > 0) {
          best =
            exam.gradingPolicy === "LATEST_SUBMISSION"
              ? qSubs[0].score
              : Math.max(...qSubs.map((s) => s.score));
        }
        questionScores[qId] = { score: best, maxMarks: qMax, manualAdjustment: 0 };
        totalScore += best;
      }

      const percentage =
        maxMarks > 0 ? Math.round((totalScore / maxMarks) * 10000) / 100 : 0;

      if (!state.results.some((r) => r.attemptId === attempt.id)) {
        state.results.push({
          id: randomUUID(),
          organizationId: attempt.organizationId,
          examId: exam.id,
          attemptId: attempt.id,
          studentId: attempt.studentId,
          totalScore: Math.round(totalScore * 100) / 100,
          maxMarks,
          percentage,
          grade: computeLetterGrade(percentage),
          isPublished: exam.resultVisibility !== "HIDDEN",
          publishedAt: exam.resultVisibility !== "HIDDEN" ? now : null,
          questionScores,
        });
      }
    }

    saveDemoState(state);
    await recordAuditLog({
      actor: auth.user,
      action: "ATTEMPT_FINALIZED",
      resourceType: "exam_attempt",
      resourceId: attempt.id,
      details: { reason: attempt.submissionReason },
    });

    return NextResponse.json({ attempt, idempotent: false });
  }

  // Production Supabase
  const admin = createSupabaseAdminClient();
  const { data: attemptRow } = await admin
    .from("exam_attempts")
    .select("*")
    .eq("id", attemptId)
    .eq("student_id", auth.user.id)
    .single();

  if (!attemptRow) {
    return NextResponse.json({ error: "Attempt not found" }, { status: 404 });
  }

  if (isAttemptFinalized(attemptRow.status)) {
    return NextResponse.json({ attempt: attemptRow, idempotent: true });
  }

  const { data: finalizedRow, error: rpcErr } = await admin.rpc(
    "finalize_exam_attempt",
    {
      p_attempt_id: attemptId,
      p_final_status: "SUBMITTED",
      p_reason: body.reason ?? "STUDENT_SUBMITTED",
    }
  );

  if (rpcErr) {
    return NextResponse.json({ error: rpcErr.message }, { status: 500 });
  }

  // Calculate exam_results from submissions
  const [exam, questions, { data: subs }] = await Promise.all([
    getExamById(attemptRow.exam_id, auth.user.organizationId),
    getQuestionsForOrg(auth.user.organizationId),
    admin.from("code_submissions").select("*").eq("attempt_id", attemptId),
  ]);

  if (exam) {
    let totalScore = 0;
    let maxMarks = 0;
    for (const qId of exam.questionIds) {
      const q = questions.find((item) => item.id === qId);
      const qMax = q?.maxMarks ?? 20;
      maxMarks += qMax;
      const qSubs = (subs ?? []).filter((s) => s.question_id === qId);
      if (qSubs.length > 0) {
        totalScore += Math.max(...qSubs.map((s) => Number(s.score ?? 0)));
      }
    }
    const percentage =
      maxMarks > 0 ? Math.round((totalScore / maxMarks) * 10000) / 100 : 0;
    const now = new Date().toISOString();

    await admin.from("exam_results").upsert(
      {
        organization_id: attemptRow.organization_id,
        exam_id: exam.id,
        attempt_id: attemptId,
        student_id: auth.user.id,
        total_score: Math.round(totalScore * 100) / 100,
        max_marks: maxMarks,
        percentage,
        grade: computeLetterGrade(percentage),
        is_published: exam.resultVisibility !== "HIDDEN",
        published_at: exam.resultVisibility !== "HIDDEN" ? now : null,
      },
      { onConflict: "attempt_id" }
    );
  }

  await recordAuditLog({
    actor: auth.user,
    action: "ATTEMPT_FINALIZED",
    resourceType: "exam_attempt",
    resourceId: attemptId,
    details: { reason: body.reason ?? "STUDENT_SUBMITTED" },
  });

  return NextResponse.json({ attempt: finalizedRow, idempotent: false });
}
