import { NextResponse } from "next/server";
import { randomUUID } from "crypto";
import { z } from "zod";
import { requireApiRole } from "@/lib/auth/session";
import { isDemoMode } from "@/lib/env";
import { getDemoState, saveDemoState } from "@/lib/demo/store";
import { getExamsForOrg } from "@/lib/db/repo";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { recordAuditLog } from "@/lib/services/audit";
import type { Exam } from "@/types/domain";

const createExamSchema = z.object({
  title: z.string().min(3).max(200),
  description: z.string().max(2000).default(""),
  instructions: z.string().max(5000).default(""),
  startsAt: z.string(),
  endsAt: z.string(),
  durationMinutes: z.number().int().min(5).max(480).default(30),
  lateEntryMinutes: z.number().int().min(0).max(240).default(15),
  timingMode: z.enum(["FIXED_WINDOW", "INDIVIDUAL_DURATION"]).default("INDIVIDUAL_DURATION"),
  gradingPolicy: z.enum(["LATEST_SUBMISSION", "HIGHEST_SCORE"]).default("HIGHEST_SCORE"),
  resultVisibility: z.enum(["HIDDEN", "MARKS_ONLY", "FULL_BREAKDOWN"]).default("HIDDEN"),
  allowedLanguages: z
    .array(z.enum(["c", "cpp", "python3", "java", "javascript"]))
    .min(1)
    .default(["c", "cpp", "python3", "java", "javascript"]),
  randomizeQuestions: z.boolean().default(false),
  proctoringRequired: z.boolean().default(true),
  cameraRequired: z.boolean().default(true),
  fullscreenRequired: z.boolean().default(true),
  disableExternalPaste: z.boolean().default(true),
  screenSwitchGraceSeconds: z.number().int().min(0).max(120).default(10),
  cameraGraceSeconds: z.number().int().min(0).max(300).default(30),
  networkGraceSeconds: z.number().int().min(0).max(600).default(60),
  maxViolations: z.number().int().min(1).max(50).default(5),
  retentionDays: z.number().int().min(1).max(365).default(30),
  questionIds: z.array(z.string()).min(1),
  status: z.enum(["DRAFT", "SCHEDULED", "OPEN"]).default("SCHEDULED"),
});

export async function GET() {
  const auth = await requireApiRole(["SUPER_ADMIN", "EXAMINER", "PROCTOR"]);
  if ("error" in auth) return auth.error;

  const exams = await getExamsForOrg(auth.user.organizationId);
  return NextResponse.json({ exams });
}

export async function POST(request: Request) {
  const auth = await requireApiRole(["SUPER_ADMIN", "EXAMINER"]);
  if ("error" in auth) return auth.error;

  const parsed = createExamSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Validation failed", details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const data = parsed.data;
  if (new Date(data.endsAt) <= new Date(data.startsAt)) {
    return NextResponse.json(
      { error: "End time must be after start time." },
      { status: 400 }
    );
  }

  if (isDemoMode()) {
    const state = getDemoState();
    const selectedQuestions = state.questions.filter((q) =>
      data.questionIds.includes(q.id)
    );
    const maxMarks = selectedQuestions.reduce((sum, q) => sum + q.maxMarks, 0) || 100;
    const now = new Date().toISOString();

    const exam: Exam = {
      id: randomUUID(),
      organizationId: auth.user.organizationId,
      title: data.title,
      description: data.description,
      instructions: data.instructions,
      status: data.status,
      timingMode: data.timingMode,
      gradingPolicy: data.gradingPolicy,
      resultVisibility: data.resultVisibility,
      startsAt: new Date(data.startsAt).toISOString(),
      endsAt: new Date(data.endsAt).toISOString(),
      durationMinutes: data.durationMinutes,
      lateEntryMinutes: data.lateEntryMinutes,
      maxMarks,
      allowedLanguages: data.allowedLanguages,
      randomizeQuestions: data.randomizeQuestions,
      proctoringRequired: data.proctoringRequired,
      cameraRequired: data.cameraRequired,
      fullscreenRequired: data.fullscreenRequired,
      disableExternalPaste: data.disableExternalPaste,
      screenSwitchGraceSeconds: data.screenSwitchGraceSeconds,
      cameraGraceSeconds: data.cameraGraceSeconds,
      networkGraceSeconds: data.networkGraceSeconds,
      maxViolations: data.maxViolations,
      maxCumulativeViolationSeconds: 60,
      maxSubmissionAttemptsPerQuestion: 25,
      retentionDays: data.retentionDays,
      entryLocked: false,
      leaderboardEnabled: false,
      questionIds: data.questionIds,
      createdBy: auth.user.id,
      createdAt: now,
      updatedAt: now,
    };

    state.exams.unshift(exam);
    state.enrollments[exam.id] = state.users
      .filter((u) => u.role === "STUDENT" && u.organizationId === auth.user.organizationId)
      .map((u) => u.id);
    saveDemoState(state);

    await recordAuditLog({
      actor: auth.user,
      action: "EXAM_CREATED",
      resourceType: "exam",
      resourceId: exam.id,
      details: { title: exam.title, status: exam.status },
    });

    return NextResponse.json({ exam }, { status: 201 });
  }

  // Production Supabase
  const admin = createSupabaseAdminClient();
  const { data: qRows } = await admin
    .from("questions")
    .select("id, current_version_id")
    .in("id", data.questionIds);

  const examId = randomUUID();
  const { error: examErr } = await admin.from("exams").insert({
    id: examId,
    organization_id: auth.user.organizationId,
    title: data.title,
    description: data.description,
    instructions: data.instructions,
    status: data.status,
    timing_mode: data.timingMode,
    grading_policy: data.gradingPolicy,
    result_visibility: data.resultVisibility,
    starts_at: new Date(data.startsAt).toISOString(),
    ends_at: new Date(data.endsAt).toISOString(),
    duration_minutes: data.durationMinutes,
    late_entry_minutes: data.lateEntryMinutes,
    max_marks: 100,
    allowed_languages: data.allowedLanguages,
    randomize_questions: data.randomizeQuestions,
    proctoring_required: data.proctoringRequired,
    camera_required: data.cameraRequired,
    fullscreen_required: data.fullscreenRequired,
    disable_external_paste: data.disableExternalPaste,
    screen_switch_grace_seconds: data.screenSwitchGraceSeconds,
    retention_days: data.retentionDays,
    created_by: auth.user.id,
  });

  if (examErr) {
    return NextResponse.json({ error: examErr.message }, { status: 500 });
  }

  if (qRows && qRows.length > 0) {
    await admin.from("exam_questions").insert(
      qRows.map((qr, idx) => ({
        exam_id: examId,
        question_id: qr.id,
        question_version_id: qr.current_version_id,
        order_index: idx,
      }))
    );
  }

  // Enroll all org students
  const { data: orgStudents } = await admin
    .from("organization_memberships")
    .select("user_id")
    .eq("organization_id", auth.user.organizationId)
    .eq("role", "STUDENT")
    .eq("is_active", true);

  if (orgStudents && orgStudents.length > 0) {
    await admin.from("exam_enrollments").insert(
      orgStudents.map((s) => ({
        exam_id: examId,
        student_id: s.user_id,
        enrolled_by: auth.user.id,
      }))
    );
  }

  await recordAuditLog({
    actor: auth.user,
    action: "EXAM_CREATED",
    resourceType: "exam",
    resourceId: examId,
    details: { title: data.title, status: data.status },
  });

  return NextResponse.json({ exam: { id: examId, title: data.title } }, { status: 201 });
}
