import { NextResponse } from "next/server";
import { z } from "zod";
import { requireApiRole } from "@/lib/auth/session";
import { isDemoMode } from "@/lib/env";
import { getDemoState } from "@/lib/demo/store";
import { getExamById, getQuestionsForOrg } from "@/lib/db/repo";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { getExecutionProvider } from "@/lib/providers/execution";
import {
  checkAttemptDeadlineOrWarningExpired,
  isAttemptFinalized,
} from "@/lib/services/attempt-state-machine";
import { checkRateLimit } from "@/lib/services/rate-limit";
import { compareOutputs } from "@/lib/services/grading";
import type { ExamAttempt } from "@/types/domain";

const runSchema = z.object({
  questionId: z.string(),
  language: z.enum(["c", "cpp", "python3", "java", "javascript"]),
  sourceCode: z.string().min(1).max(100_000),
  customInput: z.string().max(20_000).optional(),
});

export async function POST(
  request: Request,
  context: { params: Promise<{ attemptId: string }> }
) {
  const auth = await requireApiRole(["STUDENT"]);
  if ("error" in auth) return auth.error;

  const rl = checkRateLimit({
    key: `run:${auth.user.id}`,
    maxRequests: 15,
    windowMs: 60_000,
  });
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Execution rate limit exceeded. Please wait a few seconds." },
      { status: 429, headers: { "Retry-After": String(rl.retryAfterSeconds) } }
    );
  }

  const { attemptId } = await context.params;
  const parsed = runSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid execution payload" }, { status: 400 });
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
      { error: "Attempt is finalized or deadline expired." },
      { status: 403 }
    );
  }

  const [exam, questions] = await Promise.all([
    getExamById(attempt.examId, auth.user.organizationId),
    getQuestionsForOrg(auth.user.organizationId),
  ]);
  const question = questions.find((q) => q.id === parsed.data.questionId);

  if (!exam || !question || !exam.allowedLanguages.includes(parsed.data.language)) {
    return NextResponse.json(
      { error: "Question or language is not permitted in this examination." },
      { status: 400 }
    );
  }

  const provider = getExecutionProvider();

  if (parsed.data.customInput !== undefined) {
    const sub = await provider.submitExecution({
      sourceCode: parsed.data.sourceCode,
      language: parsed.data.language,
      stdin: parsed.data.customInput,
      timeLimitMs: question.timeLimitMs,
      memoryLimitKb: question.memoryLimitKb,
    });
    const result = await provider.getExecutionResult(sub.externalToken);
    return NextResponse.json({ mode: "CUSTOM", result });
  }

  const publicCases = question.testCases.filter((tc) => !tc.isHidden);
  const caseResults = [];

  for (const tc of publicCases) {
    const sub = await provider.submitExecution({
      sourceCode: parsed.data.sourceCode,
      language: parsed.data.language,
      stdin: tc.input,
      expectedOutput: tc.expectedOutput,
      timeLimitMs: question.timeLimitMs,
      memoryLimitKb: question.memoryLimitKb,
    });
    const res = await provider.getExecutionResult(sub.externalToken);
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

    caseResults.push({
      testCaseId: tc.id,
      input: tc.input,
      expectedOutput: tc.expectedOutput,
      actualOutput: res.stdout,
      stderr: res.stderr,
      compileOutput: res.compileOutput,
      verdict: passed ? "ACCEPTED" : res.verdict === "ACCEPTED" ? "WRONG_ANSWER" : res.verdict,
      executionTimeMs: res.executionTimeMs,
      memoryKb: res.memoryKb,
      isDemoSimulation: res.isDemoSimulation,
    });
  }

  return NextResponse.json({ mode: "PUBLIC", results: caseResults });
}
