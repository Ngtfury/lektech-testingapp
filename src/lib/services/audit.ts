import { randomUUID } from "crypto";
import { isDemoMode, hasSupabaseConfig } from "@/lib/env";
import { getDemoState, saveDemoState } from "@/lib/demo/store";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import type { AuditLog, SessionUser } from "@/types/domain";

export async function recordAuditLog(params: {
  actor: Pick<SessionUser, "id" | "email" | "role" | "organizationId">;
  action: string;
  resourceType: string;
  resourceId?: string | null;
  details?: Record<string, unknown>;
  ipAddress?: string | null;
}): Promise<void> {
  const entry: AuditLog = {
    id: randomUUID(),
    organizationId: params.actor.organizationId,
    actorId: params.actor.id,
    actorEmail: params.actor.email,
    actorRole: params.actor.role,
    action: params.action,
    resourceType: params.resourceType,
    resourceId: params.resourceId ?? null,
    details: params.details ?? {},
    ipAddress: params.ipAddress ?? null,
    createdAt: new Date().toISOString(),
  };

  if (isDemoMode()) {
    const state = getDemoState();
    state.auditLogs.unshift(entry);
    saveDemoState(state);
    return;
  }

  if (hasSupabaseConfig()) {
    const admin = createSupabaseAdminClient();
    await admin.from("audit_logs").insert({
      id: entry.id,
      organization_id: entry.organizationId,
      actor_id: entry.actorId,
      actor_email: entry.actorEmail,
      actor_role: entry.actorRole,
      action: entry.action,
      resource_type: entry.resourceType,
      resource_id: entry.resourceId,
      details: entry.details,
      ip_address: entry.ipAddress,
    });
  }
}
