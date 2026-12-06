import {
  PRODUCTION_QUESTIONS,
  toDomainQuestion,
} from "@/lib/data/production-questions";
import type {
  AuditLog,
  CodeDraft,
  CodeSubmission,
  Exam,
  ExamAccommodation,
  ExamAttempt,
  Organization,
  PlatformSettings,
  Question,
  RecordingSegment,
  SessionUser,
  ViolationEvent,
} from "@/types/domain";

export interface DemoAccount extends SessionUser {
  passwordHash: string; // Stored as demo-only salted/prefixed string, never plaintext
}

export interface DemoGroup {
  id: string;
  organizationId: string;
  name: string;
  department: string;
  semester: string;
  division: string;
  batch: string;
  studentIds: string[];
}

export interface DemoAnnouncement {
  id: string;
  examId: string;
  organizationId: string;
  senderId: string;
  targetStudentId: string | null;
  message: string;
  createdAt: string;
}

export interface DemoResult {
  id: string;
  organizationId: string;
  examId: string;
  attemptId: string;
  studentId: string;
  totalScore: number;
  maxMarks: number;
  percentage: number;
  grade: string;
  isPublished: boolean;
  publishedAt: string | null;
  questionScores: Record<string, { score: number; maxMarks: number; manualAdjustment: number; adjustmentReason?: string }>;
}

export interface DemoState {
  organizations: Organization[];
  platformSettings: PlatformSettings;
  users: DemoAccount[];
  groups: DemoGroup[];
  questions: Question[];
  exams: Exam[];
  enrollments: Record<string, string[]>; // examId -> studentIds
  accommodations: ExamAccommodation[];
  proctorAssignments: Record<string, string[]>; // examId -> proctorIds
  attempts: ExamAttempt[];
  drafts: CodeDraft[];
  submissions: CodeSubmission[];
  violations: ViolationEvent[];
  recordings: RecordingSegment[];
  announcements: DemoAnnouncement[];
  results: DemoResult[];
  auditLogs: AuditLog[];
  privacyAcknowledgements: Array<{
    examId: string;
    studentId: string;
    acknowledgedAt: string;
  }>;
}

export const DEMO_ORG_ID = "11111111-1111-4111-8111-111111111111";
export const DEMO_EXAM_ID = "22222222-2222-4222-8222-222222222222";
export const DEMO_PAST_EXAM_ID = "22222222-2222-4222-8222-222222222223";

export function createInitialDemoState(): DemoState {
  const now = Date.now();
  const examStart = new Date(now - 15 * 60 * 1000).toISOString(); // Started 15m ago
  const examEnd = new Date(now + 105 * 60 * 1000).toISOString(); // Ends in 105m
  const pastStart = new Date(now - 3 * 24 * 60 * 60 * 1000).toISOString();
  const pastEnd = new Date(now - 3 * 24 * 60 * 60 * 1000 + 60 * 60 * 1000).toISOString();

  const users: DemoAccount[] = [
    {
      id: "00000000-0000-4000-8000-000000000001",
      email: "admin@lektech.edu",
      fullName: "LekTech Super Admin",
      role: "SUPER_ADMIN",
      organizationId: DEMO_ORG_ID,
      organizationName: "LekTech Internships",
      isActive: true,
      mustChangePassword: false,
      mfaVerified: true,
      passwordHash: "demo-sha256:Admin@2026!",
    },
    {
      id: "00000000-0000-4000-8000-000000000004",
      email: "student1@codesentinel.edu",
      fullName: "Aarav Sharma",
      role: "STUDENT",
      organizationId: DEMO_ORG_ID,
      organizationName: "LekTech Internships",
      registrationNumber: "CS2026001",
      department: "Computer Science",
      semester: "Semester 4",
      division: "A",
      batch: "2024-2028",
      isActive: true,
      mustChangePassword: false,
      mfaVerified: true,
      passwordHash: "demo-sha256:Student@2026!",
    },
    {
      id: "00000000-0000-4000-8000-000000000005",
      email: "student2@codesentinel.edu",
      fullName: "Diya Patel",
      role: "STUDENT",
      organizationId: DEMO_ORG_ID,
      organizationName: "LekTech Internships",
      registrationNumber: "CS2026002",
      department: "Computer Science",
      semester: "Semester 4",
      division: "A",
      batch: "2024-2028",
      isActive: true,
      mustChangePassword: false,
      mfaVerified: true,
      passwordHash: "demo-sha256:Student@2026!",
    },
    {
      id: "00000000-0000-4000-8000-000000000006",
      email: "student3@codesentinel.edu",
      fullName: "Karthik Iyer",
      role: "STUDENT",
      organizationId: DEMO_ORG_ID,
      organizationName: "LekTech Internships",
      registrationNumber: "CS2026003",
      department: "Computer Science",
      semester: "Semester 4",
      division: "B",
      batch: "2024-2028",
      isActive: true,
      mustChangePassword: false,
      mfaVerified: true,
      passwordHash: "demo-sha256:Student@2026!",
    },
  ];

  const questions: Question[] = PRODUCTION_QUESTIONS.map((q) =>
    toDomainQuestion(q, DEMO_ORG_ID)
  );

  const exams: Exam[] = [
    {
      id: DEMO_EXAM_ID,
      organizationId: DEMO_ORG_ID,
      title: "CS401: LekTech Internships Coding Assessment",
      description:
        "Timed, remotely proctored coding examination covering arrays, stacks, binary search, intervals, and dynamic programming.",
      instructions:
        "1. Keep your webcam active and stay in fullscreen mode throughout the examination.\n2. Do not switch tabs, minimize the browser, or open external applications.\n3. Screen-switch violations trigger a strict 10-second countdown; failing to return auto-submits your attempt.\n4. Hidden test cases are evaluated on Submit Solution.",
      status: "OPEN",
      timingMode: "INDIVIDUAL_DURATION",
      gradingPolicy: "HIGHEST_SCORE",
      resultVisibility: "FULL_BREAKDOWN",
      startsAt: examStart,
      endsAt: examEnd,
      durationMinutes: 30,
      lateEntryMinutes: 30,
      maxMarks: 100,
      allowedLanguages: ["c", "cpp", "python3", "java", "javascript"],
      randomizeQuestions: false,
      proctoringRequired: true,
      cameraRequired: true,
      fullscreenRequired: true,
      disableExternalPaste: true,
      screenSwitchGraceSeconds: 10,
      cameraGraceSeconds: 30,
      networkGraceSeconds: 60,
      maxViolations: 5,
      maxCumulativeViolationSeconds: 60,
      maxSubmissionAttemptsPerQuestion: 25,
      retentionDays: 30,
      entryLocked: false,
      leaderboardEnabled: false,
      questionIds: questions.map((q) => q.id),
      createdBy: "00000000-0000-4000-8000-000000000002",
      createdAt: new Date(now - 86400000).toISOString(),
      updatedAt: new Date(now - 3600000).toISOString(),
    },
    {
      id: DEMO_PAST_EXAM_ID,
      organizationId: DEMO_ORG_ID,
      title: "CS302: Practice Assessment — Algorithmic Warmup",
      description: "Completed practice assessment with published results and recording intervals.",
      instructions: "Standard coding assessment rules apply.",
      status: "COMPLETED",
      timingMode: "FIXED_WINDOW",
      gradingPolicy: "HIGHEST_SCORE",
      resultVisibility: "FULL_BREAKDOWN",
      startsAt: pastStart,
      endsAt: pastEnd,
      durationMinutes: 60,
      lateEntryMinutes: 15,
      maxMarks: 40,
      allowedLanguages: ["python3", "cpp", "javascript"],
      randomizeQuestions: false,
      proctoringRequired: true,
      cameraRequired: true,
      fullscreenRequired: true,
      disableExternalPaste: true,
      screenSwitchGraceSeconds: 10,
      cameraGraceSeconds: 30,
      networkGraceSeconds: 60,
      maxViolations: 5,
      maxCumulativeViolationSeconds: 60,
      maxSubmissionAttemptsPerQuestion: 25,
      retentionDays: 30,
      entryLocked: true,
      leaderboardEnabled: false,
      questionIds: [questions[0].id, questions[1].id],
      createdBy: "00000000-0000-4000-8000-000000000002",
      createdAt: new Date(now - 5 * 86400000).toISOString(),
      updatedAt: pastEnd,
    },
  ];

  const pastAttemptId = "55555555-5555-4555-8555-555555555501";
  const liveAttempt2Id = "55555555-5555-4555-8555-555555555502";

  const attempts: ExamAttempt[] = [
    {
      id: pastAttemptId,
      organizationId: DEMO_ORG_ID,
      examId: DEMO_PAST_EXAM_ID,
      studentId: "00000000-0000-4000-8000-000000000004",
      status: "SUBMITTED",
      startedAt: pastStart,
      deadlineAt: pastEnd,
      lastHeartbeatAt: pastEnd,
      currentQuestionId: questions[0].id,
      activeSessionId: null,
      violationCount: 1,
      cumulativeViolationSeconds: 4,
      warningDeadlineAt: null,
      warningIncidentId: null,
      cameraStatus: "ACTIVE",
      networkStatus: "ONLINE",
      mediaRoomId: `attempt-${pastAttemptId}`,
      recordingStatus: "STOPPED",
      submissionReason: "STUDENT_SUBMITTED",
      finalizedAt: pastEnd,
      markedForReviewIds: [],
      createdAt: pastStart,
      updatedAt: pastEnd,
    },
    {
      id: liveAttempt2Id,
      organizationId: DEMO_ORG_ID,
      examId: DEMO_EXAM_ID,
      studentId: "00000000-0000-4000-8000-000000000005",
      status: "ACTIVE",
      startedAt: new Date(now - 10 * 60 * 1000).toISOString(),
      deadlineAt: new Date(now + 50 * 60 * 1000).toISOString(),
      lastHeartbeatAt: new Date(now - 5000).toISOString(),
      currentQuestionId: questions[1].id,
      activeSessionId: "demo-session-diya",
      violationCount: 1,
      cumulativeViolationSeconds: 3,
      warningDeadlineAt: null,
      warningIncidentId: null,
      cameraStatus: "ACTIVE",
      networkStatus: "ONLINE",
      mediaRoomId: `attempt-${liveAttempt2Id}`,
      recordingStatus: "RECORDING",
      submissionReason: null,
      finalizedAt: null,
      markedForReviewIds: [],
      createdAt: new Date(now - 10 * 60 * 1000).toISOString(),
      updatedAt: new Date(now - 5000).toISOString(),
    },
  ];

  // Generate 20 three-minute intervals for the 60-minute past attempt
  const recordings: RecordingSegment[] = Array.from({ length: 20 }, (_, idx) => {
    const startSec = idx * 180;
    const endSec = (idx + 1) * 180;
    const segStart = new Date(new Date(pastStart).getTime() + startSec * 1000).toISOString();
    const segEnd = new Date(new Date(pastStart).getTime() + endSec * 1000).toISOString();
    return {
      id: `rec-seg-${idx + 1}`,
      recordingJobId: "rec-job-1",
      attemptId: pastAttemptId,
      examId: DEMO_PAST_EXAM_ID,
      organizationId: DEMO_ORG_ID,
      segmentSequence: idx + 1,
      intervalStartSeconds: startSec,
      intervalEndSeconds: endSec,
      storageKey: `organizations/${DEMO_ORG_ID}/exams/${DEMO_PAST_EXAM_ID}/attempts/${pastAttemptId}/recordings/rec-job-1/segment-${String(idx + 1).padStart(3, "0")}.m3u8`,
      status: idx === 11 ? "MISSING" : "AVAILABLE", // Honestly show 1 missing interval to demonstrate gap honesty
      durationSeconds: idx === 11 ? 0 : 180,
      fileSizeBytes: idx === 11 ? null : 11250000,
      startedAt: segStart,
      endedAt: segEnd,
      retentionExpiresAt: new Date(now + 27 * 86400000).toISOString(),
      preservedForReview: idx === 4,
    };
  });

  return {
    organizations: [
      {
        id: DEMO_ORG_ID,
        name: "LekTech Internships",
        slug: "lektech-internships",
        timezone: "Asia/Kolkata",
        allowMinorExams: false,
        defaultRetentionDays: 30,
        createdAt: new Date(now - 30 * 86400000).toISOString(),
      },
    ],
    platformSettings: {
      id: "platform-default",
      platformLocked: false,
      lockReason: null,
      lockedAt: null,
      lockedBy: null,
      defaultTimezone: "Asia/Kolkata",
      defaultDurationMinutes: 30,
      defaultScreenSwitchGraceSeconds: 10,
      defaultRetentionDays: 30,
      updatedAt: new Date(now).toISOString(),
    },
    users,
    groups: [
      {
        id: "grp-cs-sem4-a",
        organizationId: DEMO_ORG_ID,
        name: "CSE Sem 4 - Div A",
        department: "Computer Science",
        semester: "Semester 4",
        division: "A",
        batch: "2024-2028",
        studentIds: [
          "00000000-0000-4000-8000-000000000004",
          "00000000-0000-4000-8000-000000000005",
        ],
      },
      {
        id: "grp-cs-sem4-b",
        organizationId: DEMO_ORG_ID,
        name: "CSE Sem 4 - Div B",
        department: "Computer Science",
        semester: "Semester 4",
        division: "B",
        batch: "2024-2028",
        studentIds: ["00000000-0000-4000-8000-000000000006"],
      },
    ],
    questions,
    exams,
    enrollments: {
      [DEMO_EXAM_ID]: [
        "00000000-0000-4000-8000-000000000004",
        "00000000-0000-4000-8000-000000000005",
        "00000000-0000-4000-8000-000000000006",
      ],
      [DEMO_PAST_EXAM_ID]: [
        "00000000-0000-4000-8000-000000000004",
        "00000000-0000-4000-8000-000000000005",
      ],
    },
    accommodations: [],
    proctorAssignments: {
      [DEMO_EXAM_ID]: ["00000000-0000-4000-8000-000000000003"],
      [DEMO_PAST_EXAM_ID]: ["00000000-0000-4000-8000-000000000003"],
    },
    attempts,
    drafts: [],
    submissions: [
      {
        id: "sub-past-1",
        attemptId: pastAttemptId,
        examId: DEMO_PAST_EXAM_ID,
        studentId: "00000000-0000-4000-8000-000000000004",
        questionId: questions[0].id,
        language: "python3",
        sourceCode: "print('0 1')",
        verdict: "ACCEPTED",
        score: 20,
        maxMarks: 20,
        publicPassed: 2,
        publicTotal: 2,
        hiddenPassed: 2,
        hiddenTotal: 2,
        executionTimeMs: 42,
        memoryKb: 9400,
        compilerOutput: null,
        isFinalSnapshot: true,
        createdAt: pastEnd,
      },
      {
        id: "sub-past-2",
        attemptId: pastAttemptId,
        examId: DEMO_PAST_EXAM_ID,
        studentId: "00000000-0000-4000-8000-000000000004",
        questionId: questions[1].id,
        language: "python3",
        sourceCode: "print('true')",
        verdict: "WRONG_ANSWER",
        score: 10,
        maxMarks: 20,
        publicPassed: 1,
        publicTotal: 2,
        hiddenPassed: 1,
        hiddenTotal: 2,
        executionTimeMs: 38,
        memoryKb: 9100,
        compilerOutput: null,
        isFinalSnapshot: true,
        createdAt: pastEnd,
      },
    ],
    violations: [
      {
        id: "viol-1",
        organizationId: DEMO_ORG_ID,
        studentId: "00000000-0000-4000-8000-000000000004",
        examId: DEMO_PAST_EXAM_ID,
        attemptId: pastAttemptId,
        eventType: "TAB_HIDDEN",
        severity: "MEDIUM",
        occurredAt: new Date(new Date(pastStart).getTime() + 13 * 60 * 1000).toISOString(),
        durationSeconds: 4,
        metadata: { reason: "Window visibility changed to hidden" },
        reviewStatus: "DISMISSED",
        reviewerNotes: "Student returned within 4 seconds.",
        reviewedBy: "00000000-0000-4000-8000-000000000003",
        reviewedAt: pastEnd,
      },
      {
        id: "viol-2",
        organizationId: DEMO_ORG_ID,
        studentId: "00000000-0000-4000-8000-000000000005",
        examId: DEMO_EXAM_ID,
        attemptId: liveAttempt2Id,
        eventType: "FULLSCREEN_EXITED",
        severity: "HIGH",
        occurredAt: new Date(now - 4 * 60 * 1000).toISOString(),
        durationSeconds: 3,
        metadata: { reason: "Fullscreen exited" },
        reviewStatus: "PENDING",
      },
    ],
    recordings,
    announcements: [
      {
        id: "ann-1",
        examId: DEMO_EXAM_ID,
        organizationId: DEMO_ORG_ID,
        senderId: "00000000-0000-4000-8000-000000000002",
        targetStudentId: null,
        message: "Welcome to CS401. Please read all constraints carefully before submitting.",
        createdAt: examStart,
      },
    ],
    results: [
      {
        id: "res-past-1",
        organizationId: DEMO_ORG_ID,
        examId: DEMO_PAST_EXAM_ID,
        attemptId: pastAttemptId,
        studentId: "00000000-0000-4000-8000-000000000004",
        totalScore: 30,
        maxMarks: 40,
        percentage: 75,
        grade: "A",
        isPublished: true,
        publishedAt: pastEnd,
        questionScores: {
          [questions[0].id]: { score: 20, maxMarks: 20, manualAdjustment: 0 },
          [questions[1].id]: { score: 10, maxMarks: 20, manualAdjustment: 0 },
        },
      },
    ],
    auditLogs: [
      {
        id: "audit-1",
        organizationId: DEMO_ORG_ID,
        actorId: "00000000-0000-4000-8000-000000000002",
        actorEmail: "examiner@codesentinel.edu",
        actorRole: "EXAMINER",
        action: "EXAM_OPENED",
        resourceType: "exam",
        resourceId: DEMO_EXAM_ID,
        details: { title: "CS401: Mid-Semester Data Structures & Algorithms" },
        createdAt: examStart,
      },
    ],
    privacyAcknowledgements: [],
  };
}
