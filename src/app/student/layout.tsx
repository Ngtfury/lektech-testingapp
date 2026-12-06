import { requireRole } from "@/lib/auth/session";
import { isDemoMode } from "@/lib/env";
import { StudentHeader } from "@/components/student/student-header";

export const dynamic = "force-dynamic";

export default async function StudentLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await requireRole(["STUDENT"]);
  return (
    <div className="min-h-screen flex flex-col bg-background">
      <StudentHeader user={user} demoMode={isDemoMode()} />
      <main className="flex-1">{children}</main>
    </div>
  );
}
