"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Textarea } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox, Switch } from "@/components/ui/controls";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type { Question, SupportedLanguage } from "@/types/domain";

const ALL_LANGS: SupportedLanguage[] = ["c", "cpp", "python3", "java", "javascript"];

export function NewExamForm({ questions }: { questions: Question[] }) {
  const router = useRouter();
  const [saving, setSaving] = React.useState(false);

  const now = new Date();
  const inTwoHours = new Date(now.getTime() + 2 * 60 * 60 * 1000);

  const [title, setTitle] = React.useState("");
  const [description, setDescription] = React.useState("");
  const [instructions, setInstructions] = React.useState(
    "1. Keep your webcam active and remain in fullscreen.\n2. Screen switching triggers a 10-second warning countdown."
  );
  const [startsAt, setStartsAt] = React.useState(now.toISOString().slice(0, 16));
  const [endsAt, setEndsAt] = React.useState(inTwoHours.toISOString().slice(0, 16));
  const [durationMinutes, setDurationMinutes] = React.useState(30);
  const [timingMode, setTimingMode] = React.useState<"FIXED_WINDOW" | "INDIVIDUAL_DURATION">("INDIVIDUAL_DURATION");
  const [gradingPolicy, setGradingPolicy] = React.useState<"HIGHEST_SCORE" | "LATEST_SUBMISSION">("HIGHEST_SCORE");
  const [resultVisibility, setResultVisibility] = React.useState<"HIDDEN" | "MARKS_ONLY" | "FULL_BREAKDOWN">("HIDDEN");
  const [status, setStatus] = React.useState<"DRAFT" | "SCHEDULED" | "OPEN">("OPEN");
  const [proctoringRequired, setProctoringRequired] = React.useState(true);
  const [screenSwitchGraceSeconds, setScreenSwitchGraceSeconds] = React.useState(10);
  const [selectedLangs, setSelectedLangs] = React.useState<SupportedLanguage[]>(["python3", "cpp", "javascript"]);
  const [selectedQIds, setSelectedQIds] = React.useState<string[]>(
    questions.slice(0, 3).map((q) => q.id)
  );

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (selectedQIds.length === 0) {
      toast.error("Select at least one question.");
      return;
    }
    setSaving(true);
    try {
      const res = await fetch("/api/admin/exams", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title,
          description,
          instructions,
          startsAt: new Date(startsAt).toISOString(),
          endsAt: new Date(endsAt).toISOString(),
          durationMinutes: Number(durationMinutes),
          timingMode,
          gradingPolicy,
          resultVisibility,
          status,
          proctoringRequired,
          cameraRequired: proctoringRequired,
          fullscreenRequired: proctoringRequired,
          screenSwitchGraceSeconds: Number(screenSwitchGraceSeconds),
          allowedLanguages: selectedLangs,
          questionIds: selectedQIds,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error ?? "Failed to create examination");
        return;
      }
      toast.success("Examination created successfully.");
      router.push(`/admin/exams/${data.exam.id}`);
      router.refresh();
    } catch {
      toast.error("Network error creating examination.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-6 max-w-4xl">
      <Card>
        <CardHeader>
          <CardTitle className="text-base">General Details</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="title">Examination Title</Label>
            <Input
              id="title"
              placeholder="e.g. CS501: End-Semester Algorithms"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              required
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="desc">Description</Label>
            <Textarea
              id="desc"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="inst">Instructions</Label>
            <Textarea
              id="inst"
              value={instructions}
              onChange={(e) => setInstructions(e.target.value)}
            />
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Schedule, Timing & Grading</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-2">
            <Label>Start Time (Local)</Label>
            <Input
              type="datetime-local"
              value={startsAt}
              onChange={(e) => setStartsAt(e.target.value)}
              required
            />
          </div>
          <div className="space-y-2">
            <Label>End Time (Local)</Label>
            <Input
              type="datetime-local"
              value={endsAt}
              onChange={(e) => setEndsAt(e.target.value)}
              required
            />
          </div>
          <div className="space-y-2">
            <Label>Duration (minutes)</Label>
            <Input
              type="number"
              min={5}
              max={480}
              value={durationMinutes}
              onChange={(e) => setDurationMinutes(Number(e.target.value))}
            />
          </div>
          <div className="space-y-2">
            <Label>Initial Status</Label>
            <Select value={status} onValueChange={(v) => setStatus(v as typeof status)}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="DRAFT">Draft</SelectItem>
                <SelectItem value="SCHEDULED">Scheduled</SelectItem>
                <SelectItem value="OPEN">Open Immediately</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <Label>Timing Mode</Label>
            <Select value={timingMode} onValueChange={(v) => setTimingMode(v as typeof timingMode)}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="FIXED_WINDOW">Fixed Window</SelectItem>
                <SelectItem value="INDIVIDUAL_DURATION">Individual Duration</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <Label>Grading Policy</Label>
            <Select value={gradingPolicy} onValueChange={(v) => setGradingPolicy(v as typeof gradingPolicy)}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="HIGHEST_SCORE">Highest Score</SelectItem>
                <SelectItem value="LATEST_SUBMISSION">Latest Submission</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <Label>Result Visibility</Label>
            <Select value={resultVisibility} onValueChange={(v) => setResultVisibility(v as typeof resultVisibility)}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="HIDDEN">Hidden Until Published</SelectItem>
                <SelectItem value="MARKS_ONLY">Marks Only</SelectItem>
                <SelectItem value="FULL_BREAKDOWN">Full Breakdown</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <Label>Screen-Switch Grace (seconds)</Label>
            <Input
              type="number"
              min={0}
              max={120}
              value={screenSwitchGraceSeconds}
              onChange={(e) => setScreenSwitchGraceSeconds(Number(e.target.value))}
            />
          </div>
          <div className="sm:col-span-2 flex items-center justify-between rounded-md border border-border p-3">
            <div>
              <p className="text-sm font-medium">Require Camera & Fullscreen Proctoring</p>
              <p className="text-xs text-muted-foreground">Enables LiveKit streaming, server recording, and 10s switch warnings.</p>
            </div>
            <Switch checked={proctoringRequired} onCheckedChange={setProctoringRequired} />
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Allowed Languages & Questions</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-wrap gap-3">
            {ALL_LANGS.map((lang) => (
              <label key={lang} className="flex items-center gap-2 text-xs font-mono uppercase cursor-pointer">
                <Checkbox
                  checked={selectedLangs.includes(lang)}
                  onCheckedChange={(checked) =>
                    setSelectedLangs((prev) =>
                      checked ? [...prev, lang] : prev.filter((l) => l !== lang)
                    )
                  }
                />
                {lang}
              </label>
            ))}
          </div>
          <div className="space-y-2">
            <Label>Select Questions ({selectedQIds.length} selected)</Label>
            <div className="space-y-2 max-h-60 overflow-y-auto border border-border rounded-md p-3">
              {questions.map((q) => (
                <label key={q.id} className="flex items-center justify-between text-sm cursor-pointer">
                  <span className="flex items-center gap-2">
                    <Checkbox
                      checked={selectedQIds.includes(q.id)}
                      onCheckedChange={(checked) =>
                        setSelectedQIds((prev) =>
                          checked ? [...prev, q.id] : prev.filter((id) => id !== q.id)
                        )
                      }
                    />
                    {q.title}
                  </span>
                  <span className="text-xs text-muted-foreground font-mono">
                    {q.difficulty} • {q.maxMarks}m
                  </span>
                </label>
              ))}
            </div>
          </div>
        </CardContent>
      </Card>

      <div className="flex justify-end gap-3">
        <Button type="button" variant="outline" onClick={() => router.back()}>
          Cancel
        </Button>
        <Button type="submit" disabled={saving}>
          {saving ? "Creating..." : "Create Examination"}
        </Button>
      </div>
    </form>
  );
}
