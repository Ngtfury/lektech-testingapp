import { requireRole } from "@/lib/auth/session";
import {
  getQuestionsForOrg,
  getSubmissionsForOrg,
  getUsersForOrg,
} from "@/lib/db/repo";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/feedback-table";
import { formatDateTime } from "@/lib/utils";

export const dynamic = "force-dynamic";

export default async function AdminSubmissionsPage() {
  const user = await requireRole(["SUPER_ADMIN", "EXAMINER"]);
  const [subs, students, questions] = await Promise.all([
    getSubmissionsForOrg(user.organizationId),
    getUsersForOrg(user.organizationId, "STUDENT"),
    getQuestionsForOrg(user.organizationId),
  ]);

  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Code Submissions</h1>
        <p className="text-sm text-muted-foreground">
          All evaluated student code submissions across examinations.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Recent Submissions ({subs.length})</CardTitle>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Student</TableHead>
                <TableHead>Question</TableHead>
                <TableHead>Language</TableHead>
                <TableHead>Verdict</TableHead>
                <TableHead>Score</TableHead>
                <TableHead>Time</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {subs.map((s) => {
                const student = students.find((u) => u.id === s.studentId);
                const question = questions.find((q) => q.id === s.questionId);
                return (
                  <TableRow key={s.id}>
                    <TableCell className="text-xs font-medium">
                      {student?.fullName ?? "Student"} ({student?.registrationNumber ?? "N/A"})
                    </TableCell>
                    <TableCell className="text-xs">{question?.title ?? s.questionId}</TableCell>
                    <TableCell className="font-mono text-xs uppercase">{s.language}</TableCell>
                    <TableCell>
                      <Badge variant={s.verdict === "ACCEPTED" ? "success" : "destructive"}>
                        {s.verdict}
                      </Badge>
                    </TableCell>
                    <TableCell className="font-mono text-xs">
                      {s.score}/{s.maxMarks}
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground">
                      {formatDateTime(s.createdAt)}
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}
