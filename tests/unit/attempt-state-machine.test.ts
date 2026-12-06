import { describe, expect, it } from "vitest";
import {
  canStartNewAttempt,
  checkAttemptDeadlineOrWarningExpired,
  computeAuthoritativeDeadline,
  isAttemptFinalized,
} from "@/lib/services/attempt-state-machine";
import type { Exam, ExamAttempt } from "@/types/domain";

const baseExam: Exam = {
  id: "exam-1",
  organizationId: "org-1",
  title: "Test Exam",
  description: "",
  instructions: "",
  status: "OPEN",
  timingMode: "INDIVIDUAL_DURATION",
  gradingPolicy: "HIGHEST_SCORE",
  resultVisibility: "HIDDEN",
  startsAt: "2026-11-30T10:00:00.000Z",
  endsAt: "2026-11-30T12:00:00.000Z",
  durationMinutes: 60,
  lateEntryMinutes: 15,
  maxMarks: 100,
  allowedLanguages: ["python3"],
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
  questionIds: ["q-1"],
  createdBy: "admin-1",
  createdAt: "2026-11-30T09:00:00.000Z",
  updatedAt: "2026-11-30T09:00:00.000Z",
};

describe("Attempt State Machine & Deadline Enforcement", () => {
  it("computes individual duration bounded by exam end time", () => {
    const deadline = computeAuthoritativeDeadline({
      exam: baseExam,
      startedAt: new Date("2026-11-30T11:30:00.000Z"),
    });
    expect(deadline.toISOString()).toBe("2026-11-30T12:00:00.000Z");
  });

  it("applies individual accommodation extra minutes", () => {
    const deadline = computeAuthoritativeDeadline({
      exam: baseExam,
      startedAt: new Date("2026-11-30T10:00:00.000Z"),
      accommodation: { extraMinutes: 20 },
    });
    expect(deadline.toISOString()).toBe("2026-11-30T11:20:00.000Z");
  });

  it("blocks entry before exam opens and after late entry window", () => {
    const before = canStartNewAttempt({
      exam: baseExam,
      platformLocked: false,
      now: new Date("2026-11-30T09:55:00.000Z"),
    });
    expect(before.allowed).toBe(false);

    const late = canStartNewAttempt({
      exam: baseExam,
      platformLocked: false,
      now: new Date("2026-11-30T10:20:00.000Z"),
    });
    expect(late.allowed).toBe(false);
  });

  it("allows resuming an existing active attempt even if exam entry is locked", () => {
    const existing: ExamAttempt = {
      id: "att-1",
      organizationId: "org-1",
      examId: "exam-1",
      studentId: "stu-1",
      status: "ACTIVE",
      startedAt: "2026-11-30T10:05:00.000Z",
      deadlineAt: "2026-11-30T11:05:00.000Z",
      lastHeartbeatAt: "2026-11-30T10:10:00.000Z",
      currentQuestionId: "q-1",
      activeSessionId: "sess-1",
      violationCount: 0,
      cumulativeViolationSeconds: 0,
      warningDeadlineAt: null,
      warningIncidentId: null,
      cameraStatus: "ACTIVE",
      networkStatus: "ONLINE",
      mediaRoomId: "room-1",
      recordingStatus: "RECORDING",
      submissionReason: null,
      finalizedAt: null,
      markedForReviewIds: [],
      createdAt: "2026-11-30T10:05:00.000Z",
      updatedAt: "2026-11-30T10:10:00.000Z",
    };

    const res = canStartNewAttempt({
      exam: { ...baseExam, entryLocked: true },
      platformLocked: false,
      now: new Date("2026-11-30T10:25:00.000Z"),
      existingAttempt: existing,
    });
    expect(res.allowed).toBe(true);
  });

  it("detects expired 10-second security warning even if browser timer throttled", () => {
    const attempt: ExamAttempt = {
      id: "att-1",
      organizationId: "org-1",
      examId: "exam-1",
      studentId: "stu-1",
      status: "SECURITY_WARNING",
      startedAt: "2026-11-30T10:05:00.000Z",
      deadlineAt: "2026-11-30T11:05:00.000Z",
      lastHeartbeatAt: "2026-11-30T10:10:00.000Z",
      currentQuestionId: "q-1",
      activeSessionId: "sess-1",
      violationCount: 1,
      cumulativeViolationSeconds: 0,
      warningDeadlineAt: "2026-11-30T10:10:10.000Z",
      warningIncidentId: "inc-1",
      cameraStatus: "ACTIVE",
      networkStatus: "ONLINE",
      mediaRoomId: "room-1",
      recordingStatus: "RECORDING",
      submissionReason: null,
      finalizedAt: null,
      markedForReviewIds: [],
      createdAt: "2026-11-30T10:05:00.000Z",
      updatedAt: "2026-11-30T10:10:00.000Z",
    };

    const withinGrace = checkAttemptDeadlineOrWarningExpired(
      attempt,
      new Date("2026-11-30T10:10:08.000Z")
    );
    expect(withinGrace.expired).toBe(false);

    const afterGrace = checkAttemptDeadlineOrWarningExpired(
      attempt,
      new Date("2026-11-30T10:10:12.000Z")
    );
    expect(afterGrace.expired).toBe(true);
    expect(afterGrace.reason).toBe("SECURITY_WARNING_EXPIRED");
    expect(afterGrace.targetStatus).toBe("AUTO_SUBMITTED");
  });

  it("identifies finalized statuses", () => {
    expect(isAttemptFinalized("SUBMITTED")).toBe(true);
    expect(isAttemptFinalized("AUTO_SUBMITTED")).toBe(true);
    expect(isAttemptFinalized("TERMINATED")).toBe(true);
    expect(isAttemptFinalized("ACTIVE")).toBe(false);
  });
});
