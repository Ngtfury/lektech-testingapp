import { requireRole } from "@/lib/auth/session";
import { getResultsForOrg } from "@/lib/db/repo";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { OverviewCharts } from "@/components/admin/overview-charts";

export const dynamic = "force-dynamic";

export default async function AdminAnalyticsPage() {
  const user = await requireRole(["SUPER_ADMIN", "EXAMINER"]);
  const orgResults = await getResultsForOrg(user.organizationId);

  const avgPct =
    orgResults.length > 0
      ? Math.round(
          (orgResults.reduce((s, r) => s + r.percentage, 0) / orgResults.length) * 10
        ) / 10
      : 0;
  const passCount = orgResults.filter((r) => r.percentage >= 40).length;
  const passRate =
    orgResults.length > 0 ? Math.round((passCount / orgResults.length) * 100) : 0;

  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Analytics & Reporting</h1>
        <p className="text-sm text-muted-foreground">
          Institutional performance metrics, pass rates, and submission trends.
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <Card>
          <CardContent className="pt-5">
            <p className="text-xs text-muted-foreground">Average Score Percentage</p>
            <p className="text-2xl font-bold font-mono mt-1">{avgPct}%</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-5">
            <p className="text-xs text-muted-foreground">Pass Percentage (&ge;40%)</p>
            <p className="text-2xl font-bold font-mono mt-1">{passRate}%</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-5">
            <p className="text-xs text-muted-foreground">Total Graded Attempts</p>
            <p className="text-2xl font-bold font-mono mt-1">{orgResults.length}</p>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Submission & Participation Timeline</CardTitle>
          <CardDescription>Aggregated examination telemetry</CardDescription>
        </CardHeader>
        <CardContent>
          <OverviewCharts />
        </CardContent>
      </Card>
    </div>
  );
}
