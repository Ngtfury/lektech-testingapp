import { NextResponse } from "next/server";
import { randomUUID } from "crypto";
import { z } from "zod";
import { requireApiRole } from "@/lib/auth/session";
import { hasSupabaseConfig, isDemoMode } from "@/lib/env";
import { getDemoState, saveDemoState } from "@/lib/demo/store";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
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
      const [
        fullName,
        email,
        registrationNumber,
        department = "Computer Science",
        semester = "Semester 4",
        division = "A",
        batch = "2024-2028",
      ] = cols;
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
      const studentId = randomUUID();
      state.users.push({
        id: studentId,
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
      for (const exam of state.exams) {
        if (
          exam.organizationId === auth.user.organizationId &&
          ["OPEN", "SCHEDULED", "IN_PROGRESS"].includes(exam.status)
        ) {
          const list = state.enrollments[exam.id] ?? [];
          list.push(studentId);
          state.enrollments[exam.id] = list;
        }
      }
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

  if (!hasSupabaseConfig()) {
    return NextResponse.json({ error: "Supabase not configured" }, { status: 503 });
  }

  const admin = createSupabaseAdminClient();
  const { data: activeExams } = await admin
    .from("exams")
    .select("id")
    .eq("organization_id", auth.user.organizationId)
    .in("status", ["OPEN", "SCHEDULED", "IN_PROGRESS"]);

  for (let i = 1; i < lines.length; i++) {
    const cols = lines[i].split(",").map((c) => c.trim());
    const [
      fullName,
      email,
      registrationNumber,
      department = "Computer Science",
      semester = "Semester 4",
      division = "A",
      batch = "2024-2028",
    ] = cols;
    if (!fullName || !email || !registrationNumber) {
      skipped++;
      continue;
    }

    const { data: createdAuth, error: authErr } = await admin.auth.admin.createUser({
      email,
      password: `Init@${registrationNumber}`,
      email_confirm: true,
    });
    if (authErr || !createdAuth.user) {
      skipped++;
      continue;
    }

    const userId = createdAuth.user.id;
    await admin.from("profiles").upsert({
      id: userId,
      email,
      full_name: fullName,
      registration_number: registrationNumber,
      department,
      semester,
      division,
      batch,
      is_active: true,
      must_change_password: true,
    });

    await admin.from("organization_memberships").upsert({
      organization_id: auth.user.organizationId,
      user_id: userId,
      role: "STUDENT",
      is_active: true,
    });

    if (activeExams && activeExams.length > 0) {
      await admin.from("exam_enrollments").upsert(
        activeExams.map((e) => ({
          exam_id: e.id,
          student_id: userId,
          enrolled_by: auth.user.id,
        })),
        { onConflict: "exam_id,student_id" }
      );
    }

    created++;
  }

  await recordAuditLog({
    actor: auth.user,
    action: "STUDENTS_BULK_IMPORTED",
    resourceType: "user",
    details: { created, skipped },
  });

  return NextResponse.json({ created, skipped });
}
