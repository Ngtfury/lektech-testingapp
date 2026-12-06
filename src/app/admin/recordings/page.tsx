import { requireRole } from "@/lib/auth/session";
import {
  getAttemptsForOrg,
  getExamsForOrg,
  getRecordingsForAttempt,
  getUsersForOrg,
  getViolationsForAttempt,
} from "@/lib/db/repo";
import { isDemoMode } from "@/lib/env";
import { RecordingsPlayerClient } from "@/components/admin/recordings-player-client";

export const dynamic = "force-dynamic";

export default async function AdminRecordingsPage({
  searchParams,
}: {
  searchParams: Promise<{ attemptId?: string }>;
}) {
  const user = await requireRole(["SUPER_ADMIN", "EXAMINER", "PROCTOR"]);
  const { attemptId } = await searchParams;

  const [attempts, students, exams] = await Promise.all([
    getAttemptsForOrg(user.organizationId),
    getUsersForOrg(user.organizationId, "STUDENT"),
    getExamsForOrg(user.organizationId),
  ]);

  const targetAttemptId = attemptId ?? attempts[0]?.id ?? "";
  const attempt = attempts.find((a) => a.id === targetAttemptId);
  const student = attempt ? students.find((u) => u.id === attempt.studentId) : null;
  const exam = attempt ? exams.find((e) => e.id === attempt.examId) : null;

  const [segments, violations] = targetAttemptId
    ? await Promise.all([
        getRecordingsForAttempt(targetAttemptId),
        getViolationsForAttempt(targetAttemptId),
      ])
    : [[], []];

  return (
    <RecordingsPlayerClient
      studentName={student?.fullName ?? "No Attempt Selected"}
      registrationNumber={student?.registrationNumber ?? "N/A"}
      examTitle={exam?.title ?? "LekTech Internships Assessment"}
      segments={segments}
      violations={violations}
      demoMode={isDemoMode()}
    />
  );
}
