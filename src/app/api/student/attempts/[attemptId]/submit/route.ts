import { NextResponse } from "next/server";
import { randomUUID } from "crypto";
import { z } from "zod";
import { requireApiRole } from "@/lib/auth/session";
import { isDemoMode } from "@/lib/env";
import { getDemoState, saveDemoState } from "@/lib/demo/store";
import { getExamById, getQuestionsForOrg } from "@/lib/db/repo";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { getExecutionProvider } from "@/lib/providers/execution";
import {
  checkAttemptDeadlineOrWarningExpired,
  isAttemptFinalized,
} from "@/lib/services/attempt-state-machine";
import { checkRateLimit } from "@/lib/services/rate-limit";
import { calculateWeightedScore, compareOutputs } from "@/lib/services/grading";
import type { CodeSubmission, ExamAttempt, ExecutionVerdict } from "@/types/domain";

const submitSchema = z.object({
  questionId: z.string(),
  language: z.enum(["c", "cpp", "python3", "java", "javascript"]),
  sourceCode: z.string().max(100_000).default(""),
  selectedOptionIndex: z.number().int().min(0).max(10).nullable().optional(),
});

export async function POST(
  request: Request,
  context: { params: Promise<{ attemptId: string }> }
) {
  const auth = await requireApiRole(["STUDENT"]);
  if ("error" in auth) return auth.error;

  const rl = checkRateLimit({
    key: `submit:${auth.user.id}`,
    maxRequests: 15,
    windowMs: 60_000,
  });
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Submission rate limit exceeded. Please wait before submitting again." },
      { status: 429, headers: { "Retry-After": String(rl.retryAfterSeconds) } }
    );
  }

  const { attemptId } = await context.params;
  const parsed = submitSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid submission payload" }, { status: 400 });
  }

  let attempt: ExamAttempt | null = null;
  if (isDemoMode()) {
    attempt =
      getDemoState().attempts.find(
        (a) => a.id === attemptId && a.studentId === auth.user.id
      ) ?? null;
  } else {
    const admin = createSupabaseAdminClient();
    const { data } = await admin
      .from("exam_attempts")
      .select("*")
      .eq("id", attemptId)
      .eq("student_id", auth.user.id)
      .maybeSingle();
    if (data) {
      attempt = {
        id: data.id,
        organizationId: data.organization_id,
        examId: data.exam_id,
        studentId: data.student_id,
        status: data.status,
        deadlineAt: data.deadline_at,
        warningDeadlineAt: data.warning_deadline_at,
        submissionReason: data.submission_reason,
      } as ExamAttempt;
    }
  }

  if (!attempt) {
    return NextResponse.json({ error: "Attempt not found" }, { status: 404 });
  }

  const expiry = checkAttemptDeadlineOrWarningExpired(attempt, new Date());
  if (expiry.expired || isAttemptFinalized(attempt.status)) {
    return NextResponse.json(
      { error: "Attempt is finalized or deadline expired. Submissions are rejected." },
      { status: 403 }
    );
  }

  const [exam, questions] = await Promise.all([
    getExamById(attempt.examId, auth.user.organizationId),
    getQuestionsForOrg(auth.user.organizationId),
  ]);
  const question = questions.find((q) => q.id === parsed.data.questionId);

  if (!exam || !question) {
    return NextResponse.json({ error: "Invalid question." }, { status: 400 });
  }

  // Handle MCQ grading directly on backend
  if (question.questionType === "MCQ") {
    const chosen = parsed.data.selectedOptionIndex;
    const isCorrect =
      chosen !== null &&
      chosen !== undefined &&
      question.correctOptionIndex !== null &&
      question.correctOptionIndex !== undefined &&
      chosen === question.correctOptionIndex;

    const submission: CodeSubmission = {
      id: randomUUID(),
      attemptId: attempt.id,
      examId: exam.id,
      studentId: auth.user.id,
      questionId: question.id,
      language: parsed.data.language,
      sourceCode: `MCQ_OPTION_${chosen ?? -1}`,
      verdict: isCorrect ? "ACCEPTED" : "WRONG_ANSWER",
      score: isCorrect ? question.maxMarks : 0,
      maxMarks: question.maxMarks,
      publicPassed: isCorrect ? 1 : 0,
      publicTotal: 1,
      hiddenPassed: 0,
      hiddenTotal: 0,
      executionTimeMs: 0,
      memoryKb: 0,
      compilerOutput: null,
      isFinalSnapshot: false,
      createdAt: new Date().toISOString(),
    };

    if (isDemoMode()) {
      const state = getDemoState();
      state.submissions.unshift(submission);
      saveDemoState(state);
    } else {
      const admin = createSupabaseAdminClient();
      await admin.from("code_submissions").insert({
        id: submission.id,
        organization_id: attempt.organizationId,
        attempt_id: attempt.id,
        exam_id: exam.id,
        student_id: auth.user.id,
        question_id: question.id,
        language: submission.language,
        source_code: submission.sourceCode,
        verdict: submission.verdict,
        score: submission.score,
        max_marks: submission.maxMarks,
        public_passed: submission.publicPassed,
        public_total: submission.publicTotal,
        hidden_passed: 0,
        hidden_total: 0,
      });
    }

    // Never reveal MCQ correctness or score to the student browser during the exam
    return NextResponse.json({
      submission: {
        ...submission,
        verdict: "QUEUED",
        score: 0,
        publicPassed: 0,
        publicTotal: 1,
      },
    });
  }

  if (!exam.allowedLanguages.includes(parsed.data.language)) {
    return NextResponse.json({ error: "Disallowed language." }, { status: 400 });
  }

  const provider = getExecutionProvider();
  const passedIds = new Set<string>();
  let publicPassed = 0;
  let publicTotal = 0;
  let hiddenPassed = 0;
  let hiddenTotal = 0;
  let overallVerdict: ExecutionVerdict = "ACCEPTED";
  let maxTimeMs = 0;
  let maxMemKb = 0;
  let compilerOutput: string | null = null;

  for (const tc of question.testCases) {
    if (tc.isHidden) hiddenTotal++;
    else publicTotal++;

    const sub = await provider.submitExecution({
      sourceCode: parsed.data.sourceCode,
      language: parsed.data.language,
      stdin: tc.input,
      expectedOutput: tc.expectedOutput,
      timeLimitMs: question.timeLimitMs,
      memoryLimitKb: question.memoryLimitKb,
    });
    const res = await provider.getExecutionResult(sub.externalToken);

    maxTimeMs = Math.max(maxTimeMs, res.executionTimeMs ?? 0);
    maxMemKb = Math.max(maxMemKb, res.memoryKb ?? 0);
    if (res.compileOutput && !compilerOutput) {
      compilerOutput = res.compileOutput;
    }

    const passed =
      res.verdict === "ACCEPTED" ||
      (res.verdict !== "COMPILATION_ERROR" &&
        res.verdict !== "RUNTIME_ERROR" &&
        res.verdict !== "TIME_LIMIT_EXCEEDED" &&
        compareOutputs({
          actual: res.stdout,
          expected: tc.expectedOutput,
          mode: question.comparisonMode,
          numericTolerance: question.numericTolerance,
        }));

    if (passed) {
      passedIds.add(tc.id);
      if (tc.isHidden) hiddenPassed++;
      else publicPassed++;
    } else if (overallVerdict === "ACCEPTED") {
      overallVerdict = res.verdict === "ACCEPTED" ? "WRONG_ANSWER" : res.verdict;
    }
  }

  const score = calculateWeightedScore({
    testCases: question.testCases,
    passedTestCaseIds: passedIds,
    maxMarks: question.maxMarks,
  });

  const submission: CodeSubmission = {
    id: randomUUID(),
    attemptId: attempt.id,
    examId: exam.id,
    studentId: auth.user.id,
    questionId: question.id,
    language: parsed.data.language,
    sourceCode: parsed.data.sourceCode,
    verdict: overallVerdict,
    score,
    maxMarks: question.maxMarks,
    publicPassed,
    publicTotal,
    hiddenPassed,
    hiddenTotal,
    executionTimeMs: maxTimeMs,
    memoryKb: maxMemKb,
    compilerOutput,
    isFinalSnapshot: false,
    createdAt: new Date().toISOString(),
  };

  if (isDemoMode()) {
    const state = getDemoState();
    state.submissions.unshift(submission);
    saveDemoState(state);
  } else {
    const admin = createSupabaseAdminClient();
    await admin.from("code_submissions").insert({
      id: submission.id,
      organization_id: attempt.organizationId,
      attempt_id: attempt.id,
      exam_id: exam.id,
      student_id: auth.user.id,
      question_id: question.id,
      language: submission.language,
      source_code: submission.sourceCode,
      verdict: submission.verdict,
      score: submission.score,
      max_marks: submission.maxMarks,
      public_passed: submission.publicPassed,
      public_total: submission.publicTotal,
      hidden_passed: submission.hiddenPassed,
      hidden_total: submission.hiddenTotal,
      execution_time_ms: submission.executionTimeMs,
      memory_kb: submission.memoryKb,
      compiler_output: submission.compilerOutput,
    });
  }

  return NextResponse.json({ submission });
}
