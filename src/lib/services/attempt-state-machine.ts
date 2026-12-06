import type { AttemptStatus, Exam, ExamAccommodation, ExamAttempt } from "@/types/domain";

const FINAL_STATUSES: ReadonlySet<AttemptStatus> = new Set([
  "SUBMITTED",
  "AUTO_SUBMITTED",
  "TERMINATED",
]);

export function isAttemptFinalized(status: AttemptStatus): boolean {
  return FINAL_STATUSES.has(status);
}

export function computeAuthoritativeDeadline(params: {
  exam: Pick<Exam, "timingMode" | "startsAt" | "endsAt" | "durationMinutes">;
  startedAt: Date;
  accommodation?: Pick<ExamAccommodation, "extraMinutes"> | null;
}): Date {
  const extraMs = (params.accommodation?.extraMinutes ?? 0) * 60_000;
  const examEndMs = new Date(params.exam.endsAt).getTime() + extraMs;

  if (params.exam.timingMode === "FIXED_WINDOW") {
    return new Date(examEndMs);
  }

  const individualEndMs =
    params.startedAt.getTime() +
    params.exam.durationMinutes * 60_000 +
    extraMs;

  return new Date(Math.min(individualEndMs, examEndMs));
}

export function canStartNewAttempt(params: {
  exam: Exam;
  platformLocked: boolean;
  now?: Date;
  existingAttempt?: ExamAttempt | null;
}): { allowed: boolean; reason?: string } {
  const now = params.now ?? new Date();

  if (params.platformLocked) {
    return { allowed: false, reason: "Platform is locked for new entries." };
  }

  if (params.existingAttempt) {
    if (isAttemptFinalized(params.existingAttempt.status)) {
      return { allowed: false, reason: "Your attempt has already been finalized." };
    }
    // Resuming an existing active attempt is allowed even if entryLocked is toggled
    return { allowed: true };
  }

  if (params.exam.entryLocked || ["DRAFT", "LOCKED", "COMPLETED", "CANCELLED"].includes(params.exam.status)) {
    return { allowed: false, reason: "Examination is locked for new entries." };
  }

  const startsAt = new Date(params.exam.startsAt).getTime();
  const endsAt = new Date(params.exam.endsAt).getTime();
  const lateCutoff = startsAt + params.exam.lateEntryMinutes * 60_000;

  if (now.getTime() < startsAt) {
    return { allowed: false, reason: "Examination has not opened yet." };
  }

  if (now.getTime() > endsAt) {
    return { allowed: false, reason: "Examination window has ended." };
  }

  if (now.getTime() > lateCutoff) {
    return { allowed: false, reason: "Late entry window has expired." };
  }

  return { allowed: true };
}

export function checkAttemptDeadlineOrWarningExpired(
  attempt: ExamAttempt,
  now: Date = new Date()
): { expired: boolean; reason?: string; targetStatus?: "AUTO_SUBMITTED" | "TERMINATED" } {
  if (isAttemptFinalized(attempt.status)) {
    return { expired: true, reason: attempt.submissionReason ?? "ALREADY_FINALIZED" };
  }

  if (attempt.deadlineAt && now.getTime() > new Date(attempt.deadlineAt).getTime()) {
    return {
      expired: true,
      reason: "DEADLINE_EXPIRED",
      targetStatus: "AUTO_SUBMITTED",
    };
  }

  if (
    attempt.status === "SECURITY_WARNING" &&
    attempt.warningDeadlineAt &&
    now.getTime() > new Date(attempt.warningDeadlineAt).getTime()
  ) {
    return {
      expired: true,
      reason: "SECURITY_WARNING_EXPIRED",
      targetStatus: "AUTO_SUBMITTED",
    };
  }

  return { expired: false };
}
