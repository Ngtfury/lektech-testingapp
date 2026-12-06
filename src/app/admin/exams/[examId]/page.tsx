import Link from "next/link";
import { notFound } from "next/navigation";
import { Radio, Award } from "lucide-react";
import { requireRole } from "@/lib/auth/session";
import { getAttemptsForExam, getExamById } from "@/lib/db/repo";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ExamControlActions } from "@/components/admin/exam-control-actions";
import { formatDateTime } from "@/lib/utils";

export const dynamic = "force-dynamic";

export default async function AdminExamDetailPage({
  params,
}: {
  params: Promise<{ examId: string }>;
}) {
  const user = await requireRole(["SUPER_ADMIN", "EXAMINER"]);
  const { examId } = await params;

  const [exam, attempts] = await Promise.all([
    getExamById(examId, user.organizationId),
    getAttemptsForExam(examId),
  ]);
  if (!exam) notFound();

  return (
    <div className="space-y-6 max-w-5xl mx-auto">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <Badge variant={exam.status === "OPEN" ? "success" : "secondary"}>
              {exam.status}
            </Badge>
            {exam.entryLocked && <Badge variant="warning">ENTRY LOCKED</Badge>}
          </div>
          <h1 className="text-2xl font-semibold tracking-tight mt-1">{exam.title}</h1>
          <p className="text-xs text-muted-foreground mt-1">
            {formatDateTime(exam.startsAt)} — {formatDateTime(exam.endsAt)} •{" "}
            {exam.durationMinutes} min • {exam.timingMode}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button asChild variant="outline" size="sm">
            <Link href={`/admin/exams/${exam.id}/monitor`}>
              <Radio className="h-4 w-4 text-emerald-400" />
              Live Control Room
            </Link>
          </Button>
          <Button asChild size="sm">
            <Link href={`/admin/exams/${exam.id}/results`}>
              <Award className="h-4 w-4" />
              Results & Grading
            </Link>
          </Button>
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Platform & Entry Controls</CardTitle>
          <CardDescription>
            Locking new entries preserves active student attempts. Ending all attempts is audited.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <ExamControlActions
            examId={exam.id}
            entryLocked={exam.entryLocked}
            status={exam.status}
          />
        </CardContent>
      </Card>

      <div className="grid gap-4 sm:grid-cols-2">
        <Card>
          <CardContent className="pt-5">
            <p className="text-xs text-muted-foreground">Started Attempts</p>
            <p className="text-2xl font-bold font-mono mt-1">{attempts.length}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-5">
            <p className="text-xs text-muted-foreground">Questions / Max Marks</p>
            <p className="text-2xl font-bold font-mono mt-1">
              {exam.questionIds.length} / {exam.maxMarks}
            </p>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
