"use client";

import * as React from "react";
import Link from "next/link";
import { Clock, ArrowRight, Lock } from "lucide-react";
import { Button } from "@/components/ui/button";
import { formatDurationSeconds } from "@/lib/utils";

export function ExamLobbyCountdown({
  examId,
  startsAtIso,
  endsAtIso,
  isLocked,
  hasActiveAttempt,
}: {
  examId: string;
  startsAtIso: string;
  endsAtIso: string;
  isLocked: boolean;
  hasActiveAttempt: boolean;
}) {
  const [nowMs, setNowMs] = React.useState(() => Date.now());

  React.useEffect(() => {
    const t = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);

  const startsMs = new Date(startsAtIso).getTime();
  const endsMs = new Date(endsAtIso).getTime();

  const beforeOpen = nowMs < startsMs;
  const afterClose = nowMs > endsMs;
  const secondsUntilOpen = Math.max(0, Math.ceil((startsMs - nowMs) / 1000));

  if (isLocked && !hasActiveAttempt) {
    return (
      <Button disabled variant="outline" className="gap-2">
        <Lock className="h-4 w-4" />
        Entry Locked by Administrator
      </Button>
    );
  }

  if (afterClose && !hasActiveAttempt) {
    return (
      <Button disabled variant="outline">
        Examination Window Closed
      </Button>
    );
  }

  if (beforeOpen) {
    return (
      <div className="flex items-center gap-3">
        <div className="flex items-center gap-2 rounded-md border border-border bg-muted px-3 py-2 text-xs font-mono">
          <Clock className="h-4 w-4 text-primary" />
          Opens in {formatDurationSeconds(secondsUntilOpen)}
        </div>
        <Button disabled>Start System Check</Button>
      </div>
    );
  }

  return (
    <Button asChild size="lg" className="gap-2">
      <Link href={`/student/exams/${examId}/check`}>
        {hasActiveAttempt ? "Resume via System Check" : "Proceed to System Check"}
        <ArrowRight className="h-4 w-4" />
      </Link>
    </Button>
  );
}
