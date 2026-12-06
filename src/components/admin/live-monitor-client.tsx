"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  Search,
  Video,
  VideoOff,
  AlertTriangle,
  Clock,
  Send,
  OctagonAlert,
  Code2,
  Maximize2,
  CheckCircle2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { formatDateTime, formatDurationSeconds } from "@/lib/utils";
import type {
  CodeDraft,
  CodeSubmission,
  ExamAttempt,
  ViolationEvent,
} from "@/types/domain";

export interface MonitorStudentItem {
  attempt: ExamAttempt;
  studentName: string;
  registrationNumber: string;
  email: string;
  latestDrafts: CodeDraft[];
  submissions: CodeSubmission[];
  violations: ViolationEvent[];
}

export function LiveMonitorClient({
  examTitle,
  items,
}: {
  examId: string;
  examTitle: string;
  items: MonitorStudentItem[];
  demoMode: boolean;
}) {
  const router = useRouter();
  const [search, setSearch] = React.useState("");
  const [flaggedOnly, setFlaggedOnly] = React.useState(false);
  const [selected, setSelected] = React.useState<MonitorStudentItem | null>(null);
  const [warningText, setWarningText] = React.useState("");
  const [nowMs, setNowMs] = React.useState(() => Date.now());
  const [snapshots, setSnapshots] = React.useState<Record<string, string>>({});

  React.useEffect(() => {
    const t = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);

  // Poll lightweight live recording preview frames every 5s for active attempts
  React.useEffect(() => {
    const activeIds = items
      .filter(
        (i) =>
          i.attempt.cameraStatus === "ACTIVE" &&
          !["SUBMITTED", "AUTO_SUBMITTED", "TERMINATED"].includes(i.attempt.status)
      )
      .map((i) => i.attempt.id);

    if (activeIds.length === 0) return;

    const fetchAll = async () => {
      await Promise.all(
        activeIds.map(async (id) => {
          try {
            const res = await fetch(`/api/student/attempts/${id}/snapshot`, {
              cache: "no-store",
            });
            if (!res.ok) return;
            const d = (await res.json()) as { dataUrl?: string | null; url?: string | null };
            const src = d.dataUrl || d.url;
            if (src) {
              setSnapshots((prev) => ({ ...prev, [id]: src }));
            }
          } catch {
            // Ignore transient polling errors
          }
        })
      );
    };

    fetchAll();
    const timer = setInterval(fetchAll, 2500);
    return () => clearInterval(timer);
  }, [items]);

  const filtered = items.filter((item) => {
    const q = search.toLowerCase();
    const matchesSearch =
      !q ||
      item.studentName.toLowerCase().includes(q) ||
      item.registrationNumber.toLowerCase().includes(q) ||
      item.email.toLowerCase().includes(q);
    const matchesFlag = !flaggedOnly || item.attempt.violationCount > 0;
    return matchesSearch && matchesFlag;
  });

  function getHealthColor(attempt: ExamAttempt) {
    if (["SUBMITTED", "AUTO_SUBMITTED", "TERMINATED"].includes(attempt.status)) {
      return { border: "border-zinc-700", badge: "secondary" as const, label: attempt.status };
    }
    if (
      attempt.status === "SECURITY_WARNING" ||
      attempt.cameraStatus === "INTERRUPTED"
    ) {
      return { border: "border-red-500/60", badge: "destructive" as const, label: "CRITICAL" };
    }
    if (attempt.violationCount > 0 || attempt.networkStatus !== "ONLINE") {
      return { border: "border-amber-500/60", badge: "warning" as const, label: "WARNING" };
    }
    return { border: "border-emerald-500/50", badge: "success" as const, label: "HEALTHY" };
  }

  async function intervene(attemptId: string, body: Record<string, unknown>, msg: string) {
    const res = await fetch(`/api/admin/attempts/${attemptId}/intervene`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    if (res.ok) {
      toast.success(msg);
      router.refresh();
    } else {
      const d = await res.json().catch(() => ({}));
      toast.error(d.error ?? "Intervention failed");
    }
  }

  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="h-2.5 w-2.5 rounded-full bg-emerald-400 animate-pulse" />
            <h1 className="text-2xl font-semibold tracking-tight">Live Control Room</h1>
          </div>
          <p className="text-sm text-muted-foreground">{examTitle}</p>
        </div>

        <div className="flex items-center gap-2">
          <div className="relative w-64">
            <Search className="h-4 w-4 absolute left-3 top-2.5 text-muted-foreground" />
            <Input
              placeholder="Search student or reg no..."
              className="pl-9"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <Button
            variant={flaggedOnly ? "warning" : "outline"}
            size="sm"
            onClick={() => setFlaggedOnly((f) => !f)}
          >
            <AlertTriangle className="h-4 w-4" />
            Flagged Only
          </Button>
        </div>
      </div>

      {filtered.length === 0 ? (
        <Card>
          <CardContent className="py-12 text-center text-sm text-muted-foreground">
            No student attempts match the current filter.
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((item) => {
            const health = getHealthColor(item.attempt);
            const remSec = item.attempt.deadlineAt
              ? Math.max(
                  0,
                  Math.floor(
                    (new Date(item.attempt.deadlineAt).getTime() - nowMs) / 1000
                  )
                )
              : 0;
            const isLiveCam =
              item.attempt.cameraStatus === "ACTIVE" &&
              !["SUBMITTED", "AUTO_SUBMITTED", "TERMINATED"].includes(item.attempt.status);

            return (
              <Card key={item.attempt.id} className={`${health.border}`}>
                <CardHeader className="pb-2 flex flex-row items-start justify-between space-y-0">
                  <div>
                    <CardTitle className="text-sm">{item.studentName}</CardTitle>
                    <p className="text-xs text-muted-foreground font-mono">
                      {item.registrationNumber}
                    </p>
                  </div>
                  <Badge variant={health.badge}>{health.label}</Badge>
                </CardHeader>
                <CardContent className="space-y-3 text-xs">
                  {/* Live Recording Preview Tile */}
                  <div className="aspect-video rounded-md border border-border bg-zinc-950 flex flex-col items-center justify-center relative overflow-hidden">
                    {snapshots[item.attempt.id] ? (
                      <>
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={snapshots[item.attempt.id]}
                          alt={`${item.studentName} live recording`}
                          className="h-full w-full object-cover"
                        />
                        <span className="absolute top-2 left-2 rounded bg-black/70 px-1.5 py-0.5 font-mono text-[10px] text-emerald-400 flex items-center gap-1">
                          <span className="h-1.5 w-1.5 rounded-full bg-red-500 animate-pulse" />
                          LIVE REC
                        </span>
                      </>
                    ) : isLiveCam ? (
                      <>
                        <Video className="h-5 w-5 text-emerald-400/80 mb-1" />
                        <span className="font-mono text-[11px] text-emerald-400">
                          RECORDING ACTIVE
                        </span>
                        <span className="text-[10px] text-muted-foreground">
                          Waiting for next frame...
                        </span>
                      </>
                    ) : (
                      <>
                        <VideoOff className="h-5 w-5 text-muted-foreground mb-1" />
                        <span className="font-mono text-[11px] text-muted-foreground">
                          {item.attempt.cameraStatus === "INTERRUPTED"
                            ? "CAMERA INTERRUPTED"
                            : "RECORDING INACTIVE"}
                        </span>
                      </>
                    )}
                  </div>

                  <div className="grid grid-cols-2 gap-2 text-muted-foreground">
                    <div className="flex items-center gap-1">
                      <Clock className="h-3.5 w-3.5" />
                      <span className="font-mono">{formatDurationSeconds(remSec)}</span>
                    </div>
                    <div className="flex items-center gap-1">
                      <AlertTriangle className="h-3.5 w-3.5" />
                      <span>Violations: {item.attempt.violationCount}</span>
                    </div>
                    <div>
                      Submitted: {new Set(item.submissions.map((s) => s.questionId)).size} Qs
                    </div>
                    <div>Net: {item.attempt.networkStatus}</div>
                  </div>

                  <div className="flex items-center justify-between pt-1">
                    <Button
                      variant="outline"
                      size="sm"
                      className="h-7 text-xs"
                      onClick={() => setSelected(item)}
                    >
                      <Maximize2 className="h-3 w-3" />
                      Inspect & Intervene
                    </Button>
                    <Button asChild variant="ghost" size="sm" className="h-7 text-xs">
                      <Link href={`/admin/recordings?attemptId=${item.attempt.id}`}>
                        Recordings
                      </Link>
                    </Button>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      {/* Detailed Inspection & Intervention Dialog */}
      <Dialog open={Boolean(selected)} onOpenChange={(o) => !o && setSelected(null)}>
        <DialogContent className="max-w-3xl max-h-[85vh] overflow-y-auto">
          {selected && (
            <>
              <DialogHeader>
                <DialogTitle>
                  {selected.studentName} ({selected.registrationNumber})
                </DialogTitle>
              </DialogHeader>

              <div className="space-y-4 text-xs">
                {/* Proctor Actions */}
                <div className="flex flex-wrap gap-2">
                  <div className="flex flex-1 gap-2 min-w-[260px]">
                    <Input
                      placeholder="Send individual warning..."
                      value={warningText}
                      onChange={(e) => setWarningText(e.target.value)}
                      className="h-8 text-xs"
                    />
                    <Button
                      size="sm"
                      className="h-8"
                      onClick={() => {
                        if (!warningText.trim()) return;
                        intervene(
                          selected.attempt.id,
                          { action: "SEND_WARNING", message: warningText.trim() },
                          "Warning sent to student"
                        );
                        setWarningText("");
                      }}
                    >
                      <Send className="h-3.5 w-3.5" />
                      Warn
                    </Button>
                  </div>

                  <Button
                    variant="outline"
                    size="sm"
                    className="h-8"
                    onClick={() => {
                      const mins = Number(window.prompt("Extra minutes to grant:", "10"));
                      if (!mins || mins <= 0) return;
                      const reason = window.prompt("Reason for extension:", "Technical recovery");
                      if (!reason) return;
                      intervene(
                        selected.attempt.id,
                        { action: "EXTEND_TIME", extraMinutes: mins, reason },
                        `Granted +${mins} minutes`
                      );
                    }}
                  >
                    <Clock className="h-3.5 w-3.5" />
                    +Time
                  </Button>

                  <Button
                    variant="destructive"
                    size="sm"
                    className="h-8"
                    onClick={() => {
                      const reason = window.prompt(
                        "Confirm FORCE SUBMIT. Enter reason:",
                        "Confirmed integrity violation"
                      );
                      if (!reason) return;
                      intervene(
                        selected.attempt.id,
                        { action: "FORCE_SUBMIT", reason },
                        "Attempt force-submitted"
                      );
                      setSelected(null);
                    }}
                  >
                    <OctagonAlert className="h-3.5 w-3.5" />
                    Force Submit
                  </Button>
                </div>

                {/* Read-only Latest Autosaved Code */}
                <div className="space-y-2">
                  <h4 className="font-semibold flex items-center gap-1.5">
                    <Code2 className="h-4 w-4" />
                    Latest Autosaved Code (Read-Only)
                  </h4>
                  {selected.latestDrafts.length === 0 ? (
                    <p className="text-muted-foreground">No autosaved drafts yet.</p>
                  ) : (
                    selected.latestDrafts.slice(0, 2).map((d) => (
                      <pre
                        key={d.id}
                        className="rounded-md border border-border bg-zinc-950 p-3 font-mono text-[11px] overflow-x-auto max-h-40"
                      >
                        {`// Language: ${d.language} (v${d.version})\n${d.sourceCode}`}
                      </pre>
                    ))
                  )}
                </div>

                {/* Violation Timeline */}
                <div className="space-y-2">
                  <h4 className="font-semibold">Violation & Incident Timeline</h4>
                  {selected.violations.length === 0 ? (
                    <p className="text-muted-foreground">No incidents recorded.</p>
                  ) : (
                    <div className="space-y-2">
                      {selected.violations.map((v) => (
                        <div
                          key={v.id}
                          className="flex items-center justify-between rounded-md border border-border p-2.5"
                        >
                          <div>
                            <div className="flex items-center gap-2">
                              <Badge variant={v.severity === "HIGH" ? "destructive" : "warning"}>
                                {v.eventType}
                              </Badge>
                              <span className="text-muted-foreground">
                                {formatDateTime(v.occurredAt)}
                              </span>
                            </div>
                          </div>
                          <div className="flex items-center gap-1.5">
                            <Badge variant="outline">{v.reviewStatus}</Badge>
                            {v.reviewStatus === "PENDING" && (
                              <Button
                                size="sm"
                                variant="ghost"
                                className="h-7 text-xs"
                                onClick={() =>
                                  intervene(
                                    selected.attempt.id,
                                    {
                                      action: "REVIEW_VIOLATION",
                                      violationId: v.id,
                                      reviewStatus: "DISMISSED",
                                      notes: "Reviewed in control room",
                                    },
                                    "Incident marked dismissed"
                                  )
                                }
                              >
                                <CheckCircle2 className="h-3.5 w-3.5" />
                                Dismiss
                              </Button>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
