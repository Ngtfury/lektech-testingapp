import Link from "next/link";
import { Plus } from "lucide-react";
import { requireRole } from "@/lib/auth/session";
import { getAttemptsForOrg, getExamsForOrg } from "@/lib/db/repo";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { formatDateTime } from "@/lib/utils";

export const dynamic = "force-dynamic";

export default async function AdminExamsPage() {
  const user = await requireRole(["SUPER_ADMIN", "EXAMINER"]);
  const [exams, allAttempts] = await Promise.all([
    getExamsForOrg(user.organizationId),
    getAttemptsForOrg(user.organizationId),
  ]);

  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Examinations</h1>
          <p className="text-sm text-muted-foreground">
            Create, schedule, lock, and monitor coding examinations.
          </p>
        </div>
        <Button asChild size="sm">
          <Link href="/admin/exams/new">
            <Plus className="h-4 w-4" />
            Create Examination
          </Link>
        </Button>
      </div>

      <div className="grid gap-4">
        {exams.map((exam) => {
          const attemptCount = allAttempts.filter((a) => a.examId === exam.id).length;
          return (
            <Card key={exam.id}>
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <div className="flex items-center gap-2.5">
                  <CardTitle className="text-base">{exam.title}</CardTitle>
                  <Badge variant={exam.status === "OPEN" ? "success" : "secondary"}>
                    {exam.status}
                  </Badge>
                  {exam.entryLocked && <Badge variant="warning">ENTRY LOCKED</Badge>}
                </div>
                <div className="flex items-center gap-2">
                  <Button asChild variant="outline" size="sm">
                    <Link href={`/admin/exams/${exam.id}`}>Manage</Link>
                  </Button>
                  <Button asChild variant="outline" size="sm">
                    <Link href={`/admin/exams/${exam.id}/monitor`}>Control Room</Link>
                  </Button>
                  <Button asChild variant="outline" size="sm">
                    <Link href={`/admin/exams/${exam.id}/results`}>Results</Link>
                  </Button>
                </div>
              </CardHeader>
              <CardContent className="text-xs text-muted-foreground flex flex-wrap gap-4">
                <span>Window: {formatDateTime(exam.startsAt)} — {formatDateTime(exam.endsAt)}</span>
                <span>Duration: {exam.durationMinutes} min</span>
                <span>Attempts: {attemptCount}</span>
                <span>Max Marks: {exam.maxMarks}</span>
              </CardContent>
            </Card>
          );
        })}
      </div>
    </div>
  );
}
