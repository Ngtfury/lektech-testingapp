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

const autosaveSchema = z.object({
  questionId: z.string(),
  language: z.enum(["c", "cpp", "python3", "java", "javascript"]),
  sourceCode: z.string().max(100_000).default(""),
  selectedOptionIndex: z.number().int().min(0).max(10).nullable().optional(),
  expectedVersion: z.number().int().min(0).optional(),
});

export async function POST(
  request: Request,
  context: { params: Promise<{ attemptId: string }> }
) {
  const auth = await requireApiRole(["STUDENT"]);
  if ("error" in auth) return auth.error;

  const { attemptId } = await context.params;
  const parsed = autosaveSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid autosave payload" }, { status: 400 });
  }

  const now = new Date();
  const nowIso = now.toISOString();
  const { questionId, language, sourceCode, selectedOptionIndex, expectedVersion } = parsed.data;

  if (isDemoMode()) {
    const state = getDemoState();
    const attempt = state.attempts.find(
      (a) => a.id === attemptId && a.studentId === auth.user.id
    );
    if (!attempt) {
      return NextResponse.json({ error: "Attempt not found" }, { status: 404 });
    }

    const expiry = checkAttemptDeadlineOrWarningExpired(attempt, now);
    if (expiry.expired || isAttemptFinalized(attempt.status)) {
      return NextResponse.json(
        { error: "Attempt is finalized or deadline expired. Edits are rejected." },
        { status: 403 }
      );
    }

    const existing = state.drafts.find(
      (d) =>
        d.attemptId === attempt.id &&
        d.questionId === questionId &&
        d.language === language
    );

    if (
      existing &&
      expectedVersion !== undefined &&
      expectedVersion < existing.version
    ) {
      return NextResponse.json(
        {
          error: "AUTOSAVE_VERSION_CONFLICT",
          serverVersion: existing.version,
          serverSourceCode: existing.sourceCode,
        },
        { status: 409 }
      );
    }

    if (existing) {
      existing.sourceCode = sourceCode;
      existing.selectedOptionIndex = selectedOptionIndex ?? existing.selectedOptionIndex;
      existing.version += 1;
      existing.updatedAt = nowIso;
      saveDemoState(state);
      return NextResponse.json({ version: existing.version, savedAt: existing.updatedAt });
    }

    const draft = {
      id: randomUUID(),
      attemptId: attempt.id,
      questionId,
      language,
      sourceCode,
      selectedOptionIndex: selectedOptionIndex ?? null,
      version: 1,
      updatedAt: nowIso,
    };
    state.drafts.push(draft);
    saveDemoState(state);
    return NextResponse.json({ version: draft.version, savedAt: draft.updatedAt });
  }

  // Production Supabase
  const admin = createSupabaseAdminClient();
  const { data: row } = await admin
    .from("exam_attempts")
    .select("id, status, deadline_at, warning_deadline_at, submission_reason")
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
  if (expiry.expired || isAttemptFinalized(row.status)) {
    return NextResponse.json(
      { error: "Attempt is finalized or deadline expired. Edits are rejected." },
      { status: 403 }
    );
  }

  const { data: existing } = await admin
    .from("code_drafts")
    .select("id, version")
    .eq("attempt_id", attemptId)
    .eq("question_id", questionId)
    .eq("language", language)
    .maybeSingle();

  const nextVersion = (existing?.version ?? 0) + 1;
  await admin.from("code_drafts").upsert(
    {
      attempt_id: attemptId,
      question_id: questionId,
      language,
      source_code: sourceCode,
      selected_option_index: selectedOptionIndex ?? null,
      version: nextVersion,
      updated_at: nowIso,
    },
    { onConflict: "attempt_id,question_id,language" }
  );

  return NextResponse.json({ version: nextVersion, savedAt: nowIso });
}
