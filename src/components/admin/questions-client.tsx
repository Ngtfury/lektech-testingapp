"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input, Textarea } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type { Question } from "@/types/domain";

export function QuestionsClient({ questions }: { questions: Question[] }) {
  const router = useRouter();
  const [open, setOpen] = React.useState(false);
  const [title, setTitle] = React.useState("");
  const [description, setDescription] = React.useState("");
  const [difficulty, setDifficulty] = React.useState<"EASY" | "MEDIUM" | "HARD">("MEDIUM");
  const [maxMarks, setMaxMarks] = React.useState(20);
  const [pubIn, setPubIn] = React.useState("1 2");
  const [pubOut, setPubOut] = React.useState("3");
  const [hidIn, setHidIn] = React.useState("10 20");
  const [hidOut, setHidOut] = React.useState("30");

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/admin/questions", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title,
        description,
        difficulty,
        maxMarks: Number(maxMarks),
        testCases: [
          { input: pubIn, expectedOutput: pubOut, isHidden: false, weight: 1 },
          { input: hidIn, expectedOutput: hidOut, isHidden: true, weight: 2 },
        ],
      }),
    });
    if (res.ok) {
      toast.success("Question created in bank.");
      setOpen(false);
      setTitle("");
      setDescription("");
      router.refresh();
    } else {
      const d = await res.json().catch(() => ({}));
      toast.error(d.error ?? "Failed to create question");
    }
  }

  return (
    <div className="space-y-6 max-w-6xl mx-auto">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Question Bank</h1>
          <p className="text-sm text-muted-foreground">
            Versioned coding problems with public and hidden weighted test cases.
          </p>
        </div>

        <Dialog open={open} onOpenChange={setOpen}>
          <DialogTrigger asChild>
            <Button size="sm">
              <Plus className="h-4 w-4" />
              New Question
            </Button>
          </DialogTrigger>
          <DialogContent className="max-w-xl">
            <DialogHeader>
              <DialogTitle>Create Coding Question</DialogTitle>
            </DialogHeader>
            <form onSubmit={handleCreate} className="space-y-3 text-sm">
              <div className="space-y-1">
                <Label>Title</Label>
                <Input value={title} onChange={(e) => setTitle(e.target.value)} required />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <Label>Difficulty</Label>
                  <Select value={difficulty} onValueChange={(v) => setDifficulty(v as typeof difficulty)}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="EASY">Easy</SelectItem>
                      <SelectItem value="MEDIUM">Medium</SelectItem>
                      <SelectItem value="HARD">Hard</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1">
                  <Label>Max Marks</Label>
                  <Input
                    type="number"
                    value={maxMarks}
                    onChange={(e) => setMaxMarks(Number(e.target.value))}
                  />
                </div>
              </div>
              <div className="space-y-1">
                <Label>Problem Description</Label>
                <Textarea value={description} onChange={(e) => setDescription(e.target.value)} required />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <Label>Public Test Input</Label>
                  <Input value={pubIn} onChange={(e) => setPubIn(e.target.value)} />
                </div>
                <div className="space-y-1">
                  <Label>Public Expected Output</Label>
                  <Input value={pubOut} onChange={(e) => setPubOut(e.target.value)} />
                </div>
                <div className="space-y-1">
                  <Label>Hidden Test Input</Label>
                  <Input value={hidIn} onChange={(e) => setHidIn(e.target.value)} />
                </div>
                <div className="space-y-1">
                  <Label>Hidden Expected Output</Label>
                  <Input value={hidOut} onChange={(e) => setHidOut(e.target.value)} />
                </div>
              </div>
              <Button type="submit" className="w-full">
                Save Question
              </Button>
            </form>
          </DialogContent>
        </Dialog>
      </div>

      <div className="grid gap-4">
        {questions.map((q) => (
          <Card key={q.id}>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <div className="flex items-center gap-2.5">
                <CardTitle className="text-base">{q.title}</CardTitle>
                <Badge variant="secondary" className="font-mono text-[10px]">
                  {q.questionType}
                </Badge>
                <Badge
                  variant={
                    q.difficulty === "EASY"
                      ? "success"
                      : q.difficulty === "MEDIUM"
                      ? "warning"
                      : "destructive"
                  }
                >
                  {q.difficulty}
                </Badge>
                <Badge variant="outline" className="font-mono text-xs">
                  v{q.versionNumber}
                </Badge>
              </div>
              <div className="flex items-center gap-3">
                <span className="font-mono text-sm font-semibold">{q.maxMarks} Marks</span>
                <Button
                  variant="ghost"
                  size="sm"
                  className="text-red-400 hover:text-red-300"
                  onClick={async () => {
                    if (!window.confirm(`Delete question "${q.title}" permanently?`)) return;
                    const res = await fetch("/api/admin/questions", {
                      method: "DELETE",
                      headers: { "Content-Type": "application/json" },
                      body: JSON.stringify({ questionId: q.id }),
                    });
                    if (res.ok) {
                      toast.success("Question deleted.");
                      router.refresh();
                    } else {
                      const d = await res.json().catch(() => ({}));
                      toast.error(d.error ?? "Failed to delete question");
                    }
                  }}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </Button>
              </div>
            </CardHeader>
            <CardContent className="text-xs text-muted-foreground flex flex-wrap gap-4">
              <span>Public Cases: {q.testCases.filter((t) => !t.isHidden).length}</span>
              <span>Hidden Cases: {q.testCases.filter((t) => t.isHidden).length}</span>
              <span>Time Limit: {q.timeLimitMs}ms</span>
              <span>Tags: {q.topicTags.join(", ") || "General"}</span>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}
