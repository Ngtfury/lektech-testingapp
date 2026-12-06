import { NextResponse } from "next/server";
import { getEnv, isDemoMode } from "@/lib/env";
import { getDemoState, saveDemoState } from "@/lib/demo/store";
import {
  checkAttemptDeadlineOrWarningExpired,
  isAttemptFinalized,
} from "@/lib/services/attempt-state-machine";

export async function POST(request: Request) {
  const env = getEnv();
  const authHeader = request.headers.get("authorization") ?? "";
  const token = authHeader.replace(/^Bearer\s+/i, "");

  const expectedCron = env.CRON_SECRET;
  const expectedWorker = env.JOB_WORKER_SECRET;
  if (
    (!expectedCron || token !== expectedCron) &&
    (!expectedWorker || token !== expectedWorker)
  ) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let finalizedCount = 0;
  let purgedSegments = 0;

  if (isDemoMode()) {
    const state = getDemoState();
    const now = new Date();
    const nowIso = now.toISOString();

    // 1. Reconcile expired deadlines & expired 10s security warnings
    for (const attempt of state.attempts) {
      if (isAttemptFinalized(attempt.status)) continue;
      const expiry = checkAttemptDeadlineOrWarningExpired(attempt, now);
      if (expiry.expired) {
        attempt.status = expiry.targetStatus ?? "AUTO_SUBMITTED";
        attempt.submissionReason = expiry.reason ?? "BACKGROUND_DEADLINE_RECONCILIATION";
        attempt.finalizedAt = nowIso;
        attempt.recordingStatus = "STOPPED";
        attempt.warningDeadlineAt = null;
        attempt.updatedAt = nowIso;
        finalizedCount++;
      }
    }

    // 2. Retention-based deletion for expired non-preserved segments
    for (const seg of state.recordings) {
      if (
        seg.status === "AVAILABLE" &&
        !seg.preservedForReview &&
        new Date(seg.retentionExpiresAt).getTime() < now.getTime()
      ) {
        seg.status = "DELETED";
        purgedSegments++;
      }
    }

    saveDemoState(state);
  }

  return NextResponse.json({
    ok: true,
    processedAt: new Date().toISOString(),
    finalizedCount,
    purgedSegments,
  });
}
