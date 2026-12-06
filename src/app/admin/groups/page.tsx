import { requireRole } from "@/lib/auth/session";
import { getGroupsForOrg } from "@/lib/db/repo";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

export const dynamic = "force-dynamic";

export default async function AdminGroupsPage() {
  const user = await requireRole(["SUPER_ADMIN", "EXAMINER"]);
  const groups = await getGroupsForOrg(user.organizationId);

  return (
    <div className="space-y-6 max-w-6xl mx-auto">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Student Groups</h1>
        <p className="text-sm text-muted-foreground">
          Manage cohorts by department, semester, division, and batch.
        </p>
      </div>

      {groups.length === 0 ? (
        <Card>
          <CardContent className="py-12 text-center text-sm text-muted-foreground">
            No student groups created yet.
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {groups.map((g) => (
            <Card key={g.id}>
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-base">{g.name}</CardTitle>
                <Badge variant="outline" className="font-mono">
                  {g.studentIds.length} Students
                </Badge>
              </CardHeader>
              <CardContent className="text-xs text-muted-foreground space-y-1">
                <p>Department: {g.department}</p>
                <p>
                  {g.semester} • Division {g.division} • Batch {g.batch}
                </p>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
