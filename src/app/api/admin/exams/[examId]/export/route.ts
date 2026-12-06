import { requireApiRole } from "@/lib/auth/session";
import { isDemoMode } from "@/lib/env";
import { getDemoState } from "@/lib/demo/store";
import { recordAuditLog } from "@/lib/services/audit";

export async function GET(
  _request: Request,
  context: { params: Promise<{ examId: string }> }
) {
  const auth = await requireApiRole(["SUPER_ADMIN", "EXAMINER"]);
  if ("error" in auth) return auth.error;

  const { examId } = await context.params;

  if (isDemoMode()) {
    const state = getDemoState();
    const exam = state.exams.find(
      (e) => e.id === examId && e.organizationId === auth.user.organizationId
    );
    if (!exam) {
      return new Response("Exam not found", { status: 404 });
    }

    const rows = state.results
      .filter((r) => r.examId === exam.id)
      .map((r) => {
        const student = state.users.find((u) => u.id === r.studentId);
        const attempt = state.attempts.find((a) => a.id === r.attemptId);
        return [
          student?.registrationNumber ?? "",
          `"${(student?.fullName ?? "").replace(/"/g, '""')}"`,
          student?.email ?? "",
          r.totalScore,
          r.maxMarks,
          `${r.percentage}%`,
          r.grade,
          attempt?.status ?? "",
          attempt?.violationCount ?? 0,
        ].join(",");
      });

    const csv = [
      "Registration Number,Student Name,Email,Score,Max Marks,Percentage,Grade,Attempt Status,Violations",
      ...rows,
    ].join("\n");

    await recordAuditLog({
      actor: auth.user,
      action: "RESULTS_EXPORTED_CSV",
      resourceType: "exam",
      resourceId: exam.id,
    });

    return new Response(csv, {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="codesentinel-results-${exam.id.slice(0, 8)}.csv"`,
      },
    });
  }

  return new Response("Not implemented", { status: 501 });
}
