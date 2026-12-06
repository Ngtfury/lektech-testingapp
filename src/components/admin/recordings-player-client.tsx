"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  Play,
  Pause,
  Download,
  ShieldAlert,
  Bookmark,
  AlertTriangle,
  VideoOff,
  Loader2,
  Trash2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { formatDateTime, formatDurationSeconds } from "@/lib/utils";
import type { RecordingSegment, ViolationEvent } from "@/types/domain";

export function RecordingsPlayerClient({
  studentName,
  registrationNumber,
  examTitle,
  segments,
  violations,
  demoMode,
}: {
  studentName: string;
  registrationNumber: string;
  examTitle: string;
  segments: RecordingSegment[];
  violations: ViolationEvent[];
  demoMode: boolean;
}) {
  const router = useRouter();
  const videoRef = React.useRef<HTMLVideoElement | null>(null);
  const [activeIdx, setActiveIdx] = React.useState(0);
  const [playing, setPlaying] = React.useState(false);
  const [loadingUrl, setLoadingUrl] = React.useState(false);
  const [playbackUrl, setPlaybackUrl] = React.useState<string | null>(null);
  const [speed, setSpeed] = React.useState(1);

  const activeSeg = segments[activeIdx];

  React.useEffect(() => {
    if (videoRef.current) {
      videoRef.current.playbackRate = speed;
    }
  }, [speed, playbackUrl]);

  async function loadAndPlay(seg: RecordingSegment) {
    if (seg.status !== "AVAILABLE") return;
    if (playing && playbackUrl && videoRef.current) {
      videoRef.current.pause();
      setPlaying(false);
      return;
    }

    if (playbackUrl && videoRef.current) {
      await videoRef.current.play().catch(() => {});
      setPlaying(true);
      return;
    }

    setLoadingUrl(true);
    try {
      const res = await fetch(`/api/admin/recordings/${seg.id}/playback`);
      const data = await res.json();
      if (!res.ok || !data.url) {
        toast.error(data.error ?? "Failed to load recording URL");
        return;
      }
      setPlaybackUrl(data.url);
      setPlaying(true);
    } catch {
      toast.error("Network error loading recording");
    } finally {
      setLoadingUrl(false);
    }
  }

  async function handleDownload(seg: RecordingSegment) {
    try {
      const res = await fetch(`/api/admin/recordings/${seg.id}/playback?download=true`);
      const data = await res.json();
      if (!res.ok || !data.url) {
        toast.error(data.error ?? "Cannot download segment");
        return;
      }
      const a = document.createElement("a");
      a.href = data.url;
      a.download = `recording-seg-${seg.segmentSequence}.webm`;
      a.target = "_blank";
      a.rel = "noopener noreferrer";
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      toast.success("Download started & logged to audit trail.");
    } catch {
      toast.error("Failed to download recording");
    }
  }

  async function togglePreserve(seg: RecordingSegment) {
    const res = await fetch(`/api/admin/recordings/${seg.id}/playback`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ preserved: !seg.preservedForReview }),
    });
    if (res.ok) {
      toast.success(
        seg.preservedForReview
          ? "Removed review preservation hold."
          : "Segment preserved for active review (exempt from auto-deletion)."
      );
      router.refresh();
    }
  }

  async function handleDeleteSegment(seg: RecordingSegment) {
    if (!window.confirm(`Delete recording segment #${seg.segmentSequence} permanently?`)) {
      return;
    }
    const res = await fetch(`/api/admin/recordings/${seg.id}/playback`, {
      method: "DELETE",
    });
    if (res.ok) {
      toast.success(`Segment #${seg.segmentSequence} deleted.`);
      setPlaybackUrl(null);
      setActiveIdx(0);
      router.refresh();
    } else {
      const d = await res.json().catch(() => ({}));
      toast.error(d.error ?? "Failed to delete recording");
    }
  }

  return (
    <div className="space-y-6 max-w-6xl mx-auto">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">
            Server-Side Recording Playback
          </h1>
          <p className="text-sm text-muted-foreground">
            {studentName} ({registrationNumber}) • {examTitle}
          </p>
        </div>
        <Badge variant="outline" className="font-mono text-xs">
          {segments.length} Saved Intervals
        </Badge>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader className="pb-3 flex flex-row items-center justify-between">
            <div>
              <CardTitle className="text-base">
                {activeSeg
                  ? `Segment #${activeSeg.segmentSequence} (${formatDurationSeconds(activeSeg.intervalStartSeconds)} — ${formatDurationSeconds(activeSeg.intervalEndSeconds)})`
                  : "No Recordings Found"}
              </CardTitle>
              <CardDescription className="text-xs font-mono">
                {activeSeg ? formatDateTime(activeSeg.startedAt) : "Recordings appear after student segments upload"}
              </CardDescription>
            </div>
            {activeSeg && (
              <Badge
                variant={activeSeg.status === "AVAILABLE" ? "success" : "destructive"}
              >
                {activeSeg.status}
              </Badge>
            )}
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="aspect-video rounded-lg border border-border bg-zinc-950 flex flex-col items-center justify-center overflow-hidden relative">
              {!activeSeg ? (
                <p className="text-xs text-muted-foreground">No recording segments available for this attempt.</p>
              ) : activeSeg.status === "MISSING" ? (
                <div className="space-y-2 text-amber-400 p-6 text-center">
                  <VideoOff className="h-10 w-10 mx-auto" />
                  <p className="text-sm font-medium">Recording Interval Missing</p>
                  <p className="text-xs text-muted-foreground max-w-md">
                    This interval was not received (e.g. camera disconnection).
                  </p>
                </div>
              ) : playbackUrl ? (
                <video
                  ref={videoRef}
                  src={playbackUrl}
                  controls
                  autoPlay
                  playsInline
                  onPlay={() => setPlaying(true)}
                  onPause={() => setPlaying(false)}
                  className="h-full w-full object-contain bg-black"
                />
              ) : (
                <div className="space-y-2 p-6 text-center">
                  <div className="flex items-center justify-center gap-2 text-emerald-400 font-mono text-xs">
                    <span className="h-2 w-2 rounded-full bg-emerald-400" />
                    {demoMode ? "DEMO RECORDING SEGMENT" : "PRIVATE R2 / SUPABASE STREAM"}
                  </div>
                  <p className="text-xs text-muted-foreground font-mono break-all max-w-md">
                    {activeSeg.storageKey}
                  </p>
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={loadingUrl}
                    onClick={() => loadAndPlay(activeSeg)}
                  >
                    {loadingUrl ? <Loader2 className="h-4 w-4 animate-spin" /> : <Play className="h-4 w-4" />}
                    Load &amp; Play Video
                  </Button>
                </div>
              )}
            </div>

            {activeSeg && (
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={activeSeg.status !== "AVAILABLE" || loadingUrl}
                    onClick={() => loadAndPlay(activeSeg)}
                  >
                    {playing ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
                    {playing ? "Pause" : "Play"}
                  </Button>
                  {[1, 1.5, 2].map((s) => (
                    <Button
                      key={s}
                      size="sm"
                      variant={speed === s ? "default" : "ghost"}
                      className="font-mono text-xs"
                      onClick={() => setSpeed(s)}
                    >
                      {s}x
                    </Button>
                  ))}
                </div>

                <div className="flex items-center gap-2">
                  <Button
                    size="sm"
                    variant={activeSeg.preservedForReview ? "warning" : "outline"}
                    onClick={() => togglePreserve(activeSeg)}
                  >
                    <Bookmark className="h-3.5 w-3.5" />
                    {activeSeg.preservedForReview ? "Preserved" : "Preserve"}
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={activeSeg.status !== "AVAILABLE"}
                    onClick={() => handleDownload(activeSeg)}
                  >
                    <Download className="h-3.5 w-3.5" />
                    Download
                  </Button>
                  <Button
                    size="sm"
                    variant="destructive"
                    onClick={() => handleDeleteSegment(activeSeg)}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Delete
                  </Button>
                </div>
              </div>
            )}

            {segments.length > 0 && (
              <div className="space-y-2 pt-2">
                <p className="text-xs font-medium text-muted-foreground">
                  Three-Minute Interval Timeline (Max 30 mins retained)
                </p>
                <div className="grid grid-cols-5 sm:grid-cols-10 gap-1.5">
                  {segments.map((seg, idx) => {
                    const selected = idx === activeIdx;
                    const missing = seg.status === "MISSING";
                    return (
                      <button
                        key={seg.id}
                        type="button"
                        onClick={() => {
                          setActiveIdx(idx);
                          setPlaybackUrl(null);
                          setPlaying(false);
                        }}
                        className={`rounded border p-1.5 text-center font-mono text-[10px] transition-colors cursor-pointer ${
                          selected
                            ? "border-primary bg-primary/20 text-primary font-bold"
                            : missing
                            ? "border-amber-500/40 bg-amber-500/10 text-amber-400"
                            : "border-border bg-muted/40 hover:bg-accent"
                        }`}
                      >
                        #{seg.segmentSequence}
                        <span className="block text-[9px] text-muted-foreground">
                          {Math.floor(seg.intervalStartSeconds / 60)}m
                        </span>
                      </button>
                    );
                  })}
                </div>
                {activeSeg && (
                  <p className="text-[11px] text-muted-foreground">
                    Retention expiry: {formatDateTime(activeSeg.retentionExpiresAt)}
                  </p>
                )}
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base flex items-center gap-2">
              <ShieldAlert className="h-4 w-4 text-amber-400" />
              Violation Markers
            </CardTitle>
            <CardDescription>Events recorded during this attempt</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2.5 text-xs">
            {violations.length === 0 ? (
              <p className="text-muted-foreground">No violation markers recorded.</p>
            ) : (
              violations.map((v) => (
                <div key={v.id} className="rounded-md border border-border p-3 space-y-1">
                  <div className="flex items-center justify-between">
                    <Badge variant={v.severity === "HIGH" ? "destructive" : "warning"}>
                      <AlertTriangle className="h-3 w-3 mr-1" />
                      {v.eventType}
                    </Badge>
                    <span className="text-muted-foreground font-mono">
                      {v.durationSeconds ? `${v.durationSeconds}s` : ""}
                    </span>
                  </div>
                  <p className="text-muted-foreground">{formatDateTime(v.occurredAt)}</p>
                  <p className="text-[11px]">Status: {v.reviewStatus}</p>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
