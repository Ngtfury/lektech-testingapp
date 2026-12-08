import { NextResponse } from "next/server";
import { randomUUID } from "crypto";
import { z } from "zod";
import { requireApiRole } from "@/lib/auth/session";
import { hasSupabaseConfig, isDemoMode } from "@/lib/env";
import { getDemoState, saveDemoState } from "@/lib/demo/store";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { recordAuditLog } from "@/lib/services/audit";

const createStudentSchema = z.object({
  fullName: z.string().min(2).max(150),
  email: z.string().email(),
  password: z.string().min(6).max(200).optional(),
  registrationNumber: z.string().max(50).optional(),
  department: z.string().max(100).default("Computer Science"),
  semester: z.string().max(50).default("Semester 4"),
  division: z.string().max(20).default("A"),
  batch: z.string().max(50).default("2024-2028"),
});

const toggleStatusSchema = z.object({
  userId: z.string().uuid(),
  isActive: z.boolean(),
});

export async function GET() {
  const auth = await requireApiRole(["SUPER_ADMIN", "EXAMINER"]);
  if ("error" in auth) return auth.error;

  if (isDemoMode()) {
    const state = getDemoState();
    const students = state.users
      .filter(
        (u) =>
          u.role === "STUDENT" && u.organizationId === auth.user.organizationId
      )
      .map(({ passwordHash: _ignored, ...safe }) => {
        void _ignored;
        return safe;
      });
    return NextResponse.json({ students });
  }

  if (hasSupabaseConfig()) {
    const admin = createSupabaseAdminClient();
    const { data, error } = await admin
      .from("organization_memberships")
      .select(
        `
        role, is_active,
        profiles ( id, email, full_name, registration_number, department, semester, division, batch, is_active, must_change_password )
      `
      )
      .eq("organization_id", auth.user.organizationId)
      .eq("role", "STUDENT");

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    const students = (data ?? []).map((row) => {
      const p = row.profiles as unknown as Record<string, unknown>;
      return {
        id: p.id,
        email: p.email,
        fullName: p.full_name,
        role: "STUDENT",
        organizationId: auth.user.organizationId,
        organizationName: auth.user.organizationName,
        registrationNumber: p.registration_number,
        department: p.department,
        semester: p.semester,
        division: p.division,
        batch: p.batch,
        isActive: p.is_active,
        mustChangePassword: p.must_change_password,
        mfaVerified: true,
      };
    });
    return NextResponse.json({ students });
  }

  return NextResponse.json({ students: [] });
}

export async function POST(request: Request) {
  const auth = await requireApiRole(["SUPER_ADMIN", "EXAMINER"]);
  if ("error" in auth) return auth.error;

  const parsed = createStudentSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid student details. Name, valid email, and password (min 6 chars) are required." },
      { status: 400 }
    );
  }

  const chosenPassword =
    parsed.data.password?.trim() || `Init@${randomUUID().slice(0, 8)}`;
  const regNo =
    parsed.data.registrationNumber?.trim() ||
    `LT${new Date().getFullYear()}${Math.floor(1000 + Math.random() * 9000)}`;

  if (isDemoMode()) {
    const state = getDemoState();
    const exists = state.users.some(
      (u) =>
        u.email.toLowerCase() === parsed.data.email.toLowerCase() ||
        (u.registrationNumber &&
          u.registrationNumber.toLowerCase() === regNo.toLowerCase())
    );
    if (exists) {
      return NextResponse.json(
        { error: "Student with this email or registration number already exists." },
        { status: 409 }
      );
    }

    const newStudent = {
      id: randomUUID(),
      email: parsed.data.email,
      fullName: parsed.data.fullName,
      role: "STUDENT" as const,
      organizationId: auth.user.organizationId,
      organizationName: auth.user.organizationName,
      registrationNumber: regNo,
      department: parsed.data.department,
      semester: parsed.data.semester,
      division: parsed.data.division,
      batch: parsed.data.batch,
      isActive: true,
      mustChangePassword: !parsed.data.password,
      mfaVerified: true,
      passwordHash: `demo-sha256:${chosenPassword}`,
    };

    state.users.push(newStudent);
    for (const exam of state.exams) {
      if (
        exam.organizationId === auth.user.organizationId &&
        ["OPEN", "SCHEDULED", "IN_PROGRESS"].includes(exam.status)
      ) {
        const list = state.enrollments[exam.id] ?? [];
        if (!list.includes(newStudent.id)) {
          list.push(newStudent.id);
          state.enrollments[exam.id] = list;
        }
      }
    }
    saveDemoState(state);

    await recordAuditLog({
      actor: auth.user,
      action: "STUDENT_CREATED",
      resourceType: "user",
      resourceId: newStudent.id,
      details: { email: newStudent.email, registrationNumber: regNo },
    });

    const { passwordHash: _ignored, ...safe } = newStudent;
    void _ignored;
    return NextResponse.json(
      { student: safe, initialCredential: chosenPassword },
      { status: 201 }
    );
  }

  if (!hasSupabaseConfig()) {
    return NextResponse.json({ error: "Supabase is not configured." }, { status: 503 });
  }

  const admin = createSupabaseAdminClient();
  const { data: createdAuth, error: authErr } = await admin.auth.admin.createUser({
    email: parsed.data.email,
    password: chosenPassword,
    email_confirm: true,
  });

  if (authErr || !createdAuth.user) {
    return NextResponse.json(
      { error: authErr?.message ?? "Failed to create Supabase Auth user" },
      { status: 400 }
    );
  }

  const userId = createdAuth.user.id;
  await admin.from("profiles").upsert({
    id: userId,
    email: parsed.data.email,
    full_name: parsed.data.fullName,
    registration_number: regNo,
    department: parsed.data.department,
    semester: parsed.data.semester,
    division: parsed.data.division,
    batch: parsed.data.batch,
    is_active: true,
    must_change_password: !parsed.data.password,
  });

  await admin.from("organization_memberships").upsert({
    organization_id: auth.user.organizationId,
    user_id: userId,
    role: "STUDENT",
    is_active: true,
  });

  // Auto-enroll newly created student into all active/open/scheduled exams
  const { data: activeExams } = await admin
    .from("exams")
    .select("id")
    .eq("organization_id", auth.user.organizationId)
    .in("status", ["OPEN", "SCHEDULED", "IN_PROGRESS"]);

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

  await recordAuditLog({
    actor: auth.user,
    action: "STUDENT_CREATED",
    resourceType: "user",
    resourceId: userId,
    details: { email: parsed.data.email, registrationNumber: regNo },
  });

  return NextResponse.json(
    {
      student: {
        id: userId,
        email: parsed.data.email,
        fullName: parsed.data.fullName,
        role: "STUDENT",
        organizationId: auth.user.organizationId,
        organizationName: auth.user.organizationName,
        registrationNumber: regNo,
        isActive: true,
      },
      initialCredential: chosenPassword,
    },
    { status: 201 }
  );
}

export async function PATCH(request: Request) {
  const auth = await requireApiRole(["SUPER_ADMIN", "EXAMINER"]);
  if ("error" in auth) return auth.error;

  const parsed = toggleStatusSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid payload" }, { status: 400 });
  }

  if (isDemoMode()) {
    const state = getDemoState();
    const user = state.users.find(
      (u) =>
        u.id === parsed.data.userId &&
        u.organizationId === auth.user.organizationId
    );
    if (!user) {
      return NextResponse.json({ error: "User not found" }, { status: 404 });
    }
    user.isActive = parsed.data.isActive;
    saveDemoState(state);

    await recordAuditLog({
      actor: auth.user,
      action: parsed.data.isActive ? "ACCOUNT_ACTIVATED" : "ACCOUNT_DEACTIVATED",
      resourceType: "user",
      resourceId: user.id,
    });

    return NextResponse.json({ ok: true });
  }

  if (hasSupabaseConfig()) {
    const admin = createSupabaseAdminClient();
    await admin
      .from("profiles")
      .update({ is_active: parsed.data.isActive })
      .eq("id", parsed.data.userId);
    await recordAuditLog({
      actor: auth.user,
      action: parsed.data.isActive ? "ACCOUNT_ACTIVATED" : "ACCOUNT_DEACTIVATED",
      resourceType: "user",
      resourceId: parsed.data.userId,
    });
    return NextResponse.json({ ok: true });
  }

  return NextResponse.json({ error: "Not configured" }, { status: 503 });
}

const deleteStudentSchema = z.object({
  userId: z.string().uuid(),
});

export async function DELETE(request: Request) {
  const auth = await requireApiRole(["SUPER_ADMIN", "EXAMINER"]);
  if ("error" in auth) return auth.error;

  const parsed = deleteStudentSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid userId" }, { status: 400 });
  }

  if (isDemoMode()) {
    const state = getDemoState();
    const target = state.users.find(
      (u) =>
        u.id === parsed.data.userId &&
        u.role === "STUDENT" &&
        u.organizationId === auth.user.organizationId
    );
    if (!target) {
      return NextResponse.json({ error: "Student not found" }, { status: 404 });
    }
    state.users = state.users.filter((u) => u.id !== target.id);
    for (const examId of Object.keys(state.enrollments)) {
      state.enrollments[examId] = state.enrollments[examId].filter((id) => id !== target.id);
    }
    saveDemoState(state);

    await recordAuditLog({
      actor: auth.user,
      action: "STUDENT_DELETED",
      resourceType: "user",
      resourceId: target.id,
      details: { email: target.email },
    });

    return NextResponse.json({ ok: true });
  }

  if (!hasSupabaseConfig()) {
    return NextResponse.json({ error: "Not configured" }, { status: 503 });
  }

  const admin = createSupabaseAdminClient();
  const { error } = await admin.auth.admin.deleteUser(parsed.data.userId);
  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  await recordAuditLog({
    actor: auth.user,
    action: "STUDENT_DELETED",
    resourceType: "user",
    resourceId: parsed.data.userId,
  });

  return NextResponse.json({ ok: true });
}
