import { requireRole } from "@/lib/auth/session";
import { getUsersForOrg } from "@/lib/db/repo";
import { StudentsClient } from "@/components/admin/students-client";

export const dynamic = "force-dynamic";

export default async function AdminStudentsPage() {
  const user = await requireRole(["SUPER_ADMIN", "EXAMINER"]);
  const students = await getUsersForOrg(user.organizationId, "STUDENT");

  return <StudentsClient students={students} />;
}
