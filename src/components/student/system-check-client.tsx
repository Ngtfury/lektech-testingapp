"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  CheckCircle2,
  XCircle,
  Camera,
  Monitor,
  Wifi,
  ShieldCheck,
  Maximize2,
  Loader2,
  AlertTriangle,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/controls";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { analyzeVideoFrame } from "@/lib/client/use-webcam-recorder";

interface CheckItem {
  id: string;
  label: string;
  status: "checking" | "pass" | "fail";
  detail: string;
}

export function SystemCheckClient({
  examId,
  examTitle,
  cameraRequired,
  fullscreenRequired,
  retentionDays,
  demoMode,
}: {
  examId: string;
  examTitle: string;
  cameraRequired: boolean;
  fullscreenRequired: boolean;
  retentionDays: number;
  demoMode: boolean;
}) {
  const router = useRouter();
  const videoRef = React.useRef<HTMLVideoElement | null>(null);
  const streamRef = React.useRef<MediaStream | null>(null);

  const [checks, setChecks] = React.useState<CheckItem[]>([
    { id: "browser", label: "Supported Browser & Desktop Viewport", status: "checking", detail: "Checking..." },
    { id: "secure", label: "Secure Context (HTTPS / Localhost)", status: "checking", detail: "Checking..." },
    { id: "fullscreen", label: "Fullscreen API Compatibility", status: "checking", detail: "Checking..." },
    { id: "network", label: "Network & Server Connectivity", status: "checking", detail: "Checking..." },
    { id: "camera", label: "Camera Availability & Preview", status: "checking", detail: "Requesting..." },
    { id: "services", label: "Recording Storage & Execution Readiness", status: "checking", detail: "Checking..." },
  ]);

  const [ackRules, setAckRules] = React.useState(false);
  const [ackRecording, setAckRecording] = React.useState(false);
  const [starting, setStarting] = React.useState(false);
  const [hasCameraStream, setHasCameraStream] = React.useState(false);

  const updateCheck = React.useCallback(
    (id: string, status: "pass" | "fail", detail: string) => {
      setChecks((prev) =>
        prev.map((item) => (item.id === id ? { ...item, status, detail } : item))
      );
    },
    []
  );

  React.useEffect(() => {
    let cancelled = false;

    async function runChecks() {
      // 1. Desktop screen size & browser check
      const width = window.innerWidth;
      const isDesktop = width >= 1024;
      updateCheck(
        "browser",
        isDesktop ? "pass" : "fail",
        isDesktop
          ? `Desktop viewport verified (${width}px)`
          : `Viewport too small (${width}px). Minimum 1024px desktop/laptop required.`
      );

      // 2. Secure context
      const isSecure = window.isSecureContext;
      updateCheck(
        "secure",
        isSecure ? "pass" : "fail",
        isSecure ? "Secure context verified" : "HTTPS is required for camera and proctoring APIs."
      );

      // 3. Fullscreen API
      const fsOk = !fullscreenRequired || Boolean(document.documentElement.requestFullscreen);
      updateCheck(
        "fullscreen",
        fsOk ? "pass" : "fail",
        fsOk ? "Fullscreen API supported" : "Fullscreen API unavailable in this browser."
      );

      // 4 & 6. Network + Services health
      try {
        const res = await fetch("/api/health", { cache: "no-store" });
        await res.json();
        if (!cancelled) {
          updateCheck("network", res.ok ? "pass" : "fail", res.ok ? "Connected to CodeSentinel API" : "API unreachable");
          const recReady = typeof MediaRecorder !== "undefined";
          updateCheck(
            "services",
            recReady ? "pass" : "fail",
            recReady
              ? "Recording-only capture (no live streaming) & Judge0 CE ready"
              : "Browser MediaRecorder API unavailable"
          );
        }
      } catch {
        if (!cancelled) {
          updateCheck("network", "fail", "Failed to reach server");
          updateCheck("services", "fail", "Media service unreachable");
        }
      }

      // 5. Camera check
      if (!cameraRequired) {
        updateCheck("camera", "pass", "Camera not required for this examination");
      } else if (navigator.mediaDevices?.getUserMedia) {
        try {
          const stream = await navigator.mediaDevices.getUserMedia({
            video: { width: { ideal: 640 }, height: { ideal: 480 }, frameRate: { ideal: 15 } },
            audio: false,
          });
          if (cancelled) {
            stream.getTracks().forEach((t) => t.stop());
            return;
          }
          streamRef.current = stream;
          setHasCameraStream(true);
          if (videoRef.current) {
            videoRef.current.srcObject = stream;
          }

          // Verify actual video frames (detect hardware privacy switch / shutter / static icon)
          if (demoMode) {
            updateCheck("camera", "pass", "Camera active (Demo Mode)");
          } else {
            const checkVid = document.createElement("video");
            checkVid.srcObject = stream;
            checkVid.muted = true;
            checkVid.playsInline = true;
            await checkVid.play().catch(() => {});

            const c = document.createElement("canvas");
            c.width = 64;
            c.height = 48;
            const ctx = c.getContext("2d", { willReadFrequently: true });

            await new Promise((r) => setTimeout(r, 700));
            const f1 = ctx ? analyzeVideoFrame(ctx, checkVid, 64, 48, null) : null;
            await new Promise((r) => setTimeout(r, 700));
            const f2 =
              ctx && f1 ? analyzeVideoFrame(ctx, checkVid, 64, 48, f1.frameData) : null;
            checkVid.srcObject = null;

            if (f2 && !f2.ok) {
              updateCheck(
                "camera",
                "fail",
                f2.reason ?? "Camera shutter is closed or external camera switch is OFF."
              );
            } else {
              updateCheck("camera", "pass", "Camera live & visible (640×480, audio disabled)");
            }
          }
        } catch {
          if (!cancelled) {
            // In automated headless demo tests without physical webcam, allow demoMode fallback with explicit label
            if (demoMode) {
              updateCheck(
                "camera",
                "pass",
                "No hardware camera detected — Demo Mode virtual preview active"
              );
            } else {
              updateCheck(
                "camera",
                "fail",
                "Camera permission denied or no webcam found. Please grant camera access."
              );
            }
          }
        }
      } else {
        updateCheck(
          "camera",
          demoMode ? "pass" : "fail",
          demoMode ? "Demo Mode virtual camera active" : "MediaDevices API unavailable"
        );
      }
    }

    runChecks();

    return () => {
      cancelled = true;
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
      }
    };
  }, [cameraRequired, fullscreenRequired, demoMode, updateCheck]);

  const allPassed = checks.every((c) => c.status === "pass");

  async function handleStartExam() {
    if (!allPassed || !ackRules || !ackRecording) return;
    setStarting(true);

    try {
      // Request fullscreen via genuine user interaction
      if (fullscreenRequired && document.documentElement.requestFullscreen) {
        try {
          await document.documentElement.requestFullscreen();
        } catch {
          // Continue if headless/restricted, workspace will enforce fullscreen banner
        }
      }

      const sessionId =
        typeof crypto !== "undefined" && crypto.randomUUID
          ? crypto.randomUUID()
          : `sess-${Date.now()}`;

      const res = await fetch(`/api/student/exams/${examId}/start`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          acknowledgedRules: true,
          acknowledgedRecording: true,
          sessionId,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error ?? "Unable to start examination");
        return;
      }

      sessionStorage.setItem(`cs_session_${data.attempt.id}`, sessionId);
      router.push(`/student/exams/${examId}/attempt`);
    } catch {
      toast.error("Network error while starting examination.");
    } finally {
      setStarting(false);
    }
  }

  return (
    <div className="mx-auto max-w-5xl px-4 sm:px-6 py-8 space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Pre-Examination System Check</h1>
          <p className="text-sm text-muted-foreground">{examTitle}</p>
        </div>
        {demoMode && (
          <Badge variant="warning" className="font-mono text-xs">
            DEMO MODE
          </Badge>
        )}
      </div>

      <div className="grid gap-6 lg:grid-cols-5">
        {/* Left: System Diagnostics */}
        <Card className="lg:col-span-3">
          <CardHeader>
            <CardTitle className="text-base">Environment Diagnostics</CardTitle>
            <CardDescription>
              All required checks must pass before you can enter the examination workspace.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {checks.map((item) => (
              <div
                key={item.id}
                className="flex items-start justify-between gap-3 rounded-md border border-border p-3 text-sm"
              >
                <div className="flex items-start gap-2.5">
                  {item.id === "browser" && <Monitor className="h-4 w-4 mt-0.5 text-muted-foreground" />}
                  {item.id === "secure" && <ShieldCheck className="h-4 w-4 mt-0.5 text-muted-foreground" />}
                  {item.id === "fullscreen" && <Maximize2 className="h-4 w-4 mt-0.5 text-muted-foreground" />}
                  {item.id === "network" && <Wifi className="h-4 w-4 mt-0.5 text-muted-foreground" />}
                  {item.id === "camera" && <Camera className="h-4 w-4 mt-0.5 text-muted-foreground" />}
                  {item.id === "services" && <ShieldCheck className="h-4 w-4 mt-0.5 text-muted-foreground" />}
                  <div>
                    <p className="font-medium leading-none">{item.label}</p>
                    <p className="text-xs text-muted-foreground mt-1">{item.detail}</p>
                  </div>
                </div>
                {item.status === "checking" && (
                  <Loader2 className="h-4 w-4 animate-spin text-muted-foreground shrink-0" />
                )}
                {item.status === "pass" && (
                  <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />
                )}
                {item.status === "fail" && (
                  <XCircle className="h-4 w-4 text-red-400 shrink-0" />
                )}
              </div>
            ))}
          </CardContent>
        </Card>

        {/* Right: Camera Preview & Privacy Notice */}
        <div className="lg:col-span-2 space-y-6">
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base">Camera Preview</CardTitle>
              <CardDescription className="text-xs">
                Video only (640×480 @ 15fps). Microphone audio is disabled.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="aspect-video w-full overflow-hidden rounded-md border border-border bg-zinc-950 flex items-center justify-center relative">
                <video
                  ref={videoRef}
                  autoPlay
                  muted
                  playsInline
                  className="h-full w-full object-cover"
                />
                {!hasCameraStream && (
                  <span className="absolute text-xs text-muted-foreground font-mono">
                    {demoMode ? "Demo Virtual Camera Active" : "Waiting for camera..."}
                  </span>
                )}
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base">Privacy & Recording Notice</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 text-xs text-muted-foreground">
              <p>
                During this examination, your webcam stream (without audio), fullscreen state, window focus events, and code submissions are recorded for academic integrity verification.
              </p>
              <p>
                Recordings are stored privately, accessible only to authorized institution proctors and examiners, and automatically deleted after <strong>{retentionDays} days</strong> unless preserved for an active review.
              </p>

              <div className="space-y-2.5 pt-2 text-foreground">
                <div className="flex items-start gap-2">
                  <Checkbox
                    id="ack-rules"
                    checked={ackRules}
                    onCheckedChange={(v) => setAckRules(Boolean(v))}
                  />
                  <Label htmlFor="ack-rules" className="text-xs leading-snug cursor-pointer">
                    I have read and agree to abide by the examination rules and fullscreen policy.
                  </Label>
                </div>
                <div className="flex items-start gap-2">
                  <Checkbox
                    id="ack-recording"
                    checked={ackRecording}
                    onCheckedChange={(v) => setAckRecording(Boolean(v))}
                  />
                  <Label htmlFor="ack-recording" className="text-xs leading-snug cursor-pointer">
                    I acknowledge webcam monitoring and server-side recording for this examination.
                  </Label>
                </div>
              </div>

              {!allPassed && (
                <div className="space-y-2 pt-1">
                  <div className="flex items-center gap-2 text-amber-400">
                    <AlertTriangle className="h-4 w-4 shrink-0" />
                    <span>Resolve failed checks above to enable examination start.</span>
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="w-full"
                    onClick={() => window.location.reload()}
                  >
                    Re-check Camera &amp; Environment
                  </Button>
                </div>
              )}

              <Button
                className="w-full mt-2"
                size="lg"
                disabled={!allPassed || !ackRules || !ackRecording || starting}
                onClick={handleStartExam}
              >
                {starting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Initializing Secure Workspace...
                  </>
                ) : (
                  "Start Examination"
                )}
              </Button>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
