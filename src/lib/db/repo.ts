import { isDemoMode } from "@/lib/env";
import { getDemoState } from "@/lib/demo/store";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import type {
  AuditLog,
  CodeDraft,
  CodeSubmission,
  Exam,
  ExamAttempt,
  Organization,
  PlatformSettings,
  Question,
  RecordingSegment,
  SessionUser,
  SupportedLanguage,
  UserRole,
  ViolationEvent,
} from "@/types/domain";
import type { DemoGroup, DemoResult } from "@/lib/demo/seed-data";

function mapExamRow(r: Record<string, unknown>, questionIds: string[] = []): Exam {
  return {
    id: r.id as string,
    organizationId: r.organization_id as string,
    title: r.title as string,
    description: (r.description as string) ?? "",
    instructions: (r.instructions as string) ?? "",
    status: r.status as Exam["status"],
    timingMode: r.timing_mode as Exam["timingMode"],
    gradingPolicy: r.grading_policy as Exam["gradingPolicy"],
    resultVisibility: r.result_visibility as Exam["resultVisibility"],
    startsAt: r.starts_at as string,
    endsAt: r.ends_at as string,
    durationMinutes: Number(r.duration_minutes ?? 30),
    lateEntryMinutes: Number(r.late_entry_minutes ?? 15),
    maxMarks: Number(r.max_marks ?? 100),
    allowedLanguages: (r.allowed_languages as SupportedLanguage[]) ?? ["python3", "cpp", "javascript"],
    randomizeQuestions: Boolean(r.randomize_questions),
    proctoringRequired: Boolean(r.proctoring_required),
    cameraRequired: Boolean(r.camera_required),
    fullscreenRequired: Boolean(r.fullscreen_required),
    disableExternalPaste: Boolean(r.disable_external_paste),
    screenSwitchGraceSeconds: Number(r.screen_switch_grace_seconds ?? 10),
    cameraGraceSeconds: Number(r.camera_grace_seconds ?? 30),
    networkGraceSeconds: Number(r.network_grace_seconds ?? 60),
    maxViolations: Number(r.max_violations ?? 5),
    maxCumulativeViolationSeconds: Number(r.max_cumulative_violation_seconds ?? 60),
    maxSubmissionAttemptsPerQuestion: Number(r.max_submission_attempts_per_question ?? 25),
    retentionDays: Number(r.retention_days ?? 30),
    entryLocked: Boolean(r.entry_locked),
    leaderboardEnabled: Boolean(r.leaderboard_enabled),
    questionIds,
    createdBy: r.created_by as string,
    createdAt: r.created_at as string,
    updatedAt: r.updated_at as string,
  };
}

function mapAttemptRow(r: Record<string, unknown>): ExamAttempt {
  return {
    id: r.id as string,
    organizationId: r.organization_id as string,
    examId: r.exam_id as string,
    studentId: r.student_id as string,
    status: r.status as ExamAttempt["status"],
    startedAt: (r.started_at as string | null) ?? null,
    deadlineAt: (r.deadline_at as string | null) ?? null,
    lastHeartbeatAt: (r.last_heartbeat_at as string | null) ?? null,
    currentQuestionId: (r.current_question_id as string | null) ?? null,
    activeSessionId: (r.active_session_id as string | null) ?? null,
    violationCount: Number(r.violation_count ?? 0),
    cumulativeViolationSeconds: Number(r.cumulative_violation_seconds ?? 0),
    warningDeadlineAt: (r.warning_deadline_at as string | null) ?? null,
    warningIncidentId: (r.warning_incident_id as string | null) ?? null,
    cameraStatus: (r.camera_status as ExamAttempt["cameraStatus"]) ?? "ACTIVE",
    networkStatus: (r.network_status as ExamAttempt["networkStatus"]) ?? "ONLINE",
    mediaRoomId: (r.media_room_id as string | null) ?? null,
    recordingStatus: (r.recording_status as ExamAttempt["recordingStatus"]) ?? "NOT_STARTED",
    submissionReason: (r.submission_reason as string | null) ?? null,
    finalizedAt: (r.finalized_at as string | null) ?? null,
    markedForReviewIds: (r.marked_for_review_ids as string[]) ?? [],
    createdAt: r.created_at as string,
    updatedAt: r.updated_at as string,
  };
}

export async function getPlatformSettings(): Promise<PlatformSettings> {
  if (isDemoMode()) return getDemoState().platformSettings;

  const admin = createSupabaseAdminClient();
  const { data } = await admin.from("platform_settings").select("*").limit(1).maybeSingle();
  if (!data) {
    return {
      id: "default",
      platformLocked: false,
      lockReason: null,
      lockedAt: null,
      lockedBy: null,
      defaultTimezone: "Asia/Kolkata",
      defaultDurationMinutes: 30,
      defaultScreenSwitchGraceSeconds: 10,
      defaultRetentionDays: 30,
      updatedAt: new Date().toISOString(),
    };
  }
  return {
    id: data.id,
    platformLocked: Boolean(data.platform_locked),
    lockReason: data.lock_reason,
    lockedAt: data.locked_at,
    lockedBy: data.locked_by,
    defaultTimezone: data.default_timezone ?? "Asia/Kolkata",
    defaultDurationMinutes: Number(data.default_duration_minutes ?? 30),
    defaultScreenSwitchGraceSeconds: Number(data.default_screen_switch_grace_seconds ?? 10),
    defaultRetentionDays: Number(data.default_retention_days ?? 30),
    updatedAt: data.updated_at,
  };
}

export async function getOrganization(orgId: string): Promise<Organization> {
  if (isDemoMode()) {
    const state = getDemoState();
    return state.organizations.find((o) => o.id === orgId) ?? state.organizations[0];
  }

  const admin = createSupabaseAdminClient();
  const { data } = await admin.from("organizations").select("*").eq("id", orgId).single();
  return {
    id: data?.id ?? orgId,
    name: data?.name ?? "LekTech Internships",
    slug: data?.slug ?? "lektech-internships",
    timezone: data?.timezone ?? "Asia/Kolkata",
    allowMinorExams: Boolean(data?.allow_minor_exams),
    privacyPolicyUrl: data?.privacy_policy_url ?? null,
    defaultRetentionDays: Number(data?.default_retention_days ?? 30),
    createdAt: data?.created_at ?? new Date().toISOString(),
  };
}

export async function getExamsForOrg(orgId: string): Promise<Exam[]> {
  if (isDemoMode()) {
    return getDemoState().exams.filter((e) => e.organizationId === orgId);
  }
  const admin = createSupabaseAdminClient();
  const { data: exams } = await admin
    .from("exams")
    .select("*, exam_questions(question_id, order_index)")
    .eq("organization_id", orgId)
    .order("created_at", { ascending: false });

  return (exams ?? []).map((e) => {
    const eqs = ((e.exam_questions as Array<{ question_id: string; order_index: number }>) ?? [])
      .sort((a, b) => a.order_index - b.order_index)
      .map((q) => q.question_id);
    return mapExamRow(e, eqs);
  });
}

export async function getEnrolledExamsForStudent(
  orgId: string,
  studentId: string
): Promise<Exam[]> {
  if (isDemoMode()) {
    const state = getDemoState();
    return state.exams.filter(
      (e) =>
        e.organizationId === orgId &&
        (state.enrollments[e.id] ?? []).includes(studentId)
    );
  }
  const admin = createSupabaseAdminClient();
  const { data: enrollments } = await admin
    .from("exam_enrollments")
    .select("exam_id")
    .eq("student_id", studentId);
  const ids = (enrollments ?? []).map((r) => r.exam_id as string);
  if (ids.length === 0) return [];

  const { data: exams } = await admin
    .from("exams")
    .select("*, exam_questions(question_id, order_index)")
    .eq("organization_id", orgId)
    .in("id", ids)
    .order("starts_at", { ascending: true });

  return (exams ?? []).map((e) => {
    const eqs = ((e.exam_questions as Array<{ question_id: string; order_index: number }>) ?? [])
      .sort((a, b) => a.order_index - b.order_index)
      .map((q) => q.question_id);
    return mapExamRow(e, eqs);
  });
}

export async function getExamById(examId: string, orgId: string): Promise<Exam | null> {
  if (isDemoMode()) {
    return (
      getDemoState().exams.find(
        (e) => e.id === examId && e.organizationId === orgId
      ) ?? null
    );
  }
  const admin = createSupabaseAdminClient();
  const { data } = await admin
    .from("exams")
    .select("*, exam_questions(question_id, order_index)")
    .eq("id", examId)
    .eq("organization_id", orgId)
    .maybeSingle();
  if (!data) return null;
  const eqs = ((data.exam_questions as Array<{ question_id: string; order_index: number }>) ?? [])
    .sort((a, b) => a.order_index - b.order_index)
    .map((q) => q.question_id);
  return mapExamRow(data, eqs);
}

export async function getQuestionsForOrg(orgId: string): Promise<Question[]> {
  if (isDemoMode()) {
    return getDemoState().questions.filter((q) => q.organizationId === orgId);
  }
  const admin = createSupabaseAdminClient();
  const { data } = await admin
    .from("questions")
    .select("*")
    .eq("organization_id", orgId)
    .order("created_at", { ascending: false });

  if (!data || data.length === 0) return [];
  const versionIds = data.map((q) => q.current_version_id).filter(Boolean);

  const [{ data: versions }, { data: testCases }, { data: templates }] =
    await Promise.all([
      admin.from("question_versions").select("*").in("id", versionIds),
      admin.from("test_cases").select("*").in("question_version_id", versionIds).order("order_index"),
      admin.from("code_templates").select("*").in("question_version_id", versionIds),
    ]);

  return data.map((q) => {
    const qv = (versions ?? []).find((v) => v.id === q.current_version_id);
    const tcs = (testCases ?? []).filter((t) => t.question_version_id === q.current_version_id);
    const tpls = (templates ?? []).filter((t) => t.question_version_id === q.current_version_id);
    const starterTemplates: Record<SupportedLanguage, string> = {
      c: "",
      cpp: "",
      python3: "",
      java: "",
      javascript: "",
    };
    for (const tp of tpls) {
      starterTemplates[tp.language as SupportedLanguage] = tp.starter_code;
    }

    return {
      id: q.id,
      organizationId: q.organization_id,
      currentVersionId: q.current_version_id,
      questionType: (qv?.question_type ?? "CODING") as Question["questionType"],
      title: qv?.title ?? q.slug,
      slug: q.slug,
      description: qv?.description ?? "",
      difficulty: (qv?.difficulty ?? "MEDIUM") as Question["difficulty"],
      topicTags: qv?.topic_tags ?? [],
      inputFormat: qv?.input_format ?? "",
      outputFormat: qv?.output_format ?? "",
      constraints: qv?.constraints ?? "",
      examples: qv?.examples ?? [],
      mcqOptions: qv?.mcq_options ?? [],
      correctOptionIndex: qv?.correct_option_index ?? null,
      maxMarks: Number(qv?.max_marks ?? 20),
      timeLimitMs: Number(qv?.time_limit_ms ?? 2000),
      memoryLimitKb: Number(qv?.memory_limit_kb ?? 262144),
      comparisonMode: qv?.comparison_mode ?? "NORMALIZED_WHITESPACE",
      numericTolerance: qv?.numeric_tolerance ?? null,
      supportedLanguages: (qv?.supported_languages ?? ["python3", "cpp", "javascript"]) as SupportedLanguage[],
      starterTemplates,
      referenceSolution: qv?.reference_solution ?? undefined,
      testCases: tcs.map((tc) => ({
        id: tc.id,
        questionVersionId: tc.question_version_id,
        input: tc.input,
        expectedOutput: tc.expected_output,
        isHidden: Boolean(tc.is_hidden),
        weight: Number(tc.weight ?? 1),
        orderIndex: Number(tc.order_index ?? 0),
      })),
      versionNumber: Number(qv?.version_number ?? 1),
      createdAt: q.created_at,
      updatedAt: q.updated_at,
    };
  });
}

export async function getUsersForOrg(
  orgId: string,
  role?: UserRole
): Promise<SessionUser[]> {
  if (isDemoMode()) {
    return getDemoState()
      .users.filter((u) => u.organizationId === orgId && (!role || u.role === role))
      .map(({ passwordHash: _ignored, ...safe }) => {
        void _ignored;
        return safe;
      });
  }

  const admin = createSupabaseAdminClient();
  let query = admin
    .from("organization_memberships")
    .select(
      `role, is_active, organizations ( name ), profiles ( id, email, full_name, registration_number, department, semester, division, batch, is_active, must_change_password )`
    )
    .eq("organization_id", orgId);

  if (role) query = query.eq("role", role);
  const { data } = await query;

  return (data ?? []).map((row) => {
    const p = row.profiles as unknown as Record<string, unknown>;
    const org = row.organizations as unknown as { name?: string } | null;
    return {
      id: p.id as string,
      email: p.email as string,
      fullName: p.full_name as string,
      role: row.role as UserRole,
      organizationId: orgId,
      organizationName: org?.name ?? "LekTech Internships",
      registrationNumber: (p.registration_number as string | null) ?? null,
      department: (p.department as string | null) ?? null,
      semester: (p.semester as string | null) ?? null,
      division: (p.division as string | null) ?? null,
      batch: (p.batch as string | null) ?? null,
      isActive: Boolean(p.is_active),
      mustChangePassword: Boolean(p.must_change_password),
      mfaVerified: true,
    };
  });
}

export async function getAttemptsForOrg(orgId: string): Promise<ExamAttempt[]> {
  if (isDemoMode()) {
    return getDemoState().attempts.filter((a) => a.organizationId === orgId);
  }
  const admin = createSupabaseAdminClient();
  const { data } = await admin
    .from("exam_attempts")
    .select("*")
    .eq("organization_id", orgId)
    .order("created_at", { ascending: false });
  return (data ?? []).map(mapAttemptRow);
}

export async function getAttemptsForExam(examId: string): Promise<ExamAttempt[]> {
  if (isDemoMode()) {
    return getDemoState().attempts.filter((a) => a.examId === examId);
  }
  const admin = createSupabaseAdminClient();
  const { data } = await admin
    .from("exam_attempts")
    .select("*")
    .eq("exam_id", examId)
    .order("created_at", { ascending: false });
  return (data ?? []).map(mapAttemptRow);
}

export async function getAttemptForStudentExam(
  examId: string,
  studentId: string
): Promise<ExamAttempt | null> {
  if (isDemoMode()) {
    return (
      getDemoState().attempts.find(
        (a) => a.examId === examId && a.studentId === studentId
      ) ?? null
    );
  }
  const admin = createSupabaseAdminClient();
  const { data } = await admin
    .from("exam_attempts")
    .select("*")
    .eq("exam_id", examId)
    .eq("student_id", studentId)
    .maybeSingle();
  return data ? mapAttemptRow(data) : null;
}

export async function getDraftsForAttempt(attemptId: string): Promise<CodeDraft[]> {
  if (isDemoMode()) {
    return getDemoState().drafts.filter((d) => d.attemptId === attemptId);
  }
  const admin = createSupabaseAdminClient();
  const { data } = await admin
    .from("code_drafts")
    .select("*")
    .eq("attempt_id", attemptId);
  return (data ?? []).map((d) => ({
    id: d.id,
    attemptId: d.attempt_id,
    questionId: d.question_id,
    language: d.language as SupportedLanguage,
    sourceCode: d.source_code,
    selectedOptionIndex: d.selected_option_index ?? null,
    version: Number(d.version ?? 1),
    updatedAt: d.updated_at,
  }));
}

export async function getSubmissionsForOrg(orgId: string): Promise<CodeSubmission[]> {
  if (isDemoMode()) {
    return getDemoState().submissions;
  }
  const admin = createSupabaseAdminClient();
  const { data } = await admin
    .from("code_submissions")
    .select("*")
    .eq("organization_id", orgId)
    .order("created_at", { ascending: false })
    .limit(100);
  return (data ?? []).map((s) => ({
    id: s.id,
    attemptId: s.attempt_id,
    examId: s.exam_id,
    studentId: s.student_id,
    questionId: s.question_id,
    language: s.language as SupportedLanguage,
    sourceCode: s.source_code,
    verdict: s.verdict,
    score: Number(s.score ?? 0),
    maxMarks: Number(s.max_marks ?? 0),
    publicPassed: Number(s.public_passed ?? 0),
    publicTotal: Number(s.public_total ?? 0),
    hiddenPassed: Number(s.hidden_passed ?? 0),
    hiddenTotal: Number(s.hidden_total ?? 0),
    executionTimeMs: s.execution_time_ms ?? null,
    memoryKb: s.memory_kb ?? null,
    compilerOutput: s.compiler_output ?? null,
    isFinalSnapshot: Boolean(s.is_final_snapshot),
    createdAt: s.created_at,
  }));
}

export async function getViolationsForAttempt(attemptId: string): Promise<ViolationEvent[]> {
  if (isDemoMode()) {
    return getDemoState().violations.filter((v) => v.attemptId === attemptId);
  }
  const admin = createSupabaseAdminClient();
  const { data } = await admin
    .from("violation_events")
    .select("*")
    .eq("attempt_id", attemptId)
    .order("occurred_at", { ascending: false });
  return (data ?? []).map((v) => ({
    id: v.id,
    organizationId: v.organization_id,
    studentId: v.student_id,
    examId: v.exam_id,
    attemptId: v.attempt_id,
    eventType: v.event_type,
    severity: v.severity,
    occurredAt: v.occurred_at,
    clientTimestamp: v.client_timestamp,
    durationSeconds: v.duration_seconds,
    dedupeKey: v.dedupe_key,
    metadata: (v.metadata as Record<string, unknown>) ?? {},
    reviewStatus: v.review_status,
    reviewerNotes: v.reviewer_notes,
    reviewedBy: v.reviewed_by,
    reviewedAt: v.reviewed_at,
  }));
}

export async function getRecordingsForAttempt(attemptId: string): Promise<RecordingSegment[]> {
  if (isDemoMode()) {
    return getDemoState().recordings.filter((r) => r.attemptId === attemptId);
  }
  const admin = createSupabaseAdminClient();
  const { data } = await admin
    .from("recording_segments")
    .select("*")
    .eq("attempt_id", attemptId)
    .order("segment_sequence", { ascending: true });
  return (data ?? []).map((r) => ({
    id: r.id,
    recordingJobId: r.recording_job_id,
    attemptId: r.attempt_id,
    examId: r.exam_id,
    organizationId: r.organization_id,
    segmentSequence: Number(r.segment_sequence),
    intervalStartSeconds: Number(r.interval_start_seconds),
    intervalEndSeconds: Number(r.interval_end_seconds),
    storageKey: r.storage_key,
    status: r.status,
    durationSeconds: Number(r.duration_seconds),
    fileSizeBytes: r.file_size_bytes ?? null,
    startedAt: r.started_at,
    endedAt: r.ended_at,
    retentionExpiresAt: r.retention_expires_at,
    preservedForReview: Boolean(r.preserved_for_review),
  }));
}

export async function getResultsForOrg(orgId: string): Promise<DemoResult[]> {
  if (isDemoMode()) {
    return getDemoState().results.filter((r) => r.organizationId === orgId);
  }
  const admin = createSupabaseAdminClient();
  const { data } = await admin
    .from("exam_results")
    .select("*")
    .eq("organization_id", orgId)
    .order("updated_at", { ascending: false });
  return (data ?? []).map((r) => ({
    id: r.id,
    organizationId: r.organization_id,
    examId: r.exam_id,
    attemptId: r.attempt_id,
    studentId: r.student_id,
    totalScore: Number(r.total_score ?? 0),
    maxMarks: Number(r.max_marks ?? 0),
    percentage: Number(r.percentage ?? 0),
    grade: r.grade ?? "F",
    isPublished: Boolean(r.is_published),
    publishedAt: r.published_at ?? null,
    questionScores: {},
  }));
}

export async function getAuditLogsForOrg(orgId: string): Promise<AuditLog[]> {
  if (isDemoMode()) {
    return getDemoState().auditLogs.filter(
      (l) => !l.organizationId || l.organizationId === orgId
    );
  }
  const admin = createSupabaseAdminClient();
  const { data } = await admin
    .from("audit_logs")
    .select("*")
    .eq("organization_id", orgId)
    .order("created_at", { ascending: false })
    .limit(100);
  return (data ?? []).map((l) => ({
    id: l.id,
    organizationId: l.organization_id,
    actorId: l.actor_id,
    actorEmail: l.actor_email,
    actorRole: l.actor_role,
    action: l.action,
    resourceType: l.resource_type,
    resourceId: l.resource_id,
    details: (l.details as Record<string, unknown>) ?? {},
    ipAddress: l.ip_address,
    createdAt: l.created_at,
  }));
}

export async function getGroupsForOrg(orgId: string): Promise<DemoGroup[]> {
  if (isDemoMode()) {
    return getDemoState().groups.filter((g) => g.organizationId === orgId);
  }
  const admin = createSupabaseAdminClient();
  const { data } = await admin
    .from("student_groups")
    .select("*, group_members(student_id)")
    .eq("organization_id", orgId);
  return (data ?? []).map((g) => ({
    id: g.id,
    organizationId: g.organization_id,
    name: g.name,
    department: g.department ?? "",
    semester: g.semester ?? "",
    division: g.division ?? "",
    batch: g.batch ?? "",
    studentIds: ((g.group_members as Array<{ student_id: string }>) ?? []).map(
      (m) => m.student_id
    ),
  }));
}
