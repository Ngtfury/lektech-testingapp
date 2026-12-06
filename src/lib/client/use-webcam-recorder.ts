"use client";

import * as React from "react";

const INTERVAL_MS = 30_000; // 30-second reliable recording chunks (trimmed >30 mins on server)
const SNAPSHOT_INTERVAL_MS = 2_500; // 2.5-second live stream preview for Admin Control Room
const VISIBILITY_CHECK_MS = 1_500;

export function analyzeVideoFrame(
  ctx: CanvasRenderingContext2D,
  video: HTMLVideoElement,
  width: number,
  height: number,
  prevFrameData: Uint8ClampedArray | null
): {
  ok: boolean;
  reason: string | null;
  frameData: Uint8ClampedArray | null;
  frozen: boolean;
} {
  if (video.readyState < 2 || video.videoWidth === 0 || video.videoHeight === 0) {
    return {
      ok: false,
      reason: "Camera feed is unavailable or not producing video frames.",
      frameData: null,
      frozen: true,
    };
  }

  ctx.drawImage(video, 0, 0, width, height);
  const data = ctx.getImageData(0, 0, width, height).data;
  const count = data.length / 4;

  let sum = 0;
  let sumSq = 0;
  let diffSum = 0;

  for (let i = 0; i < data.length; i += 4) {
    const luma = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
    sum += luma;
    sumSq += luma * luma;
    if (prevFrameData) {
      diffSum += Math.abs(luma - (0.299 * prevFrameData[i] + 0.587 * prevFrameData[i + 1] + 0.114 * prevFrameData[i + 2]));
    }
  }

  const mean = sum / count;
  const variance = sumSq / count - mean * mean;
  const avgDiff = prevFrameData ? diffSum / count : 999;

  // Pitch-black / covered lens or uniform solid color shutter
  if (mean < 15 || variance < 20) {
    return {
      ok: false,
      reason:
        "Camera is covered, switched off, or too dark. Please open your camera shutter/switch and ensure lighting.",
      frameData: new Uint8ClampedArray(data),
      frozen: false,
    };
  }

  // Static hardware "Camera Off" icon/slate (identical consecutive frames with zero sensor noise)
  const frozen = Boolean(prevFrameData && avgDiff < 0.35);
  return {
    ok: !frozen,
    reason: frozen
      ? "Camera hardware switch appears to be OFF (static/frozen image detected). Please enable your camera."
      : null,
    frameData: new Uint8ClampedArray(data),
    frozen,
  };
}

export function useWebcamRecorder(params: {
  attemptId: string;
  enabled: boolean;
  stream: MediaStream | null;
  onCameraVisibilityChange?: (visible: boolean, reason: string | null) => void;
}) {
  const { attemptId, enabled, stream, onCameraVisibilityChange } = params;
  const [recordingActive, setRecordingActive] = React.useState(false);
  const [cameraVisible, setCameraVisible] = React.useState(true);
  const [cameraIssue, setCameraIssue] = React.useState<string | null>(null);
  const sequenceRef = React.useRef(1);
  const startTimeRef = React.useRef<number>(0);
  const recorderRef = React.useRef<MediaRecorder | null>(null);
  const pendingUploadRef = React.useRef<Promise<void>>(Promise.resolve());

  const uploadChunk = React.useCallback(
    async (blob: Blob, sequence: number, startSec: number, endSec: number) => {
      if (blob.size === 0) return;
      const formData = new FormData();
      formData.append("file", blob, `segment-${String(sequence).padStart(3, "0")}.webm`);
      formData.append("sequence", String(sequence));
      formData.append("intervalStartSeconds", String(startSec));
      formData.append("intervalEndSeconds", String(endSec));

      try {
        await fetch(`/api/student/attempts/${attemptId}/recording`, {
          method: "POST",
          body: formData,
        });
      } catch {
        // Retry/network resilience handled by next interval
      }
    },
    [attemptId]
  );

  // 1. 3-minute video recording chunks
  React.useEffect(() => {
    if (!enabled || !stream || typeof MediaRecorder === "undefined") return;

    const mimeType = MediaRecorder.isTypeSupported("video/webm;codecs=vp8")
      ? "video/webm;codecs=vp8"
      : "video/webm";

    let recorder: MediaRecorder;
    try {
      recorder = new MediaRecorder(stream, {
        mimeType,
        videoBitsPerSecond: 400_000,
      });
    } catch {
      return;
    }

    startTimeRef.current = Date.now();
    recorderRef.current = recorder;
    recorder.onstart = () => setRecordingActive(true);
    recorder.onstop = () => setRecordingActive(false);

    recorder.ondataavailable = (event) => {
      if (event.data && event.data.size > 0) {
        const seq = sequenceRef.current++;
        const elapsed = Math.max(
          1,
          Math.round((Date.now() - startTimeRef.current) / 1000)
        );
        const startSec = Math.max(0, elapsed - 30);
        const p = uploadChunk(event.data, seq, startSec, elapsed);
        pendingUploadRef.current = pendingUploadRef.current.then(() => p);
      }
    };

    recorder.start(INTERVAL_MS);

    return () => {
      recorderRef.current = null;
      if (recorder.state !== "inactive") {
        recorder.stop();
      }
    };
  }, [enabled, stream, uploadChunk]);

  // 2. Live preview frame broadcast + hardware shutter / person-visibility detection
  React.useEffect(() => {
    if (!enabled) return;

    if (!stream) {
      const reason = "Camera is disabled or permission was revoked.";
      const id = setTimeout(() => {
        setCameraVisible(false);
        setCameraIssue(reason);
        onCameraVisibilityChange?.(false, reason);
      }, 0);
      return () => clearTimeout(id);
    }

    const video = document.createElement("video");
    video.srcObject = stream;
    video.muted = true;
    video.playsInline = true;
    video.play().catch(() => {});

    const previewCanvas = document.createElement("canvas");
    previewCanvas.width = 320;
    previewCanvas.height = 180;
    const previewCtx = previewCanvas.getContext("2d");

    const checkCanvas = document.createElement("canvas");
    checkCanvas.width = 64;
    checkCanvas.height = 48;
    const checkCtx = checkCanvas.getContext("2d", { willReadFrequently: true });

    let prevFrameData: Uint8ClampedArray | null = null;
    let consecutiveFrozen = 0;

    const checkTracksAndFrame = () => {
      const tracks = stream.getVideoTracks();
      const liveTrack = tracks.find(
        (t) => t.readyState === "live" && t.enabled && !t.muted
      );
      if (!liveTrack) {
        const reason = "Camera is disabled, muted, or disconnected.";
        setCameraVisible(false);
        setCameraIssue(reason);
        onCameraVisibilityChange?.(false, reason);
        return;
      }

      if (checkCtx) {
        const res = analyzeVideoFrame(
          checkCtx,
          video,
          checkCanvas.width,
          checkCanvas.height,
          prevFrameData
        );
        if (res.frameData) {
          prevFrameData = res.frameData;
        }

        if (res.frozen) {
          consecutiveFrozen += 1;
          if (consecutiveFrozen < 2) {
            return; // Wait for 2 consecutive static frames (~3s) before locking
          }
        } else {
          consecutiveFrozen = 0;
        }

        if (!res.ok) {
          setCameraVisible(false);
          setCameraIssue(res.reason);
          onCameraVisibilityChange?.(false, res.reason);
          return;
        }
      }

      setCameraVisible(true);
      setCameraIssue(null);
      onCameraVisibilityChange?.(true, null);
    };

    const tracks = stream.getVideoTracks();
    const handleTrackIssue = () => checkTracksAndFrame();
    tracks.forEach((t) => {
      t.addEventListener("ended", handleTrackIssue);
      t.addEventListener("mute", handleTrackIssue);
      t.addEventListener("unmute", handleTrackIssue);
    });
    navigator.mediaDevices?.addEventListener("devicechange", handleTrackIssue);

    const visTimer = setInterval(checkTracksAndFrame, VISIBILITY_CHECK_MS);
    const snapTimer = setInterval(() => {
      if (!previewCtx || video.readyState < 2) return;
      previewCtx.drawImage(video, 0, 0, previewCanvas.width, previewCanvas.height);
      const dataUrl = previewCanvas.toDataURL("image/jpeg", 0.55);
      fetch(`/api/student/attempts/${attemptId}/snapshot`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ dataUrl }),
      }).catch(() => {});
    }, SNAPSHOT_INTERVAL_MS);

    return () => {
      clearInterval(visTimer);
      clearInterval(snapTimer);
      tracks.forEach((t) => {
        t.removeEventListener("ended", handleTrackIssue);
        t.removeEventListener("mute", handleTrackIssue);
        t.removeEventListener("unmute", handleTrackIssue);
      });
      navigator.mediaDevices?.removeEventListener("devicechange", handleTrackIssue);
      video.srcObject = null;
    };
  }, [enabled, stream, attemptId, onCameraVisibilityChange]);

  const flushRecording = React.useCallback(async () => {
    const rec = recorderRef.current;
    if (rec && rec.state === "recording") {
      await new Promise<void>((resolve) => {
        const onStop = () => {
          rec.removeEventListener("stop", onStop);
          resolve();
        };
        rec.addEventListener("stop", onStop);
        rec.stop();
        setTimeout(resolve, 1500);
      });
    }
    await pendingUploadRef.current;
  }, []);

  return { recordingActive, cameraVisible, cameraIssue, flushRecording };
}
