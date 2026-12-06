"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Lock, ShieldAlert, ArrowRight, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { BrandLogo } from "@/components/brand-logo";
import { ThemeToggle } from "@/components/theme-toggle";

const DEMO_ACCOUNTS = [
  { label: "Admin", identifier: "admin@lektech.edu", pass: "Admin@2026!" },
  { label: "Student (CS2026001)", identifier: "CS2026001", pass: "Student@2026!" },
];

export function LoginForm({ demoMode }: { demoMode: boolean }) {
  const router = useRouter();
  const [identifier, setIdentifier] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [loading, setLoading] = React.useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!identifier.trim() || !password) {
      toast.error("Please enter your email or registration number and password.");
      return;
    }

    setLoading(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ identifier: identifier.trim(), password }),
      });

      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error ?? "Authentication failed");
        return;
      }

      toast.success(`Signed in as ${data.user.fullName}`);
      router.push(data.redirectTo);
      router.refresh();
    } catch {
      toast.error("Network error while signing in.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen flex flex-col bg-background">
      <header className="flex items-center justify-between px-6 py-4 border-b border-border">
        <BrandLogo showTagline />
        <div className="flex items-center gap-3">
          {demoMode && (
            <Badge variant="warning" className="font-mono text-[11px]">
              DEMO MODE ACTIVE
            </Badge>
          )}
          <ThemeToggle />
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center p-6">
        <div className="w-full max-w-md space-y-5">
          <Card>
            <CardHeader className="space-y-1">
              <div className="flex items-center justify-between">
                <CardTitle className="text-xl">Sign in to LekTech Internships</CardTitle>
                <Lock className="h-4 w-4 text-muted-foreground" />
              </div>
              <CardDescription>
                Enter your institutional email or student registration number.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleSubmit} className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="identifier">Email or Registration Number</Label>
                  <Input
                    id="identifier"
                    name="identifier"
                    type="text"
                    autoComplete="username"
                    placeholder="e.g. LT2026001 or user@lektech.edu"
                    value={identifier}
                    onChange={(e) => setIdentifier(e.target.value)}
                    required
                  />
                </div>
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <Label htmlFor="password">Password</Label>
                    <Link
                      href="/forgot-password"
                      className="text-xs text-primary hover:underline"
                    >
                      Forgot password?
                    </Link>
                  </div>
                  <Input
                    id="password"
                    name="password"
                    type="password"
                    autoComplete="current-password"
                    placeholder="••••••••••••"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    required
                  />
                </div>
                <Button type="submit" className="w-full" disabled={loading}>
                  {loading ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Verifying credentials...
                    </>
                  ) : (
                    <>
                      Sign in
                      <ArrowRight className="h-4 w-4" />
                    </>
                  )}
                </Button>
              </form>

              <p className="mt-4 text-xs text-muted-foreground text-center">
                Public self-registration is disabled. Accounts are provisioned by your institution administrator.
              </p>
            </CardContent>
          </Card>

          {demoMode && (
            <Card className="border-amber-500/30 bg-amber-500/5">
              <CardHeader className="pb-2">
                <div className="flex items-center gap-2 text-amber-400">
                  <ShieldAlert className="h-4 w-4" />
                  <CardTitle className="text-sm">Local Demonstration Accounts</CardTitle>
                </div>
                <CardDescription className="text-xs">
                  Click any role below to populate credentials for local testing.
                </CardDescription>
              </CardHeader>
              <CardContent className="grid grid-cols-2 gap-2">
                {DEMO_ACCOUNTS.map((acc) => (
                  <Button
                    key={acc.label}
                    type="button"
                    variant="outline"
                    size="sm"
                    className="justify-start text-xs font-mono"
                    onClick={() => {
                      setIdentifier(acc.identifier);
                      setPassword(acc.pass);
                    }}
                  >
                    {acc.label}
                  </Button>
                ))}
              </CardContent>
            </Card>
          )}
        </div>
      </main>
    </div>
  );
}
