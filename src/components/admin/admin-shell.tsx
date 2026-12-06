"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  LayoutDashboard,
  FileCode2,
  BookOpen,
  Users,
  UsersRound,
  Radio,
  Video,
  Send,
  Award,
  BarChart3,
  ScrollText,
  Settings,
  LogOut,
  Lock,
  Unlock,
} from "lucide-react";
import { BrandLogo } from "@/components/brand-logo";
import { ThemeToggle } from "@/components/theme-toggle";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import type { SessionUser } from "@/types/domain";
import { cn } from "@/lib/utils";
import { toast } from "sonner";

const NAV_ITEMS = [
  { href: "/admin", label: "Overview", icon: LayoutDashboard },
  { href: "/admin/exams", label: "Examinations", icon: BookOpen },
  { href: "/admin/questions", label: "Question Bank", icon: FileCode2 },
  { href: "/admin/students", label: "Students", icon: Users },
  { href: "/admin/groups", label: "Groups", icon: UsersRound },
  { href: "/admin/recordings", label: "Recordings", icon: Video },
  { href: "/admin/submissions", label: "Submissions", icon: Send },
  { href: "/admin/analytics", label: "Analytics", icon: BarChart3 },
  { href: "/admin/audit-logs", label: "Audit Logs", icon: ScrollText },
  { href: "/admin/settings", label: "Settings", icon: Settings },
];

export function AdminShell({
  user,
  demoMode,
  platformLocked: initialLocked,
  activeExamId,
  children,
}: {
  user: SessionUser;
  demoMode: boolean;
  platformLocked: boolean;
  activeExamId?: string;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [locked, setLocked] = React.useState(initialLocked);

  async function handleLogout() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/login");
    router.refresh();
  }

  async function togglePlatformLock() {
    const next = !locked;
    const reason = next
      ? window.prompt("Enter reason for locking platform new entries:", "Scheduled maintenance / security hold")
      : undefined;
    if (next && reason === null) return;

    const res = await fetch("/api/admin/platform-lock", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ locked: next, reason: reason ?? undefined }),
    });
    if (res.ok) {
      setLocked(next);
      toast.success(next ? "Platform locked for new entries." : "Platform unlocked.");
      router.refresh();
    } else {
      toast.error("Failed to toggle platform lock (Super Admin required).");
    }
  }

  return (
    <div className="min-h-screen flex bg-background text-foreground">
      {/* Sidebar */}
      <aside className="w-60 shrink-0 border-r border-border bg-card hidden md:flex flex-col">
        <div className="h-14 px-4 flex items-center border-b border-border">
          <Link href="/admin">
            <BrandLogo />
          </Link>
        </div>

        <nav className="flex-1 overflow-y-auto p-3 space-y-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active =
              item.href === "/admin"
                ? pathname === "/admin"
                : pathname.startsWith(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  "flex items-center gap-2.5 rounded-md px-3 py-2 text-sm font-medium transition-colors",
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

          {activeExamId && (
            <div className="pt-3 mt-3 border-t border-border space-y-1">
              <p className="px-3 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                Active Control Room
              </p>
              <Link
                href={`/admin/exams/${activeExamId}/monitor`}
                className={cn(
                  "flex items-center gap-2.5 rounded-md px-3 py-2 text-sm font-medium transition-colors",
                  pathname.includes("/monitor")
                    ? "bg-emerald-500/15 text-emerald-400"
                    : "text-emerald-400/80 hover:bg-emerald-500/10"
                )}
              >
                <Radio className="h-4 w-4 animate-pulse" />
                Live Monitoring
              </Link>
              <Link
                href={`/admin/exams/${activeExamId}/results`}
                className={cn(
                  "flex items-center gap-2.5 rounded-md px-3 py-2 text-sm font-medium transition-colors",
                  pathname.includes("/results")
                    ? "bg-primary/10 text-primary"
                    : "text-muted-foreground hover:bg-accent hover:text-foreground"
                )}
              >
                <Award className="h-4 w-4" />
                Exam Results
              </Link>
            </div>
          )}
        </nav>

        <div className="p-3 border-t border-border space-y-2">
          {user.role === "SUPER_ADMIN" && (
            <Button
              variant={locked ? "destructive" : "outline"}
              size="sm"
              className="w-full justify-start text-xs"
              onClick={togglePlatformLock}
            >
              {locked ? <Unlock className="h-3.5 w-3.5" /> : <Lock className="h-3.5 w-3.5" />}
              {locked ? "Unlock Platform" : "Lock Platform Entries"}
            </Button>
          )}
          <div className="flex items-center justify-between px-1 pt-1">
            <div className="min-w-0">
              <p className="text-xs font-medium truncate">{user.fullName}</p>
              <p className="text-[10px] text-muted-foreground font-mono">{user.role}</p>
            </div>
            <Button variant="ghost" size="icon" onClick={handleLogout} aria-label="Sign out">
              <LogOut className="h-4 w-4" />
            </Button>
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="h-14 shrink-0 border-b border-border bg-card/80 px-6 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="text-xs text-muted-foreground">{user.organizationName}</span>
            {locked && (
              <Badge variant="destructive" className="text-[10px]">
                PLATFORM ENTRY LOCKED
              </Badge>
            )}
          </div>
          <div className="flex items-center gap-3">
            {demoMode && (
              <Badge variant="warning" className="font-mono text-[10px]">
                DEMO MODE
              </Badge>
            )}
            <ThemeToggle />
          </div>
        </header>
        <main className="flex-1 overflow-y-auto p-6">{children}</main>
      </div>
    </div>
  );
}
