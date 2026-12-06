import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { isDemoMode, hasSupabaseConfig } from "@/lib/env";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getDemoState } from "@/lib/demo/store";
import type { SessionUser, UserRole } from "@/types/domain";

const DEMO_COOKIE_NAME = "cs_demo_session";

export async function getSessionUser(): Promise<SessionUser | null> {
  if (isDemoMode()) {
    const cookieStore = await cookies();
    const userId = cookieStore.get(DEMO_COOKIE_NAME)?.value;
    if (!userId) return null;
    const state = getDemoState();
    const user = state.users.find((u) => u.id === userId && u.isActive);
    if (!user) return null;
    const { passwordHash: _ignored, ...safeUser } = user;
    void _ignored;
    return safeUser;
  }

  if (!hasSupabaseConfig()) {
    return null;
  }

  const supabase = await createSupabaseServerClient();
  const {
    data: { user: authUser },
    error,
  } = await supabase.auth.getUser();

  if (error || !authUser) return null;

  const { data: profile } = await supabase
    .from("profiles")
    .select(
      `
      id, email, full_name, registration_number, department, semester, division, batch,
      is_active, must_change_password, mfa_enabled,
      organization_memberships (
        role, is_active,
        organizations ( id, name )
      )
    `
    )
    .eq("id", authUser.id)
    .single();

  if (!profile || !profile.is_active) return null;

  const memberships = (profile.organization_memberships as unknown as Array<{
    role: UserRole;
    is_active: boolean;
    organizations: { id: string; name: string } | null;
  }>) || [];

  const activeMembership = memberships.find((m) => m.is_active);
  if (!activeMembership || !activeMembership.organizations) return null;

  // Check AAL2 if MFA is enabled for admin roles
  const { data: aal } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
  const mfaVerified =
    !profile.mfa_enabled || aal?.currentLevel === "aal2";

  return {
    id: profile.id,
    email: profile.email,
    fullName: profile.full_name,
    role: activeMembership.role,
    organizationId: activeMembership.organizations.id,
    organizationName: activeMembership.organizations.name,
    registrationNumber: profile.registration_number,
    department: profile.department,
    semester: profile.semester,
    division: profile.division,
    batch: profile.batch,
    isActive: profile.is_active,
    mustChangePassword: profile.must_change_password,
    mfaVerified,
  };
}

export async function requireSession(): Promise<SessionUser> {
  const user = await getSessionUser();
  if (!user) {
    redirect("/login");
  }
  return user;
}

export async function requireRole(allowedRoles: UserRole[]): Promise<SessionUser> {
  const user = await requireSession();
  if (!allowedRoles.includes(user.role)) {
    if (user.role === "STUDENT") redirect("/student");
    if (user.role === "PROCTOR") redirect("/proctor");
    redirect("/admin");
  }
  return user;
}

export async function requireApiRole(
  allowedRoles: UserRole[]
): Promise<{ user: SessionUser } | { error: Response }> {
  const user = await getSessionUser();
  if (!user) {
    return {
      error: Response.json({ error: "Unauthorized" }, { status: 401 }),
    };
  }
  if (!allowedRoles.includes(user.role)) {
    return {
      error: Response.json({ error: "Forbidden" }, { status: 403 }),
    };
  }
  return { user };
}

export async function setDemoSessionCookie(userId: string): Promise<void> {
  if (!isDemoMode()) {
    throw new Error("Demo session cookies are disabled outside DEMO_MODE");
  }
  const cookieStore = await cookies();
  cookieStore.set(DEMO_COOKIE_NAME, userId, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    secure: process.env.NEXT_PUBLIC_APP_URL?.startsWith("https://") ?? false,
    maxAge: 60 * 60 * 8,
  });
}

export async function clearDemoSessionCookie(): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.delete(DEMO_COOKIE_NAME);
}

export function getRoleHomePath(role: UserRole): string {
  switch (role) {
    case "SUPER_ADMIN":
    case "EXAMINER":
      return "/admin";
    case "PROCTOR":
      return "/proctor";
    case "STUDENT":
      return "/student";
  }
}
