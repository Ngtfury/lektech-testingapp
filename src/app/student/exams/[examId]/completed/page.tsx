import Link from "next/link";
import { notFound } from "next/navigation";
import { CheckCircle2, ArrowLeft, Award } from "lucide-react";
import { requireRole } from "@/lib/auth/session";
import {
  getAttemptForStudentExam,
  getExamById,
  getResultsForOrg,
} from "@/lib/db/repo";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { formatDateTime } from "@/lib/utils";

export const dynamic = "force-dynamic";

export default async function StudentExamCompletedPage({
  params,
}: {
  params: Promise<{ examId: string }>;
}) {
  const user = await requireRole(["STUDENT"]);
  const { examId } = await params;

  const [exam, attempt, allResults] = await Promise.all([
    getExamById(examId, user.organizationId),
    getAttemptForStudentExam(examId, user.id),
    getResultsForOrg(user.organizationId),
  ]);
  if (!exam) notFound();

  const result = allResults.find(
    (r) => r.examId === exam.id && r.studentId === user.id
  );

  return (
    <div className="mx-auto max-w-2xl px-4 sm:px-6 py-12 space-y-6">
      <Card>
        <CardHeader className="text-center space-y-3">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-emerald-500/15 text-emerald-400">
            <CheckCircle2 className="h-6 w-6" />
          </div>
          <CardTitle className="text-xl">Examination Finalized</CardTitle>
          <CardDescription>{exam.title}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4 text-sm">
          <div className="rounded-md border border-border bg-muted/40 p-4 space-y-2">
            <div className="flex justify-between">
              <span className="text-muted-foreground">Attempt Status</span>
              <Badge variant="success">{attempt?.status ?? "COMPLETED"}</Badge>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">Submission Reason</span>
              <span className="font-mono text-xs">
                {attempt?.submissionReason ?? "STUDENT_SUBMITTED"}
              </span>
            </div>
            {attempt?.finalizedAt && (
              <div className="flex justify-between">
                <span className="text-muted-foreground">Finalized At</span>
                <span className="text-xs">{formatDateTime(attempt.finalizedAt)}</span>
              </div>
            )}
          </div>

          {result?.isPublished && exam.resultVisibility !== "HIDDEN" ? (
            <div className="rounded-md border border-primary/30 bg-primary/5 p-4 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <Award className="h-5 w-5 text-primary" />
                <div>
                  <p className="font-medium">Results Published</p>
                  <p className="text-xs text-muted-foreground">
                    Score: {result.totalScore} / {result.maxMarks} ({result.percentage}%)
                  </p>
                </div>
              </div>
              <Button asChild size="sm" variant="outline">
                <Link href="/student/results">View Breakdown</Link>
              </Button>
            </div>
          ) : (
            <p className="text-xs text-center text-muted-foreground">
              Results will appear in your Results tab once published by your administrator.
            </p>
          )}

          <div className="pt-2 flex justify-center">
            <Button asChild variant="outline">
              <Link href="/student">
                <ArrowLeft className="h-4 w-4" />
                Return to Student Dashboard
              </Link>
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
