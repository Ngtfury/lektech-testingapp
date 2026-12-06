import { notFound } from "next/navigation";
import { requireRole } from "@/lib/auth/session";
import {
  getAttemptsForExam,
  getExamById,
  getResultsForOrg,
  getUsersForOrg,
} from "@/lib/db/repo";
import {
  ExamResultsClient,
  type EnrichedResult,
} from "@/components/admin/exam-results-client";

export const dynamic = "force-dynamic";

export default async function AdminExamResultsPage({
  params,
}: {
  params: Promise<{ examId: string }>;
}) {
  const user = await requireRole(["SUPER_ADMIN", "EXAMINER"]);
  const { examId } = await params;

  const [exam, allResults, students, attempts] = await Promise.all([
    getExamById(examId, user.organizationId),
    getResultsForOrg(user.organizationId),
    getUsersForOrg(user.organizationId, "STUDENT"),
    getAttemptsForExam(examId),
  ]);
  if (!exam) notFound();

  const rows: EnrichedResult[] = allResults
    .filter((r) => r.examId === exam.id)
    .map((result) => {
      const student = students.find((u) => u.id === result.studentId);
      const attempt = attempts.find((a) => a.id === result.attemptId);
      return {
        result,
        studentName: student?.fullName ?? "Unknown",
        registrationNumber: student?.registrationNumber ?? "N/A",
        attemptStatus: attempt?.status ?? "COMPLETED",
        violationCount: attempt?.violationCount ?? 0,
      };
    });

  return (
    <ExamResultsClient
      examId={exam.id}
      examTitle={exam.title}
      visibility={exam.resultVisibility}
      rows={rows}
      questionIds={exam.questionIds}
    />
  );
}
