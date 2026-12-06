/**
 * CodeSentinel External Background Worker
 * Deployable via Docker for high-frequency deadline reconciliation,
 * security-warning expiration, Judge0 polling, recording termination,
 * and retention-based deletion without relying on Vercel serverless timeouts.
 */
const APP_URL = process.env.NEXT_PUBLIC_APP_URL ?? "http://127.0.0.1:3000";
const WORKER_SECRET = process.env.JOB_WORKER_SECRET ?? "";
const INTERVAL_MS = Number(process.env.WORKER_POLL_INTERVAL_MS ?? 5000);

async function tick() {
  try {
    const res = await fetch(`${APP_URL}/api/jobs/process`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${WORKER_SECRET}`,
      },
    });
    if (!res.ok) {
      console.error(`[worker] /api/jobs/process returned ${res.status}`);
      return;
    }
    const data = await res.json();
    if (data.finalizedCount > 0 || data.purgedSegments > 0) {
      console.log(
        `[worker] Processed at ${data.processedAt}: finalized=${data.finalizedCount}, purged=${data.purgedSegments}`
      );
    }
  } catch (err) {
    console.error("[worker] Poll error:", err instanceof Error ? err.message : err);
  }
}

console.log(`[worker] Starting CodeSentinel background worker (interval=${INTERVAL_MS}ms)`);
setInterval(tick, INTERVAL_MS);
tick();
