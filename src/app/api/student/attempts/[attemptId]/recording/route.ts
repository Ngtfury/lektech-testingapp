import { NextResponse } from "next/server";
import { randomUUID } from "crypto";
import fs from "fs";
import os from "os";
import path from "path";
import { requireApiRole } from "@/lib/auth/session";
import { hasS3Config, hasSupabaseConfig, isDemoMode } from "@/lib/env";
import { getDemoState, saveDemoState } from "@/lib/demo/store";
import { getStorageProvider } from "@/lib/providers/storage";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import {
  MAX_RECORDING_SECONDS,
  trimSegmentsFromStart,
} from "@/lib/services/recording-retention";

async function uploadBuffer(storageKey: string, buffer: Buffer) {
  if (hasS3Config()) {
    const storage = getStorageProvider();
    await storage.putObject(storageKey, buffer, "video/webm");
    return;
  }
  if (hasSupabaseConfig()) {
    const admin = createSupabaseAdminClient();
    await admin.storage.from("recordings").upload(storageKey, buffer, {
      contentType: "video/webm",
      upsert: true,
    });
    return;
  }
  const outPath = path.join(os.tmpdir(), "lektech-recordings", storageKey);
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, buffer);
}

async function deleteStoredKey(storageKey: string) {
  if (hasS3Config()) {
    await getStorageProvider().deleteObject(storageKey).catch(() => {});
    return;
  }
  if (hasSupabaseConfig()) {
    const admin = createSupabaseAdminClient();
    await admin.storage.from("recordings").remove([storageKey]).catch(() => {});
    return;
  }
  const outPath = path.join(os.tmpdir(), "lektech-recordings", storageKey);
  if (fs.existsSync(outPath)) {
    fs.unlinkSync(outPath);
  }
}

export async function POST(
  request: Request,
  context: { params: Promise<{ attemptId: string }> }
) {
  const auth = await requireApiRole(["STUDENT"]);
  if ("error" in auth) return auth.error;

  const { attemptId } = await context.params;
  const formData = await request.formData().catch(() => null);
  if (!formData) {
    return NextResponse.json({ error: "Invalid multipart form data" }, { status: 400 });
  }

  const file = formData.get("file");
  const sequence = Number(formData.get("sequence") ?? 1);
  const intervalStartSeconds = Number(formData.get("intervalStartSeconds") ?? 0);
  const intervalEndSeconds = Number(formData.get("intervalEndSeconds") ?? 180);

  if (!(file instanceof Blob)) {
    return NextResponse.json({ error: "Missing recording file" }, { status: 400 });
  }

  const buffer = Buffer.from(await file.arrayBuffer());
  const durationSeconds = Math.max(1, intervalEndSeconds - intervalStartSeconds);
  const now = new Date();
  const retentionExpiresAt = new Date(
    now.getTime() + 30 * 24 * 60 * 60 * 1000
  ).toISOString();

  if (isDemoMode()) {
    const state = getDemoState();
    const attempt = state.attempts.find(
      (a) => a.id === attemptId && a.studentId === auth.user.id
    );
    if (!attempt) {
      return NextResponse.json({ error: "Attempt not found" }, { status: 404 });
    }

    const storageKey = `organizations/${attempt.organizationId}/exams/${attempt.examId}/attempts/${attempt.id}/recordings/seg-${String(sequence).padStart(3, "0")}.webm`;
    await uploadBuffer(storageKey, buffer);

    state.recordings.push({
      id: randomUUID(),
      recordingJobId: `rec-${attempt.id.slice(0, 8)}`,
      attemptId: attempt.id,
      examId: attempt.examId,
      organizationId: attempt.organizationId,
      segmentSequence: sequence,
      intervalStartSeconds,
      intervalEndSeconds,
      storageKey,
      status: "AVAILABLE",
      durationSeconds,
      fileSizeBytes: buffer.byteLength,
      startedAt: new Date(now.getTime() - durationSeconds * 1000).toISOString(),
      endedAt: now.toISOString(),
      retentionExpiresAt,
      preservedForReview: false,
    });

    // Enforce 30-min max recording by trimming oldest segments from the first
    const attemptSegs = state.recordings.filter(
      (r) => r.attemptId === attempt.id && r.status === "AVAILABLE"
    );
    const { trimmed } = trimSegmentsFromStart(attemptSegs, MAX_RECORDING_SECONDS);
    if (trimmed.length > 0) {
      const trimmedIds = new Set(trimmed.map((t) => t.id));
      for (const t of trimmed) {
        await deleteStoredKey(t.storageKey);
      }
      state.recordings = state.recordings.filter((r) => !trimmedIds.has(r.id));
    }

    attempt.recordingStatus = "RECORDING";
    saveDemoState(state);

    return NextResponse.json({
      ok: true,
      storageKey,
      bytes: buffer.byteLength,
      trimmedCount: trimmed.length,
    });
  }

  // Production Supabase mode
  const admin = createSupabaseAdminClient();
  const { data: attempt } = await admin
    .from("exam_attempts")
    .select("id, organization_id, exam_id, student_id")
    .eq("id", attemptId)
    .eq("student_id", auth.user.id)
    .single();

  if (!attempt) {
    return NextResponse.json({ error: "Attempt not found" }, { status: 404 });
  }

  const storageKey = `organizations/${attempt.organization_id}/exams/${attempt.exam_id}/attempts/${attempt.id}/recordings/seg-${String(sequence).padStart(3, "0")}.webm`;
  await uploadBuffer(storageKey, buffer);

  // Ensure a recording_job exists
  const jobId = randomUUID();
  const { data: existingJob } = await admin
    .from("recording_jobs")
    .select("id")
    .eq("attempt_id", attempt.id)
    .limit(1)
    .maybeSingle();

  const recordingJobId = existingJob?.id ?? jobId;
  if (!existingJob) {
    await admin.from("recording_jobs").insert({
      id: recordingJobId,
      organization_id: attempt.organization_id,
      exam_id: attempt.exam_id,
      attempt_id: attempt.id,
      media_session_id: `rec-${attempt.id}`,
      storage_prefix: `organizations/${attempt.organization_id}/exams/${attempt.exam_id}/attempts/${attempt.id}/recordings/`,
      status: "RECORDING",
    });
  }

  await admin.from("recording_segments").insert({
    recording_job_id: recordingJobId,
    organization_id: attempt.organization_id,
    exam_id: attempt.exam_id,
    attempt_id: attempt.id,
    segment_sequence: sequence,
    interval_start_seconds: intervalStartSeconds,
    interval_end_seconds: intervalEndSeconds,
    storage_key: storageKey,
    status: "AVAILABLE",
    duration_seconds: durationSeconds,
    file_size_bytes: buffer.byteLength,
    started_at: new Date(now.getTime() - durationSeconds * 1000).toISOString(),
    ended_at: now.toISOString(),
    retention_expires_at: retentionExpiresAt,
    preserved_for_review: false,
  });

  // Trim oldest segments if > 30 mins
  const { data: allSegs } = await admin
    .from("recording_segments")
    .select("id, segment_sequence, duration_seconds, storage_key")
    .eq("attempt_id", attempt.id)
    .eq("status", "AVAILABLE")
    .order("segment_sequence", { ascending: true });

  let totalSec = (allSegs ?? []).reduce((s, r) => s + (r.duration_seconds ?? 0), 0);
  let trimmedCount = 0;
  for (const seg of allSegs ?? []) {
    if (totalSec > MAX_RECORDING_SECONDS && (allSegs?.length ?? 0) - trimmedCount > 1) {
      await deleteStoredKey(seg.storage_key);
      await admin.from("recording_segments").delete().eq("id", seg.id);
      totalSec -= seg.duration_seconds ?? 0;
      trimmedCount++;
    }
  }

  return NextResponse.json({
    ok: true,
    storageKey,
    bytes: buffer.byteLength,
    trimmedCount,
  });
}
