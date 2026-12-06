import { NextResponse } from "next/server";
import { z } from "zod";
import { isDemoMode, hasSupabaseConfig } from "@/lib/env";
import { getDemoState } from "@/lib/demo/store";
import { setDemoSessionCookie, getRoleHomePath } from "@/lib/auth/session";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { checkRateLimit } from "@/lib/services/rate-limit";
import { recordAuditLog } from "@/lib/services/audit";

const loginSchema = z.object({
  identifier: z.string().min(3).max(200), // Email or student registration number
  password: z.string().min(6).max(200),
});

export async function POST(request: Request) {
  const ip = request.headers.get("x-forwarded-for") ?? "local";
  const rl = checkRateLimit({
    key: `login:${ip}`,
    maxRequests: 20,
    windowMs: 60_000,
  });
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Too many login attempts. Please try again shortly." },
      { status: 429, headers: { "Retry-After": String(rl.retryAfterSeconds) } }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload" }, { status: 400 });
  }

  const parsed = loginSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid credentials format" },
      { status: 400 }
    );
  }

  const { identifier, password } = parsed.data;
  const normalized = identifier.trim().toLowerCase();

  if (isDemoMode()) {
    const state = getDemoState();
    const account = state.users.find(
      (u) =>
        u.email.toLowerCase() === normalized ||
        (u.registrationNumber && u.registrationNumber.toLowerCase() === normalized)
    );

    if (!account || account.passwordHash !== `demo-sha256:${password}`) {
      return NextResponse.json(
        { error: "Invalid email/registration number or password" },
        { status: 401 }
      );
    }

    if (!account.isActive) {
      return NextResponse.json(
        { error: "Account is deactivated. Contact your institution administrator." },
        { status: 403 }
      );
    }

    await setDemoSessionCookie(account.id);
    await recordAuditLog({
      actor: account,
      action: "USER_LOGIN",
      resourceType: "session",
      resourceId: account.id,
      ipAddress: ip,
    });

    return NextResponse.json({
      user: {
        id: account.id,
        email: account.email,
        fullName: account.fullName,
        role: account.role,
        mustChangePassword: account.mustChangePassword,
      },
      redirectTo: getRoleHomePath(account.role),
    });
  }

  if (!hasSupabaseConfig()) {
    return NextResponse.json(
      { error: "Authentication service is not configured." },
      { status: 503 }
    );
  }

  const supabase = await createSupabaseServerClient();
  let emailToUse = normalized;

  // Support student registration number lookup
  if (!normalized.includes("@")) {
    const { data: profile } = await supabase
      .from("profiles")
      .select("email")
      .ilike("registration_number", normalized)
      .single();
    if (!profile?.email) {
      return NextResponse.json(
        { error: "Invalid registration number or password" },
        { status: 401 }
      );
    }
    emailToUse = profile.email;
  }

  const { data, error } = await supabase.auth.signInWithPassword({
    email: emailToUse,
    password,
  });

  if (error || !data.user) {
    return NextResponse.json(
      { error: "Invalid email/registration number or password" },
      { status: 401 }
    );
  }

  const { data: membership } = await supabase
    .from("organization_memberships")
    .select("role, is_active")
    .eq("user_id", data.user.id)
    .eq("is_active", true)
    .single();

  const role = (membership?.role ?? "STUDENT") as
    | "SUPER_ADMIN"
    | "EXAMINER"
    | "PROCTOR"
    | "STUDENT";

  return NextResponse.json({
    user: { id: data.user.id, email: data.user.email, role },
    redirectTo: getRoleHomePath(role),
  });
}
