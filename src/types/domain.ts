export type UserRole =
  | "SUPER_ADMIN"
  | "EXAMINER"
  | "PROCTOR"
  | "STUDENT";

export type ExamStatus =
  | "DRAFT"
  | "SCHEDULED"
  | "OPEN"
  | "IN_PROGRESS"
  | "LOCKED"
  | "COMPLETED"
  | "CANCELLED";

export type TimingMode = "FIXED_WINDOW" | "INDIVIDUAL_DURATION";

export type GradingPolicy = "LATEST_SUBMISSION" | "HIGHEST_SCORE";

export type ResultVisibility = "HIDDEN" | "MARKS_ONLY" | "FULL_BREAKDOWN";

export type AttemptStatus =
  | "NOT_STARTED"
  | "PRECHECK"
  | "STARTING"
  | "ACTIVE"
  | "SECURITY_WARNING"
  | "CONNECTION_INTERRUPTED"
  | "SUBMITTING"
  | "SUBMITTED"
  | "AUTO_SUBMITTED"
  | "TERMINATED";

export type SupportedLanguage = "c" | "cpp" | "python3" | "java" | "javascript";

export type Difficulty = "EASY" | "MEDIUM" | "HARD";

export type QuestionType = "CODING" | "MCQ";

export type QuestionComparisonMode =
  | "EXACT"
  | "NORMALIZED_WHITESPACE"
  | "NUMERIC_TOLERANCE";

export type ExecutionVerdict =
  | "QUEUED"
  | "PROCESSING"
  | "ACCEPTED"
  | "WRONG_ANSWER"
  | "COMPILATION_ERROR"
  | "RUNTIME_ERROR"
  | "TIME_LIMIT_EXCEEDED"
  | "MEMORY_LIMIT_EXCEEDED"
  | "INTERNAL_ERROR";

export type ViolationEventType =
  | "TAB_HIDDEN"
  | "FULLSCREEN_EXITED"
  | "WINDOW_BLUR"
  | "RESTRICTED_PASTE"
  | "COMPETING_SESSION"
  | "CAMERA_INTERRUPTED"
  | "NETWORK_INTERRUPTED"
  | "HEARTBEAT_MISSING"
  | "RECORDING_FAILED"
  | "SECURITY_WARNING_ISSUED"
  | "WARNING_RESOLVED"
  | "WARNING_EXPIRED"
  | "ADMIN_INTERVENTION"
  | "AUTO_SUBMITTED"
  | "EXAM_FINALIZED";

export type IncidentReviewStatus =
  | "PENDING"
  | "REVIEWED"
  | "DISMISSED"
  | "INVESTIGATING";

export type Severity = "LOW" | "MEDIUM" | "HIGH" | "CRITICAL";

export type QuestionProgressStatus =
  | "NOT_VISITED"
  | "VISITED"
  | "IN_PROGRESS"
  | "SUBMITTED"
  | "MARKED_FOR_REVIEW";

export interface SessionUser {
  id: string;
  email: string;
  fullName: string;
  role: UserRole;
  organizationId: string;
  organizationName: string;
  registrationNumber?: string | null;
  department?: string | null;
  semester?: string | null;
  division?: string | null;
  batch?: string | null;
  isActive: boolean;
  mustChangePassword: boolean;
  mfaVerified: boolean;
}

export interface Organization {
  id: string;
  name: string;
  slug: string;
  timezone: string;
  allowMinorExams: boolean;
  privacyPolicyUrl?: string | null;
  defaultRetentionDays: number;
  createdAt: string;
}

export interface PlatformSettings {
  id: string;
  platformLocked: boolean;
  lockReason?: string | null;
  lockedAt?: string | null;
  lockedBy?: string | null;
  defaultTimezone: string;
  defaultDurationMinutes: number;
  defaultScreenSwitchGraceSeconds: number;
  defaultRetentionDays: number;
  updatedAt: string;
}

export interface TestCase {
  id: string;
  questionVersionId: string;
  input: string;
  expectedOutput: string;
  isHidden: boolean;
  weight: number;
  orderIndex: number;
}

export interface Question {
  id: string;
  organizationId: string;
  currentVersionId: string;
  questionType: QuestionType;
  title: string;
  slug: string;
  description: string;
  difficulty: Difficulty;
  topicTags: string[];
  inputFormat: string;
  outputFormat: string;
  constraints: string;
  examples: Array<{ input: string; output: string; explanation?: string }>;
  mcqOptions?: string[];
  correctOptionIndex?: number | null;
  maxMarks: number;
  timeLimitMs: number;
  memoryLimitKb: number;
  comparisonMode: QuestionComparisonMode;
  numericTolerance?: number | null;
  supportedLanguages: SupportedLanguage[];
  starterTemplates: Record<SupportedLanguage, string>;
  referenceSolution?: string;
  testCases: TestCase[];
  versionNumber: number;
  createdAt: string;
  updatedAt: string;
}

export interface Exam {
  id: string;
  organizationId: string;
  title: string;
  description: string;
  instructions: string;
  status: ExamStatus;
  timingMode: TimingMode;
  gradingPolicy: GradingPolicy;
  resultVisibility: ResultVisibility;
  startsAt: string;
  endsAt: string;
  durationMinutes: number;
  lateEntryMinutes: number;
  maxMarks: number;
  allowedLanguages: SupportedLanguage[];
  randomizeQuestions: boolean;
  proctoringRequired: boolean;
  cameraRequired: boolean;
  fullscreenRequired: boolean;
  disableExternalPaste: boolean;
  screenSwitchGraceSeconds: number;
  cameraGraceSeconds: number;
  networkGraceSeconds: number;
  maxViolations: number;
  maxCumulativeViolationSeconds: number;
  maxSubmissionAttemptsPerQuestion: number;
  retentionDays: number;
  entryLocked: boolean;
  leaderboardEnabled: boolean;
  questionIds: string[];
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface ExamAccommodation {
  id: string;
  examId: string;
  studentId: string;
  extraMinutes: number;
  bypassFullscreen: boolean;
  bypassCamera: boolean;
  notes: string;
  grantedBy: string;
  createdAt: string;
}

export interface ExamAttempt {
  id: string;
  organizationId: string;
  examId: string;
  studentId: string;
  status: AttemptStatus;
  startedAt: string | null;
  deadlineAt: string | null;
  lastHeartbeatAt: string | null;
  currentQuestionId: string | null;
  activeSessionId: string | null;
  violationCount: number;
  cumulativeViolationSeconds: number;
  warningDeadlineAt: string | null;
  warningIncidentId: string | null;
  cameraStatus: "ACTIVE" | "INTERRUPTED" | "DISABLED" | "NOT_REQUIRED";
  networkStatus: "ONLINE" | "OFFLINE" | "RECONNECTING";
  mediaRoomId: string | null;
  recordingStatus: "NOT_STARTED" | "RECORDING" | "STOPPED" | "FAILED";
  submissionReason: string | null;
  finalizedAt: string | null;
  markedForReviewIds: string[];
  createdAt: string;
  updatedAt: string;
}

export interface CodeDraft {
  id: string;
  attemptId: string;
  questionId: string;
  language: SupportedLanguage;
  sourceCode: string;
  selectedOptionIndex?: number | null;
  version: number;
  updatedAt: string;
}

export interface CodeSubmission {
  id: string;
  attemptId: string;
  examId: string;
  studentId: string;
  questionId: string;
  language: SupportedLanguage;
  sourceCode: string;
  verdict: ExecutionVerdict;
  score: number;
  maxMarks: number;
  publicPassed: number;
  publicTotal: number;
  hiddenPassed: number;
  hiddenTotal: number;
  executionTimeMs: number | null;
  memoryKb: number | null;
  compilerOutput: string | null;
  isFinalSnapshot: boolean;
  createdAt: string;
}

export interface ViolationEvent {
  id: string;
  organizationId: string;
  studentId: string;
  examId: string;
  attemptId: string;
  eventType: ViolationEventType;
  severity: Severity;
  occurredAt: string;
  clientTimestamp?: string | null;
  durationSeconds?: number | null;
  dedupeKey?: string | null;
  metadata: Record<string, unknown>;
  reviewStatus: IncidentReviewStatus;
  reviewerNotes?: string | null;
  reviewedBy?: string | null;
  reviewedAt?: string | null;
}

export interface RecordingSegment {
  id: string;
  recordingJobId: string;
  attemptId: string;
  examId: string;
  organizationId: string;
  segmentSequence: number;
  intervalStartSeconds: number;
  intervalEndSeconds: number;
  storageKey: string;
  status: "AVAILABLE" | "MISSING" | "PROCESSING" | "DELETED";
  durationSeconds: number;
  fileSizeBytes: number | null;
  startedAt: string;
  endedAt: string;
  retentionExpiresAt: string;
  preservedForReview: boolean;
}

export interface AuditLog {
  id: string;
  organizationId: string | null;
  actorId: string;
  actorEmail: string;
  actorRole: UserRole;
  action: string;
  resourceType: string;
  resourceId: string | null;
  details: Record<string, unknown>;
  ipAddress?: string | null;
  createdAt: string;
}
