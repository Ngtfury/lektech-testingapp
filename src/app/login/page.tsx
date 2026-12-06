import { redirect } from "next/navigation";
import { getSessionUser, getRoleHomePath } from "@/lib/auth/session";
import { isDemoMode } from "@/lib/env";
import { LoginForm } from "@/components/auth/login-form";

export const dynamic = "force-dynamic";

export default async function LoginPage() {
  const user = await getSessionUser();
  if (user) {
    redirect(getRoleHomePath(user.role));
  }
  return <LoginForm demoMode={isDemoMode()} />;
}
