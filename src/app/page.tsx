import { redirect } from "next/navigation";
import { getSessionUser, getRoleHomePath } from "@/lib/auth/session";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const user = await getSessionUser();
  if (!user) {
    redirect("/login");
  }
  redirect(getRoleHomePath(user.role));
}
