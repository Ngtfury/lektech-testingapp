"use client";

import * as React from "react";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  Play,
  Send,
  RotateCcw,
  Flag,
  Camera,
  Wifi,
  WifiOff,
  Clock,
  ShieldAlert,
  ShieldCheck,
  CheckCircle2,
  AlertTriangle,
  GripHorizontal,
  Loader2,
  Minus,
  Plus,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { BrandLogo } from "@/components/brand-logo";
import { formatDurationSeconds } from "@/lib/utils";
import { saveLocalDraft, getLocalDraft } from "@/lib/client/indexeddb-drafts";
import { useProctoringEngine } from "@/lib/client/use-proctoring-engine";
import { useWebcamRecorder } from "@/lib/client/use-webcam-recorder";
import type {
  CodeDraft,
  CodeSubmission,
  Exam,
  ExamAttempt,
  Question,
  QuestionProgressStatus,
  SessionUser,
  SupportedLanguage,
} from "@/types/domain";

const MonacoEditor = dynamic(() => import("@monaco-editor/react"), {
  ssr: false,
  loading: () => (
    <div className="flex h-full items-center justify-center bg-zinc-950 text-xs text-muted-foreground">
      Loading code editor...
    </div>
  ),
});

const MONACO_LANG_MAP: Record<SupportedLanguage, string> = {
  c: "c",
  cpp: "cpp",
  python3: "python",
  java: "java",
  javascript: "javascript",
};

interface PublicRunResult {
  testCaseId: string;
  input: string;
  expectedOutput: string;
  actualOutput: string | null;
  stderr: string | null;
  compileOutput: string | null;
  verdict: string;
  executionTimeMs: number | null;
  memoryKb: number | null;
  isDemoSimulation?: boolean;
}

export function ExamWorkspace({
  user,
  exam,
  attempt: initialAttempt,
  questions,
  initialDrafts,
  initialSubmissions,
  demoMode,
}: {
  user: SessionUser;
  exam: Exam;
  attempt: ExamAttempt;
  questions: Question[];
  initialDrafts: CodeDraft[];
  initialSubmissions: CodeSubmission[];
  demoMode: boolean;
}) {
  const router = useRouter();
  const [currentQIndex, setCurrentQIndex] = React.useState(0);
  const currentQuestion = questions[currentQIndex];

  const [language, setLanguage] = React.useState<SupportedLanguage>(
    exam.allowedLanguages[0] ?? "python3"
  );
  const [fontSize, setFontSize] = React.useState(14);
  const [codeByKey, setCodeByKey] = React.useState<Record<string, string>>(() => {
    const map: Record<string, string> = {};
    for (const q of questions) {
      for (const lang of exam.allowedLanguages) {
        const draft = initialDrafts.find(
          (d) => d.questionId === q.id && d.language === lang
        );
        map[`${q.id}:${lang}`] = draft?.sourceCode ?? q.starterTemplates[lang] ?? "";
      }
    }
    return map;
  });

  const [draftVersionByKey, setDraftVersionByKey] = React.useState<Record<string, number>>(() => {
    const map: Record<string, number> = {};
    for (const d of initialDrafts) {
      map[`${d.questionId}:${d.language}`] = d.version;
    }
    return map;
  });

  const [visitedIds, setVisitedIds] = React.useState<Set<string>>(
    () => new Set(questions[0] ? [questions[0].id] : [])
  );
  const [markedIds, setMarkedIds] = React.useState<Set<string>>(
    () => new Set(initialAttempt.markedForReviewIds)
  );
  const [submissions, setSubmissions] = React.useState<CodeSubmission[]>(initialSubmissions);

  const [autosaveStatus, setAutosaveStatus] = React.useState<
    "Saved" | "Saving..." | "Offline draft" | "Save failed"
  >("Saved");
  const lastSavedCodeRef = React.useRef<Record<string, string>>({ ...codeByKey });

  const [remainingSeconds, setRemainingSeconds] = React.useState<number>(() => {
    if (!initialAttempt.deadlineAt) return exam.durationMinutes * 60;
    return Math.max(
      0,
      Math.floor((new Date(initialAttempt.deadlineAt).getTime() - Date.now()) / 1000)
    );
  });

  // Console / Execution state
  const [consoleTab, setConsoleTab] = React.useState("public");
  const [customInput, setCustomInput] = React.useState("");
  const [running, setRunning] = React.useState(false);
  const [submitting, setSubmitting] = React.useState(false);
  const [publicResults, setPublicResults] = React.useState<PublicRunResult[] | null>(null);
  const [customOutput, setCustomOutput] = React.useState<{
    stdout?: string | null;
    stderr?: string | null;
    compileOutput?: string | null;
    verdict?: string;
    executionTimeMs?: number | null;
    memoryKb?: number | null;
  } | null>(null);

  // Modals
  const [confirmResetOpen, setConfirmResetOpen] = React.useState(false);
  const [confirmFinishOpen, setConfirmFinishOpen] = React.useState(false);
  const [finishing, setFinishing] = React.useState(false);

  // Movable webcam preview & recording-only capture
  const videoRef = React.useRef<HTMLVideoElement | null>(null);
  const [camPos, setCamPos] = React.useState({ x: 24, y: 80 });
  const dragStartRef = React.useRef<{ mx: number; my: number; x: number; y: number } | null>(null);
  const [cameraActive, setCameraActive] = React.useState(false);
  const [mediaStream, setMediaStream] = React.useState<MediaStream | null>(null);
  const [cameraBlockedReason, setCameraBlockedReason] = React.useState<string | null>(null);

  // MCQ selected option state per questionId
  const [selectedMcqByQ, setSelectedMcqByQ] = React.useState<Record<string, number | null>>(() => {
    const map: Record<string, number | null> = {};
    for (const d of initialDrafts) {
      if (d.selectedOptionIndex !== null && d.selectedOptionIndex !== undefined) {
        map[d.questionId] = d.selectedOptionIndex;
      }
    }
    return map;
  });

  const handleCameraVisibilityChange = React.useCallback(
    (visible: boolean, reason: string | null) => {
      if (!demoMode) {
        setCameraBlockedReason(visible ? null : reason);
      } else if (mediaStream && !visible) {
        setCameraBlockedReason(reason);
      } else if (visible) {
        setCameraBlockedReason(null);
      }
    },
    [demoMode, mediaStream]
  );

  const { flushRecording } = useWebcamRecorder({
    attemptId: initialAttempt.id,
    enabled: exam.proctoringRequired && exam.cameraRequired,
    stream: mediaStream,
    onCameraVisibilityChange: handleCameraVisibilityChange,
  });

  const activeKey = `${currentQuestion.id}:${language}`;
  const currentCode = codeByKey[activeKey] ?? "";

  const handleFinalizedRedirect = React.useCallback(
    (reason: string) => {
      toast.error(`Examination finalized: ${reason}`);
      if (document.fullscreenElement) {
        document.exitFullscreen().catch(() => {});
      }
      router.push(`/student/exams/${exam.id}/completed`);
    },
    [exam.id, router]
  );

  const saveDraftToServer = React.useCallback(
    async (qId: string, lang: SupportedLanguage, code: string) => {
      const key = `${qId}:${lang}`;
      if (lastSavedCodeRef.current[key] === code) return;

      await saveLocalDraft({
        key: `${initialAttempt.id}:${key}`,
        sourceCode: code,
        version: draftVersionByKey[key] ?? 0,
        updatedAt: new Date().toISOString(),
      });

      if (!navigator.onLine) {
        setAutosaveStatus("Offline draft");
        return;
      }

      setAutosaveStatus("Saving...");
      try {
        const res = await fetch(`/api/student/attempts/${initialAttempt.id}/autosave`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            questionId: qId,
            language: lang,
            sourceCode: code,
            expectedVersion: draftVersionByKey[key] ?? 0,
          }),
        });
        if (res.ok) {
          const data = await res.json();
          lastSavedCodeRef.current[key] = code;
          setDraftVersionByKey((prev) => ({ ...prev, [key]: data.version }));
          setAutosaveStatus("Saved");
        } else if (res.status === 403) {
          handleFinalizedRedirect("DEADLINE_EXPIRED");
        } else {
          setAutosaveStatus("Save failed");
        }
      } catch {
        setAutosaveStatus("Offline draft");
      }
    },
    [initialAttempt.id, draftVersionByKey, handleFinalizedRedirect]
  );

  const proctoring = useProctoringEngine({
    attemptId: initialAttempt.id,
    enabled: exam.proctoringRequired,
    fullscreenRequired: exam.fullscreenRequired,
    initialWarningDeadlineAt: initialAttempt.warningDeadlineAt,
    initialViolationCount: initialAttempt.violationCount,
    onBeforeLock: () => {
      saveDraftToServer(currentQuestion.id, language, currentCode);
    },
    onFinalized: handleFinalizedRedirect,
  });

  // Load any newer IndexedDB recovery draft on mount
  React.useEffect(() => {
    getLocalDraft(`${initialAttempt.id}:${activeKey}`).then((local) => {
      if (local && local.version > (draftVersionByKey[activeKey] ?? 0)) {
        setCodeByKey((prev) => ({ ...prev, [activeKey]: local.sourceCode }));
        toast.info("Recovered unsaved local draft.");
      }
    });
  }, [initialAttempt.id, activeKey, draftVersionByKey]);

  // Debounced 5s autosave
  React.useEffect(() => {
    if (proctoring.isLocked) return;
    const timer = setTimeout(() => {
      saveDraftToServer(currentQuestion.id, language, currentCode);
    }, 5000);
    return () => clearTimeout(timer);
  }, [currentQuestion.id, language, currentCode, proctoring.isLocked, saveDraftToServer]);

  // Authoritative countdown + 15s heartbeat
  React.useEffect(() => {
    const countdown = setInterval(() => {
      if (!initialAttempt.deadlineAt) return;
      const rem = Math.max(
        0,
        Math.floor((new Date(initialAttempt.deadlineAt).getTime() - Date.now()) / 1000)
      );
      setRemainingSeconds(rem);
    }, 1000);

    const sessionId =
      sessionStorage.getItem(`cs_session_${initialAttempt.id}`) ??
      initialAttempt.activeSessionId ??
      "default-session";

    const heartbeat = setInterval(async () => {
      try {
        const res = await fetch(`/api/student/attempts/${initialAttempt.id}/heartbeat`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            sessionId,
            currentQuestionId: currentQuestion.id,
            cameraStatus: cameraActive ? "ACTIVE" : exam.cameraRequired ? "INTERRUPTED" : "NOT_REQUIRED",
            networkStatus: navigator.onLine ? "ONLINE" : "OFFLINE",
          }),
        });
        if (res.status === 409) {
          toast.error("Competing examination session detected.");
          return;
        }
        const data = await res.json();
        if (data.finalized) {
          handleFinalizedRedirect(data.submissionReason ?? "DEADLINE_EXPIRED");
        } else if (typeof data.remainingSeconds === "number") {
          setRemainingSeconds(data.remainingSeconds);
        }
      } catch {
        // Offline handled by proctoring engine
      }
    }, 15000);

    return () => {
      clearInterval(countdown);
      clearInterval(heartbeat);
    };
  }, [
    initialAttempt.id,
    initialAttempt.deadlineAt,
    initialAttempt.activeSessionId,
    currentQuestion.id,
    cameraActive,
    exam.cameraRequired,
    handleFinalizedRedirect,
  ]);

  // Webcam initialization & restore helper
  const startCamera = React.useCallback(() => {
    if (!exam.cameraRequired) return;
    navigator.mediaDevices
      ?.getUserMedia({ video: { width: 640, height: 480, frameRate: 15 }, audio: false })
      .then((s) => {
        setMediaStream(s);
        setCameraActive(true);
        setCameraBlockedReason(null);
        if (videoRef.current) videoRef.current.srcObject = s;
      })
      .catch(() => {
        setCameraActive(demoMode);
        if (!demoMode) {
          setCameraBlockedReason(
            "Camera is disabled or permission was denied. Please enable your camera to continue."
          );
        }
      });
  }, [exam.cameraRequired, demoMode]);

  React.useEffect(() => {
    if (!exam.cameraRequired) return;
    startCamera();
    return () => {
      mediaStream?.getTracks().forEach((t) => t.stop());
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [exam.cameraRequired]);

  function getQuestionStatus(qId: string): QuestionProgressStatus {
    if (markedIds.has(qId)) return "MARKED_FOR_REVIEW";
    if (submissions.some((s) => s.questionId === qId)) return "SUBMITTED";
    const hasEdits = exam.allowedLanguages.some((l) => {
      const q = questions.find((item) => item.id === qId);
      const code = codeByKey[`${qId}:${l}`];
      return code && q && code !== (q.starterTemplates[l] ?? "");
    });
    if (hasEdits) return "IN_PROGRESS";
    if (visitedIds.has(qId)) return "VISITED";
    return "NOT_VISITED";
  }

  async function switchQuestion(idx: number) {
    await saveDraftToServer(currentQuestion.id, language, currentCode);
    setCurrentQIndex(idx);
    setVisitedIds((prev) => new Set(prev).add(questions[idx].id));
  }

  async function handleRunCode(useCustom: boolean) {
    if (proctoring.isLocked) return;
    setRunning(true);
    setConsoleTab(useCustom ? "custom" : "public");
    try {
      const res = await fetch(`/api/student/attempts/${initialAttempt.id}/run`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          questionId: currentQuestion.id,
          language,
          sourceCode: currentCode,
          customInput: useCustom ? customInput : undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error ?? "Execution failed");
        return;
      }
      if (data.mode === "CUSTOM") {
        setCustomOutput(data.result);
      } else {
        setPublicResults(data.results);
      }
    } catch {
      toast.error("Network error during code execution");
    } finally {
      setRunning(false);
    }
  }

  async function handleSubmitSolution(mcqIdxOverride?: number) {
    if (proctoring.isLocked || cameraBlockedReason) return;
    setSubmitting(true);
    await saveDraftToServer(currentQuestion.id, language, currentCode);
    try {
      const res = await fetch(`/api/student/attempts/${initialAttempt.id}/submit`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          questionId: currentQuestion.id,
          language,
          sourceCode: currentCode,
          selectedOptionIndex:
            currentQuestion.questionType === "MCQ"
              ? mcqIdxOverride ?? selectedMcqByQ[currentQuestion.id] ?? null
              : undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error ?? "Submission failed");
        return;
      }
      setSubmissions((prev) => [data.submission, ...prev]);
      setConsoleTab("submissions");
      if (currentQuestion.questionType === "MCQ") {
        toast.success("MCQ answer saved.");
      } else if (data.submission.verdict === "ACCEPTED") {
        toast.success(
          `Accepted! Score: ${data.submission.score}/${data.submission.maxMarks}`
        );
      } else {
        toast.warning(
          `Verdict: ${data.submission.verdict.replace(/_/g, " ")} (${data.submission.score}/${data.submission.maxMarks})`
        );
      }
    } catch {
      toast.error("Network error during submission");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleFinishExamination() {
    setFinishing(true);
    await saveDraftToServer(currentQuestion.id, language, currentCode);
    await flushRecording();
    try {
      const res = await fetch(`/api/student/attempts/${initialAttempt.id}/finalize`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reason: "STUDENT_SUBMITTED" }),
      });
      if (!res.ok) {
        toast.error("Failed to finalize examination");
        return;
      }
      if (document.fullscreenElement) {
        document.exitFullscreen().catch(() => {});
      }
      toast.success("Examination submitted successfully.");
      router.push(`/student/exams/${exam.id}/completed`);
    } catch {
      toast.error("Network error finalizing examination");
    } finally {
      setFinishing(false);
    }
  }

  const questionSubs = submissions.filter((s) => s.questionId === currentQuestion.id);

  return (
    <div
      className="h-screen w-screen flex flex-col overflow-hidden bg-background text-foreground select-none"
      onPaste={(e) => {
        if (exam.disableExternalPaste) {
          const text = e.clipboardData?.getData("text") ?? "";
          if (text.length > 200) {
            e.preventDefault();
            proctoring.reportViolation("RESTRICTED_PASTE");
            toast.warning("Large external paste blocked by examination policy.");
          }
        }
      }}
    >
      {/* Top Navigation Bar */}
      <header className="h-12 shrink-0 border-b border-border bg-card px-4 flex items-center justify-between gap-4">
        <div className="flex items-center gap-3 min-w-0">
          <BrandLogo />
          <span className="text-border">|</span>
          <span className="text-sm font-medium truncate max-w-[260px]" title={exam.title}>
            {exam.title}
          </span>
          <Badge variant="outline" className="font-mono text-[11px] hidden md:inline-flex">
            {user.registrationNumber ?? user.email}
          </Badge>
        </div>

        <div className="flex items-center gap-3 text-xs">
          <span className="hidden lg:inline text-muted-foreground font-mono">
            {autosaveStatus}
          </span>

          <Badge variant={cameraActive ? "success" : "destructive"} className="gap-1">
            <Camera className="h-3 w-3" />
            <span className="hidden sm:inline">{cameraActive ? "Camera OK" : "No Camera"}</span>
          </Badge>

          <Badge variant={proctoring.networkOnline ? "success" : "warning"} className="gap-1">
            {proctoring.networkOnline ? (
              <Wifi className="h-3 w-3" />
            ) : (
              <WifiOff className="h-3 w-3" />
            )}
            <span className="hidden sm:inline">
              {proctoring.networkOnline ? "Online" : "Offline"}
            </span>
          </Badge>

          <Badge
            variant={proctoring.violationCount > 0 ? "warning" : "outline"}
            className="gap-1"
          >
            <ShieldCheck className="h-3 w-3" />
            <span>Warnings: {proctoring.violationCount}</span>
          </Badge>

          <div
            className={`flex items-center gap-1.5 rounded-md border px-2.5 py-1 font-mono text-sm font-semibold ${
              remainingSeconds < 300
                ? "border-red-500/40 bg-red-500/10 text-red-400"
                : "border-border bg-muted"
            }`}
          >
            <Clock className="h-3.5 w-3.5" />
            {formatDurationSeconds(remainingSeconds)}
          </div>

          <Button
            size="sm"
            variant="destructive"
            onClick={() => setConfirmFinishOpen(true)}
            disabled={proctoring.isLocked}
          >
            Finish Exam
          </Button>
        </div>
      </header>

      {/* Main Split Workspace */}
      <div className="flex-1 flex min-h-0 overflow-hidden">
        {/* Left Panel: Question Navigation & Problem Statement */}
        <aside className="w-[42%] min-w-[340px] max-w-[640px] border-r border-border flex flex-col bg-card/50">
          {/* Question Pills */}
          <div className="p-2.5 border-b border-border flex items-center gap-1.5 overflow-x-auto">
            {questions.map((q, idx) => {
              const st = getQuestionStatus(q.id);
              const active = idx === currentQIndex;
              const statusColor =
                st === "SUBMITTED"
                  ? "border-emerald-500/50 text-emerald-400"
                  : st === "MARKED_FOR_REVIEW"
                  ? "border-amber-500/50 text-amber-400"
                  : st === "IN_PROGRESS"
                  ? "border-primary/50 text-primary"
                  : "";
              return (
                <button
                  key={q.id}
                  type="button"
                  onClick={() => switchQuestion(idx)}
                  className={`h-8 min-w-8 px-2.5 rounded-md border text-xs font-mono font-medium transition-colors cursor-pointer ${
                    active
                      ? "bg-primary text-primary-foreground border-primary"
                      : `bg-background hover:bg-accent ${statusColor}`
                  }`}
                >
                  Q{idx + 1}
                </button>
              );
            })}
          </div>

          {/* Problem Body */}
          <div className="flex-1 overflow-y-auto p-5 space-y-5 text-sm select-text">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-lg font-semibold tracking-tight">
                  {currentQIndex + 1}. {currentQuestion.title}
                </h2>
                <div className="flex items-center gap-2 mt-1.5">
                  <Badge
                    variant={
                      currentQuestion.difficulty === "EASY"
                        ? "success"
                        : currentQuestion.difficulty === "MEDIUM"
                        ? "warning"
                        : "destructive"
                    }
                  >
                    {currentQuestion.difficulty}
                  </Badge>
                  <Badge variant="outline" className="font-mono">
                    {currentQuestion.maxMarks} Marks
                  </Badge>
                  <span className="text-xs text-muted-foreground font-mono">
                    {currentQuestion.timeLimitMs}ms • {Math.round(currentQuestion.memoryLimitKb / 1024)}MB
                  </span>
                </div>
              </div>

              <Button
                variant={markedIds.has(currentQuestion.id) ? "warning" : "outline"}
                size="sm"
                onClick={() =>
                  setMarkedIds((prev) => {
                    const next = new Set(prev);
                    if (next.has(currentQuestion.id)) next.delete(currentQuestion.id);
                    else next.add(currentQuestion.id);
                    return next;
                  })
                }
              >
                <Flag className="h-3.5 w-3.5" />
                {markedIds.has(currentQuestion.id) ? "Marked" : "Review"}
              </Button>
            </div>

            <div className="whitespace-pre-line leading-relaxed text-foreground/90">
              {currentQuestion.description}
            </div>

            {currentQuestion.inputFormat && (
              <div className="space-y-1">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Input Format
                </h3>
                <p className="whitespace-pre-line text-xs leading-relaxed">
                  {currentQuestion.inputFormat}
                </p>
              </div>
            )}

            {currentQuestion.outputFormat && (
              <div className="space-y-1">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Output Format
                </h3>
                <p className="whitespace-pre-line text-xs leading-relaxed">
                  {currentQuestion.outputFormat}
                </p>
              </div>
            )}

            {currentQuestion.constraints && (
              <div className="space-y-1">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Constraints
                </h3>
                <pre className="rounded-md border border-border bg-muted/50 p-2.5 text-xs font-mono">
                  {currentQuestion.constraints}
                </pre>
              </div>
            )}

            {currentQuestion.examples.map((ex, i) => (
              <div key={i} className="space-y-2 rounded-md border border-border bg-muted/30 p-3">
                <p className="text-xs font-semibold">Sample Example {i + 1}</p>
                <div className="grid grid-cols-2 gap-2 text-xs font-mono">
                  <div>
                    <span className="text-muted-foreground block mb-1">Input</span>
                    <pre className="rounded bg-background p-2 border border-border overflow-x-auto">
                      {ex.input}
                    </pre>
                  </div>
                  <div>
                    <span className="text-muted-foreground block mb-1">Output</span>
                    <pre className="rounded bg-background p-2 border border-border overflow-x-auto">
                      {ex.output}
                    </pre>
                  </div>
                </div>
                {ex.explanation && (
                  <p className="text-xs text-muted-foreground">{ex.explanation}</p>
                )}
              </div>
            ))}
          </div>
        </aside>

        {/* Right Panel: MCQ Options OR Monaco Editor + Bottom Console */}
        <section className="flex-1 flex flex-col min-w-0">
          {currentQuestion.questionType === "MCQ" ? (
            <div className="flex-1 overflow-y-auto p-6 space-y-5">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-base font-semibold">Select Your Answer</h3>
                  <p className="text-xs text-muted-foreground">
                    Choose one option and click Submit Answer.
                  </p>
                </div>
                <Button
                  variant="success"
                  size="sm"
                  disabled={
                    submitting ||
                    proctoring.isLocked ||
                    Boolean(cameraBlockedReason) ||
                    selectedMcqByQ[currentQuestion.id] === undefined ||
                    selectedMcqByQ[currentQuestion.id] === null
                  }
                  onClick={() => handleSubmitSolution()}
                >
                  {submitting ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Send className="h-3.5 w-3.5" />
                  )}
                  Submit Answer
                </Button>
              </div>

              <div className="space-y-2.5 max-w-2xl">
                {(currentQuestion.mcqOptions ?? []).map((opt, idx) => {
                  const chosen = selectedMcqByQ[currentQuestion.id] === idx;
                  const letter = String.fromCharCode(65 + idx);
                  return (
                    <button
                      key={idx}
                      type="button"
                      disabled={proctoring.isLocked || Boolean(cameraBlockedReason)}
                      onClick={() =>
                        setSelectedMcqByQ((prev) => ({
                          ...prev,
                          [currentQuestion.id]: idx,
                        }))
                      }
                      className={`w-full text-left rounded-lg border p-4 transition-colors flex items-start gap-3 cursor-pointer ${
                        chosen
                          ? "border-primary bg-primary/10 text-foreground"
                          : "border-border bg-card hover:bg-accent"
                      }`}
                    >
                      <span
                        className={`h-6 w-6 shrink-0 rounded-full border flex items-center justify-center text-xs font-mono font-semibold ${
                          chosen
                            ? "border-primary bg-primary text-primary-foreground"
                            : "border-border text-muted-foreground"
                        }`}
                      >
                        {letter}
                      </span>
                      <span className="text-sm leading-relaxed">{opt}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          ) : (
            <>
              {/* Editor Toolbar */}
              <div className="h-11 shrink-0 border-b border-border bg-card px-3 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <Select
                    value={language}
                    onValueChange={(val) => setLanguage(val as SupportedLanguage)}
                    disabled={proctoring.isLocked}
                  >
                    <SelectTrigger className="w-36 h-8 text-xs font-mono">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {exam.allowedLanguages.map((lang) => (
                        <SelectItem key={lang} value={lang} className="font-mono text-xs uppercase">
                          {lang}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>

                  <div className="flex items-center border border-border rounded-md h-8">
                    <button
                      type="button"
                      onClick={() => setFontSize((s) => Math.max(11, s - 1))}
                      className="px-2 h-full hover:bg-accent cursor-pointer"
                      aria-label="Decrease font size"
                    >
                      <Minus className="h-3 w-3" />
                    </button>
                    <span className="px-2 text-xs font-mono">{fontSize}px</span>
                    <button
                      type="button"
                      onClick={() => setFontSize((s) => Math.min(22, s + 1))}
                      className="px-2 h-full hover:bg-accent cursor-pointer"
                      aria-label="Increase font size"
                    >
                      <Plus className="h-3 w-3" />
                    </button>
                  </div>

                  <Button
                    variant="ghost"
                    size="sm"
                    className="h-8 text-xs"
                    onClick={() => setConfirmResetOpen(true)}
                    disabled={proctoring.isLocked}
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    Reset
                  </Button>
                </div>

                <div className="flex items-center gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    className="h-8 text-xs"
                    onClick={() => handleRunCode(consoleTab === "custom")}
                    disabled={running || submitting || proctoring.isLocked || Boolean(cameraBlockedReason)}
                  >
                    {running ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Play className="h-3.5 w-3.5" />
                    )}
                    Run Code
                  </Button>
                  <Button
                    variant="success"
                    size="sm"
                    className="h-8 text-xs"
                    onClick={() => handleSubmitSolution()}
                    disabled={running || submitting || proctoring.isLocked || Boolean(cameraBlockedReason)}
                  >
                    {submitting ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Send className="h-3.5 w-3.5" />
                    )}
                    Submit Solution
                  </Button>
                </div>
              </div>

              {/* Monaco Code Editor */}
              <div className="flex-1 min-h-0">
                <MonacoEditor
                  height="100%"
                  language={MONACO_LANG_MAP[language]}
                  theme="vs-dark"
                  value={currentCode}
                  onChange={(val) => {
                    if (proctoring.isLocked || cameraBlockedReason) return;
                    setCodeByKey((prev) => ({ ...prev, [activeKey]: val ?? "" }));
                  }}
                  options={{
                    fontSize,
                    minimap: { enabled: false },
                    scrollBeyondLastLine: false,
                    automaticLayout: true,
                    readOnly: proctoring.isLocked || Boolean(cameraBlockedReason),
                    quickSuggestions: false,
                    suggestOnTriggerCharacters: false,
                    inlineSuggest: { enabled: false },
                    parameterHints: { enabled: false },
                    wordBasedSuggestions: "off",
                    tabSize: 4,
                  }}
                />
              </div>
            </>
          )}

          {/* Bottom Console Panel */}
          <div className="h-56 shrink-0 border-t border-border bg-card flex flex-col">
            <Tabs
              value={consoleTab}
              onValueChange={setConsoleTab}
              className="flex-1 flex flex-col min-h-0"
            >
              <div className="px-3 pt-2 border-b border-border flex items-center justify-between">
                <TabsList className="h-8">
                  <TabsTrigger value="public">Public Test Cases</TabsTrigger>
                  <TabsTrigger value="custom">Custom Input</TabsTrigger>
                  <TabsTrigger value="submissions">
                    Submissions ({questionSubs.length})
                  </TabsTrigger>
                </TabsList>
              </div>

              <TabsContent value="public" className="flex-1 overflow-y-auto p-3 m-0 text-xs">
                {!publicResults ? (
                  <p className="text-muted-foreground">
                    Click <strong>Run Code</strong> to test your solution against public sample test cases.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {publicResults.map((r, i) => (
                      <div
                        key={r.testCaseId}
                        className="rounded-md border border-border p-2.5 space-y-1.5"
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-medium">Sample Case #{i + 1}</span>
                          <div className="flex items-center gap-2">
                            {r.executionTimeMs !== null && (
                              <span className="text-muted-foreground font-mono">
                                {r.executionTimeMs}ms
                              </span>
                            )}
                            <Badge variant={r.verdict === "ACCEPTED" ? "success" : "destructive"}>
                              {r.verdict}
                            </Badge>
                          </div>
                        </div>
                        {r.compileOutput && (
                          <pre className="text-red-400 font-mono whitespace-pre-wrap">
                            {r.compileOutput}
                          </pre>
                        )}
                        {r.stderr && (
                          <pre className="text-amber-400 font-mono whitespace-pre-wrap">
                            {r.stderr}
                          </pre>
                        )}
                        <div className="grid grid-cols-3 gap-2 font-mono text-[11px]">
                          <div>
                            <span className="text-muted-foreground">Input:</span>
                            <pre className="bg-muted p-1.5 rounded mt-0.5">{r.input}</pre>
                          </div>
                          <div>
                            <span className="text-muted-foreground">Expected:</span>
                            <pre className="bg-muted p-1.5 rounded mt-0.5">{r.expectedOutput}</pre>
                          </div>
                          <div>
                            <span className="text-muted-foreground">Actual:</span>
                            <pre className="bg-muted p-1.5 rounded mt-0.5">{r.actualOutput ?? ""}</pre>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </TabsContent>

              <TabsContent value="custom" className="flex-1 overflow-y-auto p-3 m-0 text-xs">
                <div className="grid grid-cols-2 gap-3 h-full">
                  <div className="flex flex-col gap-1">
                    <span className="text-muted-foreground font-medium">Standard Input (stdin)</span>
                    <Textarea
                      className="flex-1 font-mono text-xs resize-none"
                      placeholder="Enter custom test input..."
                      value={customInput}
                      onChange={(e) => setCustomInput(e.target.value)}
                    />
                  </div>
                  <div className="flex flex-col gap-1">
                    <span className="text-muted-foreground font-medium">Output</span>
                    <pre className="flex-1 rounded-md border border-border bg-muted/50 p-2 font-mono text-xs overflow-auto">
                      {customOutput
                        ? customOutput.compileOutput ||
                          customOutput.stderr ||
                          customOutput.stdout ||
                          "(no output)"
                        : "Run with custom input to see output."}
                    </pre>
                  </div>
                </div>
              </TabsContent>

              <TabsContent value="submissions" className="flex-1 overflow-y-auto p-3 m-0 text-xs">
                {questionSubs.length === 0 ? (
                  <p className="text-muted-foreground">No submissions yet for this question.</p>
                ) : (
                  <div className="space-y-1.5">
                    {questionSubs.map((s) => (
                      <div
                        key={s.id}
                        className="flex items-center justify-between rounded-md border border-border px-3 py-2"
                      >
                        {currentQuestion.questionType === "MCQ" ? (
                          <>
                            <div className="flex items-center gap-2.5">
                              <Badge variant="secondary">RECORDED</Badge>
                              <span className="text-muted-foreground">
                                Answer saved ({s.sourceCode.replace("MCQ_OPTION_", "Option ")})
                              </span>
                            </div>
                            <span className="font-mono text-muted-foreground">Graded on finish</span>
                          </>
                        ) : (
                          <>
                            <div className="flex items-center gap-2.5">
                              <Badge variant={s.verdict === "ACCEPTED" ? "success" : "destructive"}>
                                {s.verdict}
                              </Badge>
                              <span className="font-mono uppercase">{s.language}</span>
                              <span className="text-muted-foreground">
                                Public: {s.publicPassed}/{s.publicTotal} • Hidden: {s.hiddenPassed}/{s.hiddenTotal}
                              </span>
                            </div>
                            <div className="font-mono font-semibold">
                              {s.score}/{s.maxMarks}
                            </div>
                          </>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </TabsContent>
            </Tabs>
          </div>
        </section>
      </div>

      {/* Movable Compact Webcam Preview */}
      {exam.cameraRequired && (
        <div
          style={{ left: camPos.x, top: camPos.y }}
          className="fixed z-40 w-44 rounded-lg border border-border bg-card shadow-lg overflow-hidden"
        >
          <div
            onPointerDown={(e) => {
              dragStartRef.current = {
                mx: e.clientX,
                my: e.clientY,
                x: camPos.x,
                y: camPos.y,
              };
              const onMove = (ev: PointerEvent) => {
                if (!dragStartRef.current) return;
                setCamPos({
                  x: Math.max(8, dragStartRef.current.x + (ev.clientX - dragStartRef.current.mx)),
                  y: Math.max(52, dragStartRef.current.y + (ev.clientY - dragStartRef.current.my)),
                });
              };
              const onUp = () => {
                dragStartRef.current = null;
                window.removeEventListener("pointermove", onMove);
                window.removeEventListener("pointerup", onUp);
              };
              window.addEventListener("pointermove", onMove);
              window.addEventListener("pointerup", onUp);
            }}
            className="h-6 bg-muted px-2 flex items-center justify-between text-[10px] text-muted-foreground cursor-move"
          >
            <span className="flex items-center gap-1">
              <span className="h-1.5 w-1.5 rounded-full bg-red-500 animate-pulse" />
              REC
            </span>
            <GripHorizontal className="h-3 w-3" />
          </div>
          <div className="aspect-video bg-zinc-950 flex items-center justify-center relative">
            <video
              ref={videoRef}
              autoPlay
              muted
              playsInline
              className="h-full w-full object-cover"
            />
            {demoMode && !cameraActive && (
              <span className="text-[10px] font-mono text-muted-foreground">
                Demo Cam
              </span>
            )}
          </div>
        </div>
      )}

      {/* Camera Not Visible / Disabled Prompt Overlay */}
      {cameraBlockedReason && !proctoring.isLocked && (
        <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-sm flex items-center justify-center p-6">
          <div className="max-w-md w-full rounded-xl border border-amber-500/50 bg-card p-6 text-center space-y-4 shadow-2xl">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-amber-500/15 text-amber-400">
              <Camera className="h-6 w-6" />
            </div>
            <h2 className="text-xl font-semibold text-amber-400">
              Camera Not Visible
            </h2>
            <p className="text-sm text-muted-foreground">
              {cameraBlockedReason}
            </p>
            <Button size="lg" className="w-full" onClick={startCamera}>
              Restore &amp; Verify Camera
            </Button>
          </div>
        </div>
      )}

      {/* High-Priority 10-Second Security Warning Overlay */}
      {proctoring.isLocked && (
        <div className="fixed inset-0 z-50 bg-black/90 backdrop-blur-sm flex items-center justify-center p-6">
          <div className="max-w-md w-full rounded-xl border border-red-500/50 bg-card p-6 text-center space-y-4 shadow-2xl">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-red-500/15 text-red-400">
              <ShieldAlert className="h-6 w-6" />
            </div>
            <h2 className="text-xl font-semibold text-red-400">
              Security Warning — Return Immediately
            </h2>
            <p className="text-sm text-muted-foreground">
              You exited fullscreen or switched away from the examination window. Your editor is locked.
            </p>
            <div className="rounded-lg border border-red-500/30 bg-red-500/10 py-3 font-mono text-3xl font-bold text-red-400">
              {proctoring.warningRemainingSeconds}s
            </div>
            <p className="text-xs text-muted-foreground">
              If the countdown reaches 0, your examination will be automatically submitted with your latest saved answers.
            </p>
            <Button
              size="lg"
              className="w-full"
              onClick={() => proctoring.restoreFullscreenAndResume()}
            >
              Restore Fullscreen & Resume Examination
            </Button>
          </div>
        </div>
      )}

      {/* Confirm Reset Dialog */}
      <Dialog open={confirmResetOpen} onOpenChange={setConfirmResetOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Reset Code to Starter Template?</DialogTitle>
            <DialogDescription>
              This will discard your current code for <strong>{currentQuestion.title}</strong> ({language}) and restore the starter template.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setConfirmResetOpen(false)}>
              Cancel
            </Button>
            <Button
              variant="destructive"
              onClick={() => {
                setCodeByKey((prev) => ({
                  ...prev,
                  [activeKey]: currentQuestion.starterTemplates[language] ?? "",
                }));
                setConfirmResetOpen(false);
              }}
            >
              Reset Code
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Confirm Finish Exam Dialog */}
      <Dialog open={confirmFinishOpen} onOpenChange={setConfirmFinishOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <AlertTriangle className="h-5 w-5 text-amber-400" />
              Finish & Submit Examination?
            </DialogTitle>
            <DialogDescription>
              Once finalized, you cannot edit code or submit new solutions. Your latest saved answers and submissions will be frozen.
            </DialogDescription>
          </DialogHeader>
          <div className="rounded-md border border-border bg-muted/40 p-3 text-xs space-y-1">
            <p className="flex items-center gap-1.5">
              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
              Questions submitted: {new Set(submissions.map((s) => s.questionId)).size} / {questions.length}
            </p>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setConfirmFinishOpen(false)}>
              Continue Working
            </Button>
            <Button
              variant="destructive"
              disabled={finishing}
              onClick={handleFinishExamination}
            >
              {finishing ? "Finalizing..." : "Confirm Final Submission"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
