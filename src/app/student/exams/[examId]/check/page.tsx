import { notFound, redirect } from "next/navigation";
import { requireRole } from "@/lib/auth/session";
import {
  getAttemptForStudentExam,
  getEnrolledExamsForStudent,
  getExamById,
} from "@/lib/db/repo";
import { isDemoMode } from "@/lib/env";
import { SystemCheckClient } from "@/components/student/system-check-client";
import { isAttemptFinalized } from "@/lib/services/attempt-state-machine";

export const dynamic = "force-dynamic";

export default async function SystemCheckPage({
  params,
}: {
  params: Promise<{ examId: string }>;
}) {
  const user = await requireRole(["STUDENT"]);
  const { examId } = await params;

  const [exam, enrolledExams, attempt] = await Promise.all([
    getExamById(examId, user.organizationId),
    getEnrolledExamsForStudent(user.organizationId, user.id),
    getAttemptForStudentExam(examId, user.id),
  ]);

  if (!exam) notFound();
  if (!enrolledExams.some((e) => e.id === exam.id)) redirect("/student");

  if (attempt && isAttemptFinalized(attempt.status)) {
    redirect(`/student/exams/${exam.id}/completed`);
  }

  return (
    <SystemCheckClient
      examId={exam.id}
      examTitle={exam.title}
      cameraRequired={exam.cameraRequired}
      fullscreenRequired={exam.fullscreenRequired}
      retentionDays={exam.retentionDays}
      demoMode={isDemoMode()}
    />
  );
}
