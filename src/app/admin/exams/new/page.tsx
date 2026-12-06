import { requireRole } from "@/lib/auth/session";
import { getQuestionsForOrg } from "@/lib/db/repo";
import { NewExamForm } from "@/components/admin/new-exam-form";

export const dynamic = "force-dynamic";

export default async function AdminNewExamPage() {
  const user = await requireRole(["SUPER_ADMIN", "EXAMINER"]);
  const questions = await getQuestionsForOrg(user.organizationId);

  return (
    <div className="space-y-6 max-w-4xl mx-auto">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Create Examination</h1>
        <p className="text-sm text-muted-foreground">
          Configure schedule, proctoring policies, allowed languages, and questions.
        </p>
      </div>
      <NewExamForm questions={questions} />
    </div>
  );
}
