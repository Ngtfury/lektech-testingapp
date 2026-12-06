"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Download, Printer, CheckCircle2, Edit3 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/feedback-table";
import type { DemoResult } from "@/lib/demo/seed-data";

export interface EnrichedResult {
  result: DemoResult;
  studentName: string;
  registrationNumber: string;
  attemptStatus: string;
  violationCount: number;
}

export function ExamResultsClient({
  examId,
  examTitle,
  visibility,
  rows,
  questionIds,
}: {
  examId: string;
  examTitle: string;
  visibility: string;
  rows: EnrichedResult[];
  questionIds: string[];
}) {
  const router = useRouter();
  const anyPublished = rows.some((r) => r.result.isPublished);

  async function togglePublish(publish: boolean) {
    const res = await fetch(`/api/admin/exams/${examId}/results/publish`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "PUBLISH",
        isPublished: publish,
        visibility: publish ? "FULL_BREAKDOWN" : "HIDDEN",
      }),
    });
    if (res.ok) {
      toast.success(publish ? "Results published to students." : "Results hidden.");
      router.refresh();
    } else {
      toast.error("Failed to update publication status.");
    }
  }

  async function adjustScore(resultId: string) {
    const qId = questionIds[0];
    if (!qId) return;
    const adjStr = window.prompt("Enter score adjustment (e.g. +5 or -2):", "2");
    if (adjStr === null) return;
    const adjustment = Number(adjStr);
    if (Number.isNaN(adjustment)) return;
    const reason = window.prompt("Mandatory reason for manual adjustment:");
    if (!reason || reason.trim().length < 5) {
      toast.error("A valid reason (min 5 chars) is required.");
      return;
    }
    const res = await fetch(`/api/admin/exams/${examId}/results/publish`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "ADJUST_SCORE",
        resultId,
        questionId: qId,
        adjustment,
        reason,
      }),
    });
    if (res.ok) {
      toast.success("Score adjusted and logged in audit trail.");
      router.refresh();
    } else {
      toast.error("Failed to adjust score.");
    }
  }

  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Examination Results</h1>
          <p className="text-sm text-muted-foreground">
            {examTitle} • Visibility: <span className="font-mono">{visibility}</span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button asChild variant="outline" size="sm">
            <a href={`/api/admin/exams/${examId}/export`}>
              <Download className="h-4 w-4" />
              Export CSV
            </a>
          </Button>
          <Button variant="outline" size="sm" onClick={() => window.print()}>
            <Printer className="h-4 w-4" />
            Print
          </Button>
          <Button
            variant={anyPublished ? "secondary" : "success"}
            size="sm"
            onClick={() => togglePublish(!anyPublished)}
          >
            <CheckCircle2 className="h-4 w-4" />
            {anyPublished ? "Unpublish Results" : "Publish Results"}
          </Button>
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Student Scorecards ({rows.length})</CardTitle>
        </CardHeader>
        <CardContent>
          {rows.length === 0 ? (
            <p className="py-8 text-center text-sm text-muted-foreground">
              No finalized results recorded for this examination yet.
            </p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Reg. No</TableHead>
                  <TableHead>Student</TableHead>
                  <TableHead>Score</TableHead>
                  <TableHead>Percentage</TableHead>
                  <TableHead>Grade</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Violations</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((r) => (
                  <TableRow key={r.result.id}>
                    <TableCell className="font-mono text-xs">{r.registrationNumber}</TableCell>
                    <TableCell className="font-medium">{r.studentName}</TableCell>
                    <TableCell className="font-mono">
                      {r.result.totalScore} / {r.result.maxMarks}
                    </TableCell>
                    <TableCell className="font-mono">{r.result.percentage}%</TableCell>
                    <TableCell>
                      <Badge variant="outline">{r.result.grade}</Badge>
                    </TableCell>
                    <TableCell>
                      <Badge variant="secondary">{r.attemptStatus}</Badge>
                    </TableCell>
                    <TableCell className="font-mono">{r.violationCount}</TableCell>
                    <TableCell className="text-right">
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => adjustScore(r.result.id)}
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                        Adjust
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
