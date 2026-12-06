"use client";

import * as React from "react";

export interface ProctoringState {
  isFullscreen: boolean;
  isLocked: boolean;
  warningDeadlineAt: string | null;
  warningRemainingSeconds: number;
  violationCount: number;
  networkOnline: boolean;
  finalizedReason: string | null;
}

export function useProctoringEngine(params: {
  attemptId: string;
  enabled: boolean;
  fullscreenRequired: boolean;
  initialWarningDeadlineAt: string | null;
  initialViolationCount: number;
  onBeforeLock?: () => void;
  onFinalized?: (reason: string) => void;
}) {
  const {
    attemptId,
    enabled,
    fullscreenRequired,
    initialWarningDeadlineAt,
    initialViolationCount,
    onBeforeLock,
    onFinalized,
  } = params;

  const [state, setState] = React.useState<ProctoringState>({
    isFullscreen: typeof document !== "undefined" ? Boolean(document.fullscreenElement) : true,
    isLocked: Boolean(initialWarningDeadlineAt),
    warningDeadlineAt: initialWarningDeadlineAt,
    warningRemainingSeconds: 0,
    violationCount: initialViolationCount,
    networkOnline: typeof navigator !== "undefined" ? navigator.onLine : true,
    finalizedReason: null,
  });

  const lastIncidentTimeRef = React.useRef<number>(0);
  const currentDedupeKeyRef = React.useRef<string>("");

  const reportViolation = React.useCallback(
    async (
      eventType:
        | "TAB_HIDDEN"
        | "FULLSCREEN_EXITED"
        | "WINDOW_BLUR"
        | "RESTRICTED_PASTE"
        | "CAMERA_INTERRUPTED"
        | "NETWORK_INTERRUPTED"
    ) => {
      if (!enabled) return;

      const isScreenSwitch =
        eventType === "TAB_HIDDEN" ||
        eventType === "FULLSCREEN_EXITED" ||
        eventType === "WINDOW_BLUR";

      const now = Date.now();
      if (isScreenSwitch) {
        // Deduplicate related blur/visibility/fullscreen events within 1500ms
        if (now - lastIncidentTimeRef.current < 1500 && currentDedupeKeyRef.current) {
          return;
        }
        lastIncidentTimeRef.current = now;
        currentDedupeKeyRef.current = `inc-${Math.floor(now / 1500)}`;
        onBeforeLock?.();
      }

      try {
        const res = await fetch(`/api/student/attempts/${attemptId}/violation`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "REPORT",
            eventType,
            dedupeKey: isScreenSwitch ? currentDedupeKeyRef.current : undefined,
            clientTimestamp: new Date().toISOString(),
          }),
        });

        const data = await res.json();
        if (data.finalized) {
          setState((prev) => ({
            ...prev,
            isLocked: true,
            finalizedReason: data.submissionReason ?? "SECURITY_WARNING_EXPIRED",
          }));
          onFinalized?.(data.submissionReason ?? "SECURITY_WARNING_EXPIRED");
          return;
        }

        if (data.warningDeadlineAt) {
          setState((prev) => ({
            ...prev,
            isLocked: true,
            warningDeadlineAt: data.warningDeadlineAt,
            warningRemainingSeconds: Math.max(
              0,
              Math.ceil((new Date(data.warningDeadlineAt).getTime() - Date.now()) / 1000)
            ),
            violationCount: data.violationCount ?? prev.violationCount,
          }));
        }
      } catch {
        // Network error handled separately by network status
      }
    },
    [attemptId, enabled, onBeforeLock, onFinalized]
  );

  const restoreFullscreenAndResume = React.useCallback(async () => {
    if (fullscreenRequired && document.documentElement.requestFullscreen) {
      try {
        if (!document.fullscreenElement) {
          await document.documentElement.requestFullscreen();
        }
      } catch {
        return false;
      }
    }

    const isVisible = document.visibilityState === "visible";
    const isFocused = document.hasFocus();
    const isFs = !fullscreenRequired || Boolean(document.fullscreenElement);

    if (!isVisible || !isFocused || !isFs) {
      return false;
    }

    const res = await fetch(`/api/student/attempts/${attemptId}/violation`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "RESOLVE_WARNING" }),
    });
    const data = await res.json();
    if (data.finalized) {
      setState((prev) => ({
        ...prev,
        isLocked: true,
        finalizedReason: data.submissionReason ?? "SECURITY_WARNING_EXPIRED",
      }));
      onFinalized?.(data.submissionReason ?? "SECURITY_WARNING_EXPIRED");
      return false;
    }

    setState((prev) => ({
      ...prev,
      isFullscreen: true,
      isLocked: false,
      warningDeadlineAt: null,
      warningRemainingSeconds: 0,
    }));
    return true;
  }, [attemptId, fullscreenRequired, onFinalized]);

  // Event listeners for fullscreen, visibility, blur, and network
  React.useEffect(() => {
    if (!enabled) return;

    const handleVisibility = () => {
      if (document.visibilityState === "hidden") {
        reportViolation("TAB_HIDDEN");
      }
    };

    const handleBlur = () => {
      if (document.visibilityState === "hidden" || !document.hasFocus()) {
        reportViolation("WINDOW_BLUR");
      }
    };

    const handleFullscreenChange = () => {
      const fs = Boolean(document.fullscreenElement);
      setState((prev) => ({ ...prev, isFullscreen: fs }));
      if (fullscreenRequired && !fs) {
        reportViolation("FULLSCREEN_EXITED");
      }
    };

    const handleOnline = () =>
      setState((prev) => ({ ...prev, networkOnline: true }));
    const handleOffline = () => {
      setState((prev) => ({ ...prev, networkOnline: false }));
      reportViolation("NETWORK_INTERRUPTED");
    };

    document.addEventListener("visibilitychange", handleVisibility);
    window.addEventListener("blur", handleBlur);
    document.addEventListener("fullscreenchange", handleFullscreenChange);
    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);

    return () => {
      document.removeEventListener("visibilitychange", handleVisibility);
      window.removeEventListener("blur", handleBlur);
      document.removeEventListener("fullscreenchange", handleFullscreenChange);
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
    };
  }, [enabled, fullscreenRequired, reportViolation]);

  // Accurate deadline countdown using server warningDeadlineAt (immune to setInterval throttling)
  React.useEffect(() => {
    if (!state.warningDeadlineAt) return;
    const deadlineMs = new Date(state.warningDeadlineAt).getTime();

    const tick = () => {
      const rem = Math.max(0, Math.ceil((deadlineMs - Date.now()) / 1000));
      setState((prev) => ({ ...prev, warningRemainingSeconds: rem }));
      if (rem <= 0) {
        // Trigger server-side deadline reconciliation
        fetch(`/api/student/attempts/${attemptId}/violation`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "RESOLVE_WARNING" }),
        })
          .then((r) => r.json())
          .then((d) => {
            if (d.finalized) {
              onFinalized?.(d.submissionReason ?? "SECURITY_WARNING_EXPIRED");
            }
          })
          .catch(() => {});
      }
    };

    tick();
    const interval = setInterval(tick, 250);
    return () => clearInterval(interval);
  }, [attemptId, state.warningDeadlineAt, onFinalized]);

  return {
    ...state,
    reportViolation,
    restoreFullscreenAndResume,
  };
}
