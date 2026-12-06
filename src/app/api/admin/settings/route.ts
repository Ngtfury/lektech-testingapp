import { NextResponse } from "next/server";
import { z } from "zod";
import { requireApiRole } from "@/lib/auth/session";
import { isDemoMode } from "@/lib/env";
import { getDemoState, saveDemoState } from "@/lib/demo/store";
import { recordAuditLog } from "@/lib/services/audit";

const settingsSchema = z.object({
  defaultTimezone: z.string().min(2).max(100),
  defaultDurationMinutes: z.number().int().min(5).max(480),
  defaultScreenSwitchGraceSeconds: z.number().int().min(0).max(120),
  defaultRetentionDays: z.number().int().min(1).max(365),
  allowMinorExams: z.boolean().optional(),
  privacyPolicyUrl: z.string().max(500).nullable().optional(),
});

export async function POST(request: Request) {
  const auth = await requireApiRole(["SUPER_ADMIN"]);
  if ("error" in auth) return auth.error;

  const parsed = settingsSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid settings payload" }, { status: 400 });
  }

  if (isDemoMode()) {
    const state = getDemoState();
    state.platformSettings.defaultTimezone = parsed.data.defaultTimezone;
    state.platformSettings.defaultDurationMinutes = parsed.data.defaultDurationMinutes;
    state.platformSettings.defaultScreenSwitchGraceSeconds =
      parsed.data.defaultScreenSwitchGraceSeconds;
    state.platformSettings.defaultRetentionDays = parsed.data.defaultRetentionDays;
    state.platformSettings.updatedAt = new Date().toISOString();

    const org = state.organizations.find((o) => o.id === auth.user.organizationId);
    if (org) {
      org.timezone = parsed.data.defaultTimezone;
      org.defaultRetentionDays = parsed.data.defaultRetentionDays;
      if (parsed.data.allowMinorExams !== undefined) {
        org.allowMinorExams = parsed.data.allowMinorExams;
      }
      if (parsed.data.privacyPolicyUrl !== undefined) {
        org.privacyPolicyUrl = parsed.data.privacyPolicyUrl;
      }
    }

    saveDemoState(state);
    await recordAuditLog({
      actor: auth.user,
      action: "PLATFORM_SETTINGS_UPDATED",
      resourceType: "platform_settings",
      details: parsed.data,
    });

    return NextResponse.json({ platformSettings: state.platformSettings });
  }

  return NextResponse.json({ error: "Not implemented" }, { status: 501 });
}
