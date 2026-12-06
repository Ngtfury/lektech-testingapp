import { requireRole } from "@/lib/auth/session";
import { isDemoMode } from "@/lib/env";
import { getExamsForOrg, getPlatformSettings } from "@/lib/db/repo";
import { AdminShell } from "@/components/admin/admin-shell";

export const dynamic = "force-dynamic";

export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await requireRole(["SUPER_ADMIN", "EXAMINER"]);
  const [exams, platformSettings] = await Promise.all([
    getExamsForOrg(user.organizationId),
    getPlatformSettings(),
  ]);
  const activeExam = exams.find(
    (e) => e.status === "OPEN" || e.status === "IN_PROGRESS"
  );

  return (
    <AdminShell
      user={user}
      demoMode={isDemoMode()}
      platformLocked={platformSettings.platformLocked}
      activeExamId={activeExam?.id}
    >
      {children}
    </AdminShell>
  );
}
