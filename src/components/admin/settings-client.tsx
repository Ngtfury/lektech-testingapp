"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/controls";
import type { Organization, PlatformSettings } from "@/types/domain";

export function SettingsClient({
  settings,
  organization,
  isSuperAdmin,
}: {
  settings: PlatformSettings;
  organization: Organization;
  isSuperAdmin: boolean;
}) {
  const router = useRouter();
  const [timezone, setTimezone] = React.useState(settings.defaultTimezone);
  const [duration, setDuration] = React.useState(settings.defaultDurationMinutes);
  const [grace, setGrace] = React.useState(settings.defaultScreenSwitchGraceSeconds);
  const [retention, setRetention] = React.useState(settings.defaultRetentionDays);
  const [allowMinors, setAllowMinors] = React.useState(organization.allowMinorExams);
  const [saving, setSaving] = React.useState(false);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    const res = await fetch("/api/admin/settings", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        defaultTimezone: timezone,
        defaultDurationMinutes: Number(duration),
        defaultScreenSwitchGraceSeconds: Number(grace),
        defaultRetentionDays: Number(retention),
        allowMinorExams: allowMinors,
      }),
    });
    setSaving(false);
    if (res.ok) {
      toast.success("Platform & institution settings updated.");
      router.refresh();
    } else {
      toast.error("Only Super Administrators can update global settings.");
    }
  }

  return (
    <form onSubmit={handleSave} className="space-y-6 max-w-3xl mx-auto">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Platform Settings</h1>
        <p className="text-sm text-muted-foreground">
          Configure institution defaults, recording retention, and compliance policies.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Institution & Examination Defaults</CardTitle>
          <CardDescription>{organization.name}</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label>Default Timezone</Label>
            <Input value={timezone} onChange={(e) => setTimezone(e.target.value)} disabled={!isSuperAdmin} />
          </div>
          <div className="space-y-1.5">
            <Label>Default Duration (minutes)</Label>
            <Input type="number" value={duration} onChange={(e) => setDuration(Number(e.target.value))} disabled={!isSuperAdmin} />
          </div>
          <div className="space-y-1.5">
            <Label>Screen-Switch Grace (seconds)</Label>
            <Input type="number" value={grace} onChange={(e) => setGrace(Number(e.target.value))} disabled={!isSuperAdmin} />
          </div>
          <div className="space-y-1.5">
            <Label>Recording Retention (days)</Label>
            <Input type="number" value={retention} onChange={(e) => setRetention(Number(e.target.value))} disabled={!isSuperAdmin} />
          </div>
          <div className="sm:col-span-2 flex items-center justify-between rounded-md border border-border p-3">
            <div>
              <p className="text-sm font-medium">Minor Examination Policy Authorization</p>
              <p className="text-xs text-muted-foreground">
                Requires institutional legal compliance verification (e.g. DPDP Act) before enabling proctored exams for minors.
              </p>
            </div>
            <Switch checked={allowMinors} onCheckedChange={setAllowMinors} disabled={!isSuperAdmin} />
          </div>
        </CardContent>
      </Card>

      {isSuperAdmin && (
        <div className="flex justify-end">
          <Button type="submit" disabled={saving}>
            {saving ? "Saving..." : "Save Settings"}
          </Button>
        </div>
      )}

      {isSuperAdmin && (
        <Card className="border-red-500/40 bg-red-500/5">
          <CardHeader>
            <CardTitle className="text-base text-red-400">Danger Zone — Delete Everything</CardTitle>
            <CardDescription>
              Permanently delete all examinations, questions, student accounts, submissions, results, and R2/Supabase recordings. Your Super Admin login will be preserved.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Button
              type="button"
              variant="destructive"
              onClick={async () => {
                const confirmText = window.prompt(
                  'WARNING: This will permanently delete ALL exams, questions, students, submissions, and recordings.\nType "DELETE ALL" to confirm:'
                );
                if (confirmText !== "DELETE ALL") {
                  if (confirmText !== null) toast.error("Confirmation text did not match.");
                  return;
                }
                const res = await fetch("/api/admin/purge", {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({ confirmText }),
                });
                if (res.ok) {
                  toast.success("All examination, student, and recording data deleted.");
                  router.refresh();
                } else {
                  const d = await res.json().catch(() => ({}));
                  toast.error(d.error ?? "Failed to purge platform data");
                }
              }}
            >
              Delete Everything
            </Button>
          </CardContent>
        </Card>
      )}
    </form>
  );
}
