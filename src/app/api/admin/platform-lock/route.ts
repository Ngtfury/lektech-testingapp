import { NextResponse } from "next/server";
import { z } from "zod";
import { requireApiRole } from "@/lib/auth/session";
import { isDemoMode } from "@/lib/env";
import { getDemoState, saveDemoState } from "@/lib/demo/store";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { recordAuditLog } from "@/lib/services/audit";

const schema = z.object({
  locked: z.boolean(),
  reason: z.string().max(500).optional(),
});

export async function POST(request: Request) {
  const auth = await requireApiRole(["SUPER_ADMIN"]);
  if ("error" in auth) return auth.error;

  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }

  const now = new Date().toISOString();

  if (isDemoMode()) {
    const state = getDemoState();
    state.platformSettings.platformLocked = parsed.data.locked;
    state.platformSettings.lockReason = parsed.data.locked
      ? parsed.data.reason || "Locked by Super Administrator"
      : null;
    state.platformSettings.lockedAt = parsed.data.locked ? now : null;
    state.platformSettings.lockedBy = parsed.data.locked ? auth.user.id : null;
    state.platformSettings.updatedAt = now;
    saveDemoState(state);

    await recordAuditLog({
      actor: auth.user,
      action: parsed.data.locked ? "PLATFORM_LOCKED" : "PLATFORM_UNLOCKED",
      resourceType: "platform_settings",
      resourceId: state.platformSettings.id,
      details: { reason: parsed.data.reason },
    });

    return NextResponse.json({ platformSettings: state.platformSettings });
  }

  const admin = createSupabaseAdminClient();
  const { data: existing } = await admin
    .from("platform_settings")
    .select("id")
    .limit(1)
    .maybeSingle();

  if (existing) {
    await admin
      .from("platform_settings")
      .update({
        platform_locked: parsed.data.locked,
        lock_reason: parsed.data.locked ? parsed.data.reason ?? "Locked by Super Admin" : null,
        locked_at: parsed.data.locked ? now : null,
        locked_by: parsed.data.locked ? auth.user.id : null,
        updated_at: now,
      })
      .eq("id", existing.id);
  }

  await recordAuditLog({
    actor: auth.user,
    action: parsed.data.locked ? "PLATFORM_LOCKED" : "PLATFORM_UNLOCKED",
    resourceType: "platform_settings",
    resourceId: existing?.id ?? null,
    details: { reason: parsed.data.reason },
  });

  return NextResponse.json({ ok: true });
}
