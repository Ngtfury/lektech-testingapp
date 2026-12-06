import { NextResponse } from "next/server";
import { z } from "zod";
import { requireApiRole } from "@/lib/auth/session";
import { hasS3Config, hasSupabaseConfig, isDemoMode } from "@/lib/env";
import { getDemoState, saveDemoState } from "@/lib/demo/store";
import { getStorageProvider } from "@/lib/providers/storage";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { recordAuditLog } from "@/lib/services/audit";

const purgeSchema = z.object({
  confirmText: z.literal("DELETE ALL"),
});

export async function POST(request: Request) {
  const auth = await requireApiRole(["SUPER_ADMIN"]);
  if ("error" in auth) return auth.error;

  const parsed = purgeSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Confirmation text must be exact: "DELETE ALL"' },
      { status: 400 }
    );
  }

  const orgId = auth.user.organizationId;

  if (isDemoMode()) {
    const state = getDemoState();
    for (const seg of state.recordings) {
      if (hasS3Config()) {
        await getStorageProvider().deleteObject(seg.storageKey).catch(() => {});
      }
    }
    state.exams = [];
    state.questions = [];
    state.attempts = [];
    state.drafts = [];
    state.submissions = [];
    state.violations = [];
    state.recordings = [];
    state.announcements = [];
    state.results = [];
    state.groups = [];
    state.enrollments = {};
    state.privacyAcknowledgements = [];
    state.users = state.users.filter((u) => u.role === "SUPER_ADMIN");
    saveDemoState(state);

    await recordAuditLog({
      actor: auth.user,
      action: "PLATFORM_DATA_PURGED",
      resourceType: "organization",
      resourceId: orgId,
    });

    return NextResponse.json({ ok: true });
  }

  // Production Supabase + Cloudflare R2 purge (preserves Super Admin account)
  const admin = createSupabaseAdminClient();

  const { data: segs } = await admin
    .from("recording_segments")
    .select("storage_key")
    .eq("organization_id", orgId);

  for (const s of segs ?? []) {
    if (hasS3Config()) {
      await getStorageProvider().deleteObject(s.storage_key).catch(() => {});
    } else if (hasSupabaseConfig()) {
      await admin.storage.from("recordings").remove([s.storage_key]).catch(() => {});
    }
  }

  // Delete dependent tables in safe FK order
  await admin.from("recording_segments").delete().eq("organization_id", orgId);
  await admin.from("recording_jobs").delete().eq("organization_id", orgId);
  await admin.from("exam_results").delete().eq("organization_id", orgId);
  await admin.from("violation_events").delete().eq("organization_id", orgId);
  await admin.from("code_submissions").delete().eq("organization_id", orgId);
  await admin.from("execution_jobs").delete().eq("organization_id", orgId);
  await admin.from("announcements").delete().eq("organization_id", orgId);
  await admin.from("exam_attempts").delete().eq("organization_id", orgId);
  await admin.from("exams").delete().eq("organization_id", orgId);
  await admin.from("questions").delete().eq("organization_id", orgId);
  await admin.from("student_groups").delete().eq("organization_id", orgId);

  // Delete all non-Super-Admin users (Students)
  const { data: nonAdmins } = await admin
    .from("organization_memberships")
    .select("user_id, role")
    .eq("organization_id", orgId)
    .neq("role", "SUPER_ADMIN");

  for (const m of nonAdmins ?? []) {
    await admin.auth.admin.deleteUser(m.user_id).catch(() => {});
  }

  await recordAuditLog({
    actor: auth.user,
    action: "PLATFORM_DATA_PURGED",
    resourceType: "organization",
    resourceId: orgId,
  });

  return NextResponse.json({ ok: true });
}
