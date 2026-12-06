import { notFound, redirect } from "next/navigation";
import { requireRole } from "@/lib/auth/session";
import {
  getAttemptForStudentExam,
  getDraftsForAttempt,
  getExamById,
  getQuestionsForOrg,
  getSubmissionsForOrg,
} from "@/lib/db/repo";
import { isDemoMode } from "@/lib/env";
import { ExamWorkspace } from "@/components/student/exam-workspace";
import { isAttemptFinalized } from "@/lib/services/attempt-state-machine";
import type { Question } from "@/types/domain";

export const dynamic = "force-dynamic";

export default async function StudentAttemptPage({
  params,
}: {
  params: Promise<{ examId: string }>;
}) {
  const user = await requireRole(["STUDENT"]);
  const { examId } = await params;

  const [exam, attempt] = await Promise.all([
    getExamById(examId, user.organizationId),
    getAttemptForStudentExam(examId, user.id),
  ]);

  if (!exam) notFound();
  if (!attempt) {
    redirect(`/student/exams/${exam.id}/check`);
  }

  if (isAttemptFinalized(attempt.status)) {
    redirect(`/student/exams/${exam.id}/completed`);
  }

  const [allQuestions, drafts, allSubs] = await Promise.all([
    getQuestionsForOrg(user.organizationId),
    getDraftsForAttempt(attempt.id),
    getSubmissionsForOrg(user.organizationId),
  ]);

  // CRITICAL SECURITY: Strip hidden test cases, reference solutions, and MCQ answer keys!
  const safeQuestions: Question[] = exam.questionIds
    .map((id) => allQuestions.find((q) => q.id === id))
    .filter((q): q is Question => Boolean(q))
    .map((q) => ({
      ...q,
      referenceSolution: undefined,
      correctOptionIndex: undefined,
      testCases: q.testCases.filter((tc) => !tc.isHidden),
    }));

  const submissions = allSubs.filter((s) => s.attemptId === attempt.id);

  return (
    <ExamWorkspace
      user={user}
      exam={exam}
      attempt={attempt}
      questions={safeQuestions}
      initialDrafts={drafts}
      initialSubmissions={submissions}
      demoMode={isDemoMode()}
    />
  );
}
