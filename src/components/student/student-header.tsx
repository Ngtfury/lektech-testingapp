"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { LogOut, BookOpen, Award, LayoutDashboard } from "lucide-react";
import { BrandLogo } from "@/components/brand-logo";
import { ThemeToggle } from "@/components/theme-toggle";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import type { SessionUser } from "@/types/domain";
import { cn } from "@/lib/utils";

export function StudentHeader({
  user,
  demoMode,
}: {
  user: SessionUser;
  demoMode: boolean;
}) {
  const pathname = usePathname();
  const router = useRouter();

  // Hide header inside the distraction-free full-screen exam attempt workspace
  if (pathname.endsWith("/attempt")) {
    return null;
  }

  async function handleLogout() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/login");
    router.refresh();
  }

  const navItems = [
    { href: "/student", label: "Dashboard", icon: LayoutDashboard },
    { href: "/student/exams", label: "Examinations", icon: BookOpen },
    { href: "/student/results", label: "Results", icon: Award },
  ];

  return (
    <header className="sticky top-0 z-30 border-b border-border bg-card/95 backdrop-blur-xs">
      <div className="mx-auto flex h-14 max-w-7xl items-center justify-between px-4 sm:px-6">
        <div className="flex items-center gap-6">
          <Link href="/student">
            <BrandLogo />
          </Link>
          <nav className="hidden md:flex items-center gap-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active =
                item.href === "/student"
                  ? pathname === "/student"
                  : pathname.startsWith(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={cn(
                    "flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-medium transition-colors",
                    active
                      ? "bg-primary/10 text-primary"
                      : "text-muted-foreground hover:bg-accent hover:text-foreground"
                  )}
                >
                  <Icon className="h-4 w-4" />
                  {item.label}
                </Link>
              );
            })}
          </nav>
        </div>

        <div className="flex items-center gap-3">
          {demoMode && (
            <Badge variant="warning" className="hidden sm:inline-flex font-mono text-[10px]">
              DEMO MODE
            </Badge>
          )}
          <div className="hidden sm:flex flex-col items-end text-xs">
            <span className="font-medium">{user.fullName}</span>
            <span className="text-muted-foreground font-mono">
              {user.registrationNumber ?? user.email}
            </span>
          </div>
          <ThemeToggle />
          <Button
            variant="ghost"
            size="sm"
            onClick={handleLogout}
            aria-label="Sign out"
          >
            <LogOut className="h-4 w-4" />
          </Button>
        </div>
      </div>
    </header>
  );
}
