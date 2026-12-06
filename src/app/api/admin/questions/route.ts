import { NextResponse } from "next/server";
import { randomUUID } from "crypto";
import { z } from "zod";
import { requireApiRole } from "@/lib/auth/session";
import { isDemoMode } from "@/lib/env";
import { getDemoState, saveDemoState } from "@/lib/demo/store";
import { getQuestionsForOrg } from "@/lib/db/repo";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { recordAuditLog } from "@/lib/services/audit";
import type { Question } from "@/types/domain";

const createQuestionSchema = z.object({
  title: z.string().min(3).max(200),
  description: z.string().min(10).max(10000),
  questionType: z.enum(["CODING", "MCQ"]).default("CODING"),
  difficulty: z.enum(["EASY", "MEDIUM", "HARD"]),
  topicTags: z.array(z.string()).default([]),
  inputFormat: z.string().default(""),
  outputFormat: z.string().default(""),
  constraints: z.string().default(""),
  mcqOptions: z.array(z.string()).optional(),
  correctOptionIndex: z.number().int().min(0).max(10).optional(),
  maxMarks: z.number().int().min(1).max(200).default(20),
  timeLimitMs: z.number().int().min(500).max(10000).default(2000),
  memoryLimitKb: z.number().int().min(32768).max(524288).default(262144),
  testCases: z
    .array(
      z.object({
        input: z.string(),
        expectedOutput: z.string(),
        isHidden: z.boolean(),
        weight: z.number().int().min(1).default(1),
      })
    )
    .default([]),
});

export async function GET() {
  const auth = await requireApiRole(["SUPER_ADMIN", "EXAMINER"]);
  if ("error" in auth) return auth.error;

  const questions = await getQuestionsForOrg(auth.user.organizationId);
  return NextResponse.json({ questions });
}

export async function POST(request: Request) {
  const auth = await requireApiRole(["SUPER_ADMIN", "EXAMINER"]);
  if ("error" in auth) return auth.error;

  const parsed = createQuestionSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Validation failed", details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const data = parsed.data;
  const now = new Date().toISOString();
  const qId = randomUUID();
  const qvId = randomUUID();
  const slug =
    data.title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "") +
    "-" +
    qId.slice(0, 6);

  if (isDemoMode()) {
    const state = getDemoState();
    const question: Question = {
      id: qId,
      organizationId: auth.user.organizationId,
      currentVersionId: qvId,
      questionType: data.questionType,
      title: data.title,
      slug,
      description: data.description,
      difficulty: data.difficulty,
      topicTags: data.topicTags,
      inputFormat: data.inputFormat,
      outputFormat: data.outputFormat,
      constraints: data.constraints,
      examples: data.testCases
        .filter((t) => !t.isHidden)
        .slice(0, 2)
        .map((t) => ({ input: t.input, output: t.expectedOutput })),
      mcqOptions: data.mcqOptions,
      correctOptionIndex: data.correctOptionIndex,
      maxMarks: data.maxMarks,
      timeLimitMs: data.timeLimitMs,
      memoryLimitKb: data.memoryLimitKb,
      comparisonMode: "NORMALIZED_WHITESPACE",
      supportedLanguages: ["c", "cpp", "python3", "java", "javascript"],
      starterTemplates: {
        python3: "# Write your Python 3 solution here\n",
        javascript: "// Write your JavaScript (Node.js) solution here\n",
        cpp: "#include <iostream>\nusing namespace std;\nint main() {\n    return 0;\n}\n",
        c: "#include <stdio.h>\nint main() {\n    return 0;\n}\n",
        java: "public class Main {\n    public static void main(String[] args) {}\n}\n",
      },
      testCases: data.testCases.map((tc, idx) => ({
        id: randomUUID(),
        questionVersionId: qvId,
        input: tc.input,
        expectedOutput: tc.expectedOutput,
        isHidden: tc.isHidden,
        weight: tc.weight,
        orderIndex: idx,
      })),
      versionNumber: 1,
      createdAt: now,
      updatedAt: now,
    };

    state.questions.unshift(question);
    saveDemoState(state);

    await recordAuditLog({
      actor: auth.user,
      action: "QUESTION_CREATED",
      resourceType: "question",
      resourceId: question.id,
      details: { title: question.title },
    });

    return NextResponse.json({ question }, { status: 201 });
  }

  const admin = createSupabaseAdminClient();
  await admin.from("questions").insert({
    id: qId,
    organization_id: auth.user.organizationId,
    slug,
    current_version_id: qvId,
    created_by: auth.user.id,
  });

  await admin.from("question_versions").insert({
    id: qvId,
    question_id: qId,
    version_number: 1,
    question_type: data.questionType,
    title: data.title,
    description: data.description,
    difficulty: data.difficulty,
    topic_tags: data.topicTags,
    input_format: data.inputFormat,
    output_format: data.outputFormat,
    constraints: data.constraints,
    examples: data.testCases
      .filter((t) => !t.isHidden)
      .slice(0, 2)
      .map((t) => ({ input: t.input, output: t.expectedOutput })),
    mcq_options: data.mcqOptions ?? [],
    correct_option_index: data.correctOptionIndex ?? null,
    max_marks: data.maxMarks,
    time_limit_ms: data.timeLimitMs,
    memory_limit_kb: data.memoryLimitKb,
    created_by: auth.user.id,
  });

  if (data.testCases.length > 0) {
    await admin.from("test_cases").insert(
      data.testCases.map((tc, idx) => ({
        question_version_id: qvId,
        input: tc.input,
        expected_output: tc.expectedOutput,
        is_hidden: tc.isHidden,
        weight: tc.weight,
        order_index: idx,
      }))
    );
  }

  await recordAuditLog({
    actor: auth.user,
    action: "QUESTION_CREATED",
    resourceType: "question",
    resourceId: qId,
    details: { title: data.title },
  });

  return NextResponse.json({ question: { id: qId, title: data.title } }, { status: 201 });
}

const deleteQuestionSchema = z.object({
  questionId: z.string().uuid(),
});

export async function DELETE(request: Request) {
  const auth = await requireApiRole(["SUPER_ADMIN", "EXAMINER"]);
  if ("error" in auth) return auth.error;

  const parsed = deleteQuestionSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid questionId" }, { status: 400 });
  }

  if (isDemoMode()) {
    const state = getDemoState();
    state.questions = state.questions.filter(
      (q) => !(q.id === parsed.data.questionId && q.organizationId === auth.user.organizationId)
    );
    saveDemoState(state);
    await recordAuditLog({
      actor: auth.user,
      action: "QUESTION_DELETED",
      resourceType: "question",
      resourceId: parsed.data.questionId,
    });
    return NextResponse.json({ ok: true });
  }

  const admin = createSupabaseAdminClient();
  // Remove references in exam_questions first so RESTRICT FK doesn't block deletion
  await admin.from("exam_questions").delete().eq("question_id", parsed.data.questionId);
  const { error } = await admin
    .from("questions")
    .delete()
    .eq("id", parsed.data.questionId)
    .eq("organization_id", auth.user.organizationId);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  await recordAuditLog({
    actor: auth.user,
    action: "QUESTION_DELETED",
    resourceType: "question",
    resourceId: parsed.data.questionId,
  });

  return NextResponse.json({ ok: true });
}
