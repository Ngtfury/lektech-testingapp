import Link from "next/link";
import { Calendar, Clock, Code2, ShieldCheck, ArrowRight, CheckCircle2 } from "lucide-react";
import { requireRole } from "@/lib/auth/session";
import {
  getAttemptsForOrg,
  getEnrolledExamsForStudent,
  getPlatformSettings,
  getResultsForOrg,
} from "@/lib/db/repo";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { formatDateTime } from "@/lib/utils";

export const dynamic = "force-dynamic";

export default async function StudentDashboardPage() {
  const user = await requireRole(["STUDENT"]);
  const [enrolledExams, allAttempts, allResults, platformSettings] = await Promise.all([
    getEnrolledExamsForStudent(user.organizationId, user.id),
    getAttemptsForOrg(user.organizationId),
    getResultsForOrg(user.organizationId),
    getPlatformSettings(),
  ]);

  const attemptsByExam = new Map(
    allAttempts
      .filter((a) => a.studentId === user.id)
      .map((a) => [a.examId, a])
  );

  const publishedResults = allResults.filter(
    (r) => r.studentId === user.id && r.isPublished
  );

  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6 py-8 space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-border pb-6">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">
            Welcome, {user.fullName}
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            {user.organizationName} • {user.department ?? "Department"} •{" "}
            {user.semester ?? "Semester"}
          </p>
        </div>
        <div className="flex items-center gap-3">
          <div className="rounded-md border border-border bg-card px-3.5 py-2 text-xs">
            <span className="text-muted-foreground block">Registration No.</span>
            <span className="font-mono font-semibold text-sm">
              {user.registrationNumber ?? "N/A"}
            </span>
          </div>
          <div className="rounded-md border border-border bg-card px-3.5 py-2 text-xs">
            <span className="text-muted-foreground block">Published Results</span>
            <span className="font-mono font-semibold text-sm">
              {publishedResults.length}
            </span>
          </div>
        </div>
      </div>

      {platformSettings.platformLocked && (
        <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 p-4 text-sm text-amber-300">
          <strong>Platform Entry Locked:</strong>{" "}
          {platformSettings.lockReason ??
            "New examination entries are temporarily paused by the administrator."}
        </div>
      )}

      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold">Assigned Examinations</h2>
          <Link href="/student/exams" className="text-xs text-primary hover:underline">
            View all examinations
          </Link>
        </div>

        {enrolledExams.length === 0 ? (
          <Card>
            <CardContent className="py-12 text-center text-sm text-muted-foreground">
              No examinations are currently assigned to your account.
            </CardContent>
          </Card>
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {enrolledExams.map((exam) => {
              const attempt = attemptsByExam.get(exam.id);
              const isCompleted =
                exam.status === "COMPLETED" ||
                attempt?.status === "SUBMITTED" ||
                attempt?.status === "AUTO_SUBMITTED" ||
                attempt?.status === "TERMINATED";

              return (
                <Card key={exam.id} className="flex flex-col justify-between">
                  <CardHeader>
                    <div className="flex items-start justify-between gap-2">
                      <CardTitle className="text-base leading-snug">
                        {exam.title}
                      </CardTitle>
                      <Badge
                        variant={
                          isCompleted
                            ? "secondary"
                            : exam.status === "OPEN" || exam.status === "IN_PROGRESS"
                            ? "success"
                            : "outline"
                        }
                      >
                        {attempt ? attempt.status.replace(/_/g, " ") : exam.status}
                      </Badge>
                    </div>
                    <CardDescription className="line-clamp-2">
                      {exam.description}
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <div className="grid grid-cols-2 gap-3 text-xs text-muted-foreground">
                      <div className="flex items-center gap-1.5">
                        <Calendar className="h-3.5 w-3.5" />
                        <span>Starts: {formatDateTime(exam.startsAt)}</span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <Clock className="h-3.5 w-3.5" />
                        <span>Duration: {exam.durationMinutes} mins</span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <Code2 className="h-3.5 w-3.5" />
                        <span>
                          {exam.questionIds.length} Questions • {exam.maxMarks} Marks
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <ShieldCheck className="h-3.5 w-3.5" />
                        <span>
                          {exam.proctoringRequired ? "Camera & Fullscreen" : "Standard"}
                        </span>
                      </div>
                    </div>

                    <div className="flex flex-wrap gap-1.5">
                      {exam.allowedLanguages.map((lang) => (
                        <Badge key={lang} variant="outline" className="font-mono text-[10px] uppercase">
                          {lang}
                        </Badge>
                      ))}
                    </div>

                    <div className="pt-2 flex items-center justify-end gap-2">
                      {isCompleted ? (
                        <Button asChild variant="outline" size="sm">
                          <Link href={`/student/exams/${exam.id}/completed`}>
                            <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                            View Summary
                          </Link>
                        </Button>
                      ) : (
                        <Button asChild size="sm">
                          <Link href={`/student/exams/${exam.id}`}>
                            {attempt ? "Resume Examination" : "Open Lobby"}
                            <ArrowRight className="h-4 w-4" />
                          </Link>
                        </Button>
                      )}
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
