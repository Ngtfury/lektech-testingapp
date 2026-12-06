import Link from "next/link";
import { requireRole } from "@/lib/auth/session";
import { isDemoMode } from "@/lib/env";
import { BrandLogo } from "@/components/brand-logo";
import { ThemeToggle } from "@/components/theme-toggle";
import { Badge } from "@/components/ui/badge";
import { ProctorLogoutButton } from "@/components/proctor/proctor-logout";

export const dynamic = "force-dynamic";

export default async function ProctorLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await requireRole(["PROCTOR", "SUPER_ADMIN", "EXAMINER"]);

  return (
    <div className="min-h-screen flex flex-col bg-background">
      <header className="h-14 border-b border-border bg-card px-6 flex items-center justify-between">
        <div className="flex items-center gap-4">
          <Link href="/proctor">
            <BrandLogo />
          </Link>
          <Badge variant="outline" className="font-mono text-[10px]">
            PROCTOR PORTAL
          </Badge>
        </div>
        <div className="flex items-center gap-3">
          {isDemoMode() && (
            <Badge variant="warning" className="font-mono text-[10px]">
              DEMO MODE
            </Badge>
          )}
          <span className="text-xs text-muted-foreground hidden sm:inline">
            {user.fullName}
          </span>
          <ThemeToggle />
          <ProctorLogoutButton />
        </div>
      </header>
      <main className="flex-1 p-6">{children}</main>
    </div>
  );
}
