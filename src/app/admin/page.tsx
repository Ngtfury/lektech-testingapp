import Link from "next/link";
import {
  Users,
  BookOpen,
  Activity,
  CheckCircle2,
  AlertTriangle,
  CameraOff,
  Radio,
  Plus,
} from "lucide-react";
import { requireRole } from "@/lib/auth/session";
import {
  getAttemptsForOrg,
  getAuditLogsForOrg,
  getExamsForOrg,
  getUsersForOrg,
} from "@/lib/db/repo";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { OverviewCharts } from "@/components/admin/overview-charts";
import { formatDateTime } from "@/lib/utils";

export const dynamic = "force-dynamic";

export default async function AdminOverviewPage() {
  const user = await requireRole(["SUPER_ADMIN", "EXAMINER"]);
  const [orgStudents, orgExams, orgAttempts, auditLogs] = await Promise.all([
    getUsersForOrg(user.organizationId, "STUDENT"),
    getExamsForOrg(user.organizationId),
    getAttemptsForOrg(user.organizationId),
    getAuditLogsForOrg(user.organizationId),
  ]);

  const activeExams = orgExams.filter(
    (e) => e.status === "OPEN" || e.status === "IN_PROGRESS"
  );
  const activeAttempts = orgAttempts.filter(
    (a) => a.status === "ACTIVE" || a.status === "SECURITY_WARNING"
  );
  const completedAttempts = orgAttempts.filter(
    (a) => a.status === "SUBMITTED" || a.status === "AUTO_SUBMITTED" || a.status === "TERMINATED"
  );
  const flaggedAttempts = orgAttempts.filter((a) => a.violationCount > 0);
  const cameraInterruptions = orgAttempts.filter(
    (a) => a.cameraStatus === "INTERRUPTED"
  );

  const cards = [
    { label: "Registered Students", value: orgStudents.length, icon: Users },
    { label: "Active Examinations", value: activeExams.length, icon: BookOpen },
    { label: "Active Attempts", value: activeAttempts.length, icon: Activity },
    { label: "Completed Attempts", value: completedAttempts.length, icon: CheckCircle2 },
    { label: "Flagged Violations", value: flaggedAttempts.length, icon: AlertTriangle },
    { label: "Camera Interruptions", value: cameraInterruptions.length, icon: CameraOff },
  ];

  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Administration Overview</h1>
          <p className="text-sm text-muted-foreground">
            Real-time operational health, examination participation, and integrity telemetry.
          </p>
        </div>
        <div className="flex items-center gap-2">
          {activeExams[0] && (
            <Button asChild variant="outline" size="sm">
              <Link href={`/admin/exams/${activeExams[0].id}/monitor`}>
                <Radio className="h-4 w-4 text-emerald-400" />
                Live Control Room
              </Link>
            </Button>
          )}
          <Button asChild size="sm">
            <Link href="/admin/exams/new">
              <Plus className="h-4 w-4" />
              New Examination
            </Link>
          </Button>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
        {cards.map((c) => {
          const Icon = c.icon;
          return (
            <Card key={c.label}>
              <CardContent className="pt-5">
                <div className="flex items-center justify-between text-muted-foreground">
                  <span className="text-xs font-medium">{c.label}</span>
                  <Icon className="h-4 w-4" />
                </div>
                <p className="text-2xl font-bold font-mono mt-2">{c.value}</p>
              </CardContent>
            </Card>
          );
        })}
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle className="text-base">Participation & Submission Rate</CardTitle>
            <CardDescription>
              Active student sessions and solution submissions over the examination window.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <OverviewCharts />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Recent Audit Activity</CardTitle>
            <CardDescription>Latest privileged actions</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {auditLogs.slice(0, 6).map((log) => (
              <div
                key={log.id}
                className="flex items-start justify-between gap-2 border-b border-border pb-2.5 last:border-0 text-xs"
              >
                <div>
                  <p className="font-mono font-medium">{log.action}</p>
                  <p className="text-muted-foreground">{log.actorEmail}</p>
                </div>
                <span className="text-[11px] text-muted-foreground shrink-0">
                  {formatDateTime(log.createdAt)}
                </span>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <div>
            <CardTitle className="text-base">Scheduled & Active Examinations</CardTitle>
            <CardDescription>Manage scheduling, live monitoring, and results.</CardDescription>
          </div>
          <Button asChild variant="outline" size="sm">
            <Link href="/admin/exams">View All</Link>
          </Button>
        </CardHeader>
        <CardContent className="space-y-3">
          {orgExams.map((exam) => (
            <div
              key={exam.id}
              className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-md border border-border p-3.5"
            >
              <div>
                <div className="flex items-center gap-2">
                  <Link href={`/admin/exams/${exam.id}`} className="font-medium hover:underline">
                    {exam.title}
                  </Link>
                  <Badge variant={exam.status === "OPEN" ? "success" : "secondary"}>
                    {exam.status}
                  </Badge>
                </div>
                <p className="text-xs text-muted-foreground mt-1">
                  {formatDateTime(exam.startsAt)} — {formatDateTime(exam.endsAt)} •{" "}
                  {exam.durationMinutes} min • {exam.questionIds.length} questions
                </p>
              </div>
              <div className="flex items-center gap-2">
                <Button asChild variant="outline" size="sm">
                  <Link href={`/admin/exams/${exam.id}/monitor`}>Monitor</Link>
                </Button>
                <Button asChild variant="outline" size="sm">
                  <Link href={`/admin/exams/${exam.id}/results`}>Results</Link>
                </Button>
              </div>
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  );
}
