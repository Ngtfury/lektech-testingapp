import { NextResponse } from "next/server";
import { requireApiRole } from "@/lib/auth/session";
import { hasS3Config, hasSupabaseConfig, isDemoMode } from "@/lib/env";
import { getDemoState, saveDemoState } from "@/lib/demo/store";
import { getStorageProvider } from "@/lib/providers/storage";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { recordAuditLog } from "@/lib/services/audit";

async function resolveSignedUrl(
  storageKey: string,
  filename: string,
  download: boolean
): Promise<string> {
  if (hasS3Config()) {
    const storage = getStorageProvider();
    return download
      ? storage.getSignedDownloadUrl(storageKey, filename)
      : storage.getSignedPlaybackUrl(storageKey);
  }
  if (hasSupabaseConfig()) {
    const admin = createSupabaseAdminClient();
    const { data: signed } = await admin.storage
      .from("recordings")
      .createSignedUrl(storageKey, 300, { download });
    if (signed?.signedUrl) return signed.signedUrl;
  }
  const storage = getStorageProvider();
  return download
    ? storage.getSignedDownloadUrl(storageKey, filename)
    : storage.getSignedPlaybackUrl(storageKey);
}

export async function GET(
  request: Request,
  context: { params: Promise<{ recordingId: string }> }
) {
  const auth = await requireApiRole(["SUPER_ADMIN", "EXAMINER", "PROCTOR"]);
  if ("error" in auth) return auth.error;

  const { recordingId } = await context.params;
  const { searchParams } = new URL(request.url);
  const download = searchParams.get("download") === "true";

  if (isDemoMode()) {
    const state = getDemoState();
    const seg = state.recordings.find(
      (r) => r.id === recordingId && r.organizationId === auth.user.organizationId
    );
    if (!seg) {
      return NextResponse.json({ error: "Recording segment not found" }, { status: 404 });
    }
    if (seg.status !== "AVAILABLE") {
      return NextResponse.json(
        { error: `Recording interval is ${seg.status} and cannot be played.` },
        { status: 404 }
      );
    }

    const url = await resolveSignedUrl(
      seg.storageKey,
      `attempt-${seg.attemptId.slice(0, 8)}-seg-${seg.segmentSequence}.webm`,
      download
    );

    await recordAuditLog({
      actor: auth.user,
      action: download ? "RECORDING_DOWNLOADED" : "RECORDING_VIEWED",
      resourceType: "recording_segment",
      resourceId: seg.id,
      details: { attemptId: seg.attemptId, sequence: seg.segmentSequence },
    });

    return NextResponse.json({ url, segment: seg });
  }

  // Production Supabase
  const admin = createSupabaseAdminClient();
  const { data: seg } = await admin
    .from("recording_segments")
    .select("*")
    .eq("id", recordingId)
    .eq("organization_id", auth.user.organizationId)
    .maybeSingle();

  if (!seg) {
    return NextResponse.json({ error: "Recording segment not found" }, { status: 404 });
  }
  if (seg.status !== "AVAILABLE") {
    return NextResponse.json(
      { error: `Recording interval is ${seg.status} and cannot be played.` },
      { status: 404 }
    );
  }

  const url = await resolveSignedUrl(
    seg.storage_key,
    `attempt-${String(seg.attempt_id).slice(0, 8)}-seg-${seg.segment_sequence}.webm`,
    download
  );

  await admin.from("recording_access_logs").insert({
    organization_id: auth.user.organizationId,
    recording_segment_id: seg.id,
    attempt_id: seg.attempt_id,
    accessed_by: auth.user.id,
    action: download ? "DOWNLOAD" : "VIEW_PLAYBACK",
  });

  await recordAuditLog({
    actor: auth.user,
    action: download ? "RECORDING_DOWNLOADED" : "RECORDING_VIEWED",
    resourceType: "recording_segment",
    resourceId: seg.id,
    details: { attemptId: seg.attempt_id, sequence: seg.segment_sequence },
  });

  return NextResponse.json({
    url,
    segment: {
      id: seg.id,
      attemptId: seg.attempt_id,
      segmentSequence: seg.segment_sequence,
      storageKey: seg.storage_key,
      status: seg.status,
    },
  });
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ recordingId: string }> }
) {
  const auth = await requireApiRole(["SUPER_ADMIN", "EXAMINER"]);
  if ("error" in auth) return auth.error;

  const { recordingId } = await context.params;
  const body = (await request.json().catch(() => ({}))) as { preserved?: boolean };
  const preserved = Boolean(body.preserved);

  if (isDemoMode()) {
    const state = getDemoState();
    const seg = state.recordings.find(
      (r) => r.id === recordingId && r.organizationId === auth.user.organizationId
    );
    if (!seg) {
      return NextResponse.json({ error: "Recording segment not found" }, { status: 404 });
    }
    seg.preservedForReview = preserved;
    saveDemoState(state);

    await recordAuditLog({
      actor: auth.user,
      action: preserved ? "RECORDING_PRESERVED" : "RECORDING_UNPRESERVED",
      resourceType: "recording_segment",
      resourceId: seg.id,
    });

    return NextResponse.json({ segment: seg });
  }

  const admin = createSupabaseAdminClient();
  const { data: seg, error } = await admin
    .from("recording_segments")
    .update({ preserved_for_review: preserved })
    .eq("id", recordingId)
    .eq("organization_id", auth.user.organizationId)
    .select("*")
    .maybeSingle();

  if (error || !seg) {
    return NextResponse.json({ error: "Recording segment not found" }, { status: 404 });
  }

  await recordAuditLog({
    actor: auth.user,
    action: preserved ? "RECORDING_PRESERVED" : "RECORDING_UNPRESERVED",
    resourceType: "recording_segment",
    resourceId: seg.id,
  });

  return NextResponse.json({ segment: { ...seg, preservedForReview: seg.preserved_for_review } });
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ recordingId: string }> }
) {
  const auth = await requireApiRole(["SUPER_ADMIN", "EXAMINER"]);
  if ("error" in auth) return auth.error;

  const { recordingId } = await context.params;

  if (isDemoMode()) {
    const state = getDemoState();
    const seg = state.recordings.find(
      (r) => r.id === recordingId && r.organizationId === auth.user.organizationId
    );
    if (!seg) {
      return NextResponse.json({ error: "Recording segment not found" }, { status: 404 });
    }
    if (hasS3Config()) {
      await getStorageProvider().deleteObject(seg.storageKey).catch(() => {});
    }
    state.recordings = state.recordings.filter((r) => r.id !== recordingId);
    saveDemoState(state);

    await recordAuditLog({
      actor: auth.user,
      action: "RECORDING_DELETED",
      resourceType: "recording_segment",
      resourceId: seg.id,
      details: { attemptId: seg.attemptId, sequence: seg.segmentSequence },
    });

    return NextResponse.json({ ok: true });
  }

  const admin = createSupabaseAdminClient();
  const { data: seg } = await admin
    .from("recording_segments")
    .select("id, attempt_id, segment_sequence, storage_key")
    .eq("id", recordingId)
    .eq("organization_id", auth.user.organizationId)
    .maybeSingle();

  if (!seg) {
    return NextResponse.json({ error: "Recording segment not found" }, { status: 404 });
  }

  if (hasS3Config()) {
    await getStorageProvider().deleteObject(seg.storage_key).catch(() => {});
  } else if (hasSupabaseConfig()) {
    await admin.storage.from("recordings").remove([seg.storage_key]).catch(() => {});
  }

  await admin.from("recording_segments").delete().eq("id", seg.id);

  await recordAuditLog({
    actor: auth.user,
    action: "RECORDING_DELETED",
    resourceType: "recording_segment",
    resourceId: seg.id,
    details: { attemptId: seg.attempt_id, sequence: seg.segment_sequence },
  });

  return NextResponse.json({ ok: true });
}
