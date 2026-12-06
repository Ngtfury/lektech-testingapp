import { notFound, redirect } from "next/navigation";
import { ShieldCheck, Clock, Calendar, FileText, AlertTriangle } from "lucide-react";
import { requireRole } from "@/lib/auth/session";
import {
  getAttemptForStudentExam,
  getEnrolledExamsForStudent,
  getExamById,
  getPlatformSettings,
} from "@/lib/db/repo";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { formatDateTime } from "@/lib/utils";
import { ExamLobbyCountdown } from "@/components/student/exam-lobby-countdown";
import { isAttemptFinalized } from "@/lib/services/attempt-state-machine";

export const dynamic = "force-dynamic";

export default async function StudentExamLobbyPage({
  params,
}: {
  params: Promise<{ examId: string }>;
}) {
  const user = await requireRole(["STUDENT"]);
  const { examId } = await params;

  const [exam, enrolledExams, attempt, platformSettings] = await Promise.all([
    getExamById(examId, user.organizationId),
    getEnrolledExamsForStudent(user.organizationId, user.id),
    getAttemptForStudentExam(examId, user.id),
    getPlatformSettings(),
  ]);

  if (!exam) notFound();
  if (!enrolledExams.some((e) => e.id === exam.id)) {
    redirect("/student");
  }

  if (attempt && isAttemptFinalized(attempt.status)) {
    redirect(`/student/exams/${exam.id}/completed`);
  }

  return (
    <div className="mx-auto max-w-4xl px-4 sm:px-6 py-8 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <Badge variant={exam.status === "OPEN" ? "success" : "outline"}>
              {exam.status}
            </Badge>
            <Badge variant="outline" className="font-mono text-[11px]">
              {exam.timingMode === "FIXED_WINDOW" ? "Fixed Window" : "Individual Duration"}
            </Badge>
          </div>
          <h1 className="text-2xl font-semibold tracking-tight pt-1">
            {exam.title}
          </h1>
          <p className="text-sm text-muted-foreground">{exam.description}</p>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <Card>
          <CardContent className="pt-5 flex items-center gap-3">
            <Calendar className="h-5 w-5 text-primary" />
            <div>
              <p className="text-xs text-muted-foreground">Schedule Window</p>
              <p className="text-xs font-medium">{formatDateTime(exam.startsAt)}</p>
              <p className="text-xs text-muted-foreground">to {formatDateTime(exam.endsAt)}</p>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-5 flex items-center gap-3">
            <Clock className="h-5 w-5 text-primary" />
            <div>
              <p className="text-xs text-muted-foreground">Duration & Marks</p>
              <p className="text-sm font-semibold">{exam.durationMinutes} minutes</p>
              <p className="text-xs text-muted-foreground">
                {exam.questionIds.length} Questions • {exam.maxMarks} Marks
              </p>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-5 flex items-center gap-3">
            <ShieldCheck className="h-5 w-5 text-primary" />
            <div>
              <p className="text-xs text-muted-foreground">Proctoring Policy</p>
              <p className="text-sm font-semibold">
                {exam.proctoringRequired ? "Camera + Fullscreen" : "Unproctored"}
              </p>
              <p className="text-xs text-muted-foreground">
                {exam.screenSwitchGraceSeconds}s switch grace • {exam.retentionDays}d retention
              </p>
            </div>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <div className="flex items-center gap-2">
            <FileText className="h-4 w-4 text-primary" />
            <CardTitle className="text-base">Examination Instructions</CardTitle>
          </div>
          <CardDescription>
            Read all rules carefully before starting your system check.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="whitespace-pre-line rounded-md border border-border bg-muted/40 p-4 text-sm leading-relaxed">
            {exam.instructions || "Standard examination rules apply."}
          </div>

          <div className="space-y-1.5">
            <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider">
              Allowed Programming Languages
            </p>
            <div className="flex flex-wrap gap-2">
              {exam.allowedLanguages.map((lang) => (
                <Badge key={lang} variant="secondary" className="font-mono uppercase">
                  {lang}
                </Badge>
              ))}
            </div>
          </div>

          <div className="flex items-start gap-2.5 rounded-md border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-300">
            <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>
              Desktop or laptop browser required (minimum 1024px width). Mobile devices cannot start proctored coding examinations.
            </span>
          </div>

          <div className="pt-2 flex justify-end">
            <ExamLobbyCountdown
              examId={exam.id}
              startsAtIso={exam.startsAt}
              endsAtIso={exam.endsAt}
              isLocked={platformSettings.platformLocked || exam.entryLocked}
              hasActiveAttempt={Boolean(attempt)}
            />
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
