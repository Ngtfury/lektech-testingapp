import { NextResponse } from "next/server";
import { randomUUID } from "crypto";
import { z } from "zod";
import { requireApiRole } from "@/lib/auth/session";
import { isDemoMode } from "@/lib/env";
import { getDemoState, saveDemoState } from "@/lib/demo/store";
import { recordAuditLog } from "@/lib/services/audit";

const importSchema = z.object({
  csv: z.string().min(5).max(500_000),
});

export async function POST(request: Request) {
  const auth = await requireApiRole(["SUPER_ADMIN", "EXAMINER"]);
  if ("error" in auth) return auth.error;

  const parsed = importSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid CSV payload" }, { status: 400 });
  }

  const lines = parsed.data.csv
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  if (lines.length < 2) {
    return NextResponse.json(
      { error: "CSV must include header row and at least one student row." },
      { status: 400 }
    );
  }

  let created = 0;
  let skipped = 0;

  if (isDemoMode()) {
    const state = getDemoState();
    for (let i = 1; i < lines.length; i++) {
      const cols = lines[i].split(",").map((c) => c.trim());
      const [fullName, email, registrationNumber, department = "Computer Science", semester = "Semester 4", division = "A", batch = "2024-2028"] = cols;
      if (!fullName || !email || !registrationNumber) {
        skipped++;
        continue;
      }
      const dup = state.users.some(
        (u) =>
          u.email.toLowerCase() === email.toLowerCase() ||
          u.registrationNumber?.toLowerCase() === registrationNumber.toLowerCase()
      );
      if (dup) {
        skipped++;
        continue;
      }
      state.users.push({
        id: randomUUID(),
        email,
        fullName,
        role: "STUDENT",
        organizationId: auth.user.organizationId,
        organizationName: auth.user.organizationName,
        registrationNumber,
        department,
        semester,
        division,
        batch,
        isActive: true,
        mustChangePassword: true,
        mfaVerified: true,
        passwordHash: `demo-sha256:Init@${registrationNumber}`,
      });
      created++;
    }
    saveDemoState(state);

    await recordAuditLog({
      actor: auth.user,
      action: "STUDENTS_BULK_IMPORTED",
      resourceType: "user",
      details: { created, skipped },
    });

    return NextResponse.json({ created, skipped });
  }

  return NextResponse.json({ error: "Not implemented" }, { status: 501 });
}
