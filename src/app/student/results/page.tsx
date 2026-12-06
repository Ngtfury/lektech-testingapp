import { requireRole } from "@/lib/auth/session";
import { getExamsForOrg, getQuestionsForOrg, getResultsForOrg } from "@/lib/db/repo";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { formatDateTime } from "@/lib/utils";

export const dynamic = "force-dynamic";

export default async function StudentResultsPage() {
  const user = await requireRole(["STUDENT"]);
  const [allResults, allExams, allQuestions] = await Promise.all([
    getResultsForOrg(user.organizationId),
    getExamsForOrg(user.organizationId),
    getQuestionsForOrg(user.organizationId),
  ]);

  const publishedResults = allResults.filter((r) => {
    if (r.studentId !== user.id || !r.isPublished) return false;
    const exam = allExams.find((e) => e.id === r.examId);
    return exam && exam.resultVisibility !== "HIDDEN";
  });

  return (
    <div className="mx-auto max-w-5xl px-4 sm:px-6 py-8 space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Examination Results</h1>
        <p className="text-sm text-muted-foreground">
          Authorized academic results published by your institution.
        </p>
      </div>

      {publishedResults.length === 0 ? (
        <Card>
          <CardContent className="py-12 text-center text-sm text-muted-foreground">
            No examination results have been published yet.
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-4">
          {publishedResults.map((res) => {
            const exam = allExams.find((e) => e.id === res.examId)!;
            return (
              <Card key={res.id}>
                <CardHeader className="flex flex-row items-center justify-between space-y-0">
                  <div>
                    <CardTitle className="text-base">{exam.title}</CardTitle>
                    {res.publishedAt && (
                      <p className="text-xs text-muted-foreground mt-1">
                        Published {formatDateTime(res.publishedAt)}
                      </p>
                    )}
                  </div>
                  <div className="flex items-center gap-3">
                    <div className="text-right">
                      <p className="text-lg font-bold font-mono">
                        {res.totalScore} / {res.maxMarks}
                      </p>
                      <p className="text-xs text-muted-foreground">{res.percentage}%</p>
                    </div>
                    <Badge variant="success" className="text-sm px-2.5 py-1">
                      {res.grade}
                    </Badge>
                  </div>
                </CardHeader>
                {exam.resultVisibility === "FULL_BREAKDOWN" && Object.keys(res.questionScores).length > 0 && (
                  <CardContent className="border-t border-border pt-4">
                    <p className="text-xs font-medium text-muted-foreground mb-2 uppercase tracking-wider">
                      Question-Wise Breakdown
                    </p>
                    <div className="grid gap-2 sm:grid-cols-2">
                      {Object.entries(res.questionScores).map(([qId, qs]) => {
                        const q = allQuestions.find((item) => item.id === qId);
                        return (
                          <div
                            key={qId}
                            className="flex items-center justify-between rounded-md border border-border px-3 py-2 text-xs"
                          >
                            <span className="font-medium">{q?.title ?? "Question"}</span>
                            <span className="font-mono">
                              {qs.score + qs.manualAdjustment} / {qs.maxMarks}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </CardContent>
                )}
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
