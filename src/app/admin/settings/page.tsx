import { requireRole } from "@/lib/auth/session";
import { getOrganization, getPlatformSettings } from "@/lib/db/repo";
import { SettingsClient } from "@/components/admin/settings-client";

export const dynamic = "force-dynamic";

export default async function AdminSettingsPage() {
  const user = await requireRole(["SUPER_ADMIN", "EXAMINER"]);
  const [settings, org] = await Promise.all([
    getPlatformSettings(),
    getOrganization(user.organizationId),
  ]);

  return (
    <SettingsClient
      settings={settings}
      organization={org}
      isSuperAdmin={user.role === "SUPER_ADMIN"}
    />
  );
}
