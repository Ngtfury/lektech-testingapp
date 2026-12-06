import { requireRole } from "@/lib/auth/session";
import { getQuestionsForOrg } from "@/lib/db/repo";
import { QuestionsClient } from "@/components/admin/questions-client";

export const dynamic = "force-dynamic";

export default async function AdminQuestionsPage() {
  const user = await requireRole(["SUPER_ADMIN", "EXAMINER"]);
  const questions = await getQuestionsForOrg(user.organizationId);

  return <QuestionsClient questions={questions} />;
}
