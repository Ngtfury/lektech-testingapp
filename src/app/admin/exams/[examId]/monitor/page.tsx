import { notFound } from "next/navigation";
import { requireRole } from "@/lib/auth/session";
import {
  getAttemptsForExam,
  getDraftsForAttempt,
  getExamById,
  getSubmissionsForOrg,
  getUsersForOrg,
  getViolationsForAttempt,
} from "@/lib/db/repo";
import { isDemoMode } from "@/lib/env";
import {
  LiveMonitorClient,
  type MonitorStudentItem,
} from "@/components/admin/live-monitor-client";

export const dynamic = "force-dynamic";

export default async function AdminExamMonitorPage({
  params,
}: {
  params: Promise<{ examId: string }>;
}) {
  const user = await requireRole(["SUPER_ADMIN", "EXAMINER", "PROCTOR"]);
  const { examId } = await params;

  const [exam, attempts, students, allSubs] = await Promise.all([
    getExamById(examId, user.organizationId),
    getAttemptsForExam(examId),
    getUsersForOrg(user.organizationId, "STUDENT"),
    getSubmissionsForOrg(user.organizationId),
  ]);
  if (!exam) notFound();

  const items: MonitorStudentItem[] = await Promise.all(
    attempts.map(async (attempt) => {
      const student = students.find((u) => u.id === attempt.studentId);
      const [latestDrafts, violations] = await Promise.all([
        getDraftsForAttempt(attempt.id),
        getViolationsForAttempt(attempt.id),
      ]);
      return {
        attempt,
        studentName: student?.fullName ?? "Unknown Student",
        registrationNumber: student?.registrationNumber ?? "N/A",
        email: student?.email ?? "",
        latestDrafts,
        submissions: allSubs.filter((s) => s.attemptId === attempt.id),
        violations,
      };
    })
  );

  return (
    <LiveMonitorClient
      examId={exam.id}
      examTitle={exam.title}
      items={items}
      demoMode={isDemoMode()}
    />
  );
}
