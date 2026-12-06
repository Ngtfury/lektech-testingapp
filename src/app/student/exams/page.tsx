import Link from "next/link";
import { requireRole } from "@/lib/auth/session";
import { getEnrolledExamsForStudent } from "@/lib/db/repo";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { formatDateTime } from "@/lib/utils";

export const dynamic = "force-dynamic";

export default async function StudentExamsListPage() {
  const user = await requireRole(["STUDENT"]);
  const exams = await getEnrolledExamsForStudent(user.organizationId, user.id);

  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6 py-8 space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Examinations</h1>
        <p className="text-sm text-muted-foreground">
          All scheduled, open, and completed coding examinations assigned to you.
        </p>
      </div>

      <div className="grid gap-4">
        {exams.map((exam) => (
          <Card key={exam.id}>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-base">{exam.title}</CardTitle>
              <Badge variant={exam.status === "OPEN" ? "success" : "secondary"}>
                {exam.status}
              </Badge>
            </CardHeader>
            <CardContent className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 text-sm">
              <div className="text-muted-foreground space-y-1 text-xs">
                <p>
                  Window: {formatDateTime(exam.startsAt)} — {formatDateTime(exam.endsAt)}
                </p>
                <p>
                  Duration: {exam.durationMinutes} min • Max Marks: {exam.maxMarks} • Questions: {exam.questionIds.length}
                </p>
              </div>
              <Button asChild size="sm">
                <Link href={`/student/exams/${exam.id}`}>View Details</Link>
              </Button>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}
