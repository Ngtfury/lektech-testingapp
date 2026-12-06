"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Lock, Unlock, Megaphone, OctagonAlert, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export function ExamControlActions({
  examId,
  entryLocked,
  status,
}: {
  examId: string;
  entryLocked: boolean;
  status: string;
}) {
  const router = useRouter();
  const [announcement, setAnnouncement] = React.useState("");

  async function callAction(payload: Record<string, unknown>, successMsg: string) {
    const res = await fetch(`/api/admin/exams/${examId}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    if (res.ok) {
      toast.success(successMsg);
      router.refresh();
    } else {
      const data = await res.json().catch(() => ({}));
      toast.error(data.error ?? "Action failed");
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        <Button
          variant={entryLocked ? "outline" : "warning"}
          size="sm"
          onClick={() =>
            callAction(
              { action: "LOCK_ENTRY", locked: !entryLocked },
              entryLocked ? "Exam entry unlocked" : "Exam entry locked (active attempts preserved)"
            )
          }
        >
          {entryLocked ? <Unlock className="h-4 w-4" /> : <Lock className="h-4 w-4" />}
          {entryLocked ? "Unlock New Entries" : "Lock New Entries"}
        </Button>

        {status !== "COMPLETED" && (
          <Button
            variant="destructive"
            size="sm"
            onClick={() => {
              const reason = window.prompt(
                "CONFIRM: End ALL active attempts and close this examination? Enter reason:",
                "Scheduled end of examination"
              );
              if (!reason) return;
              callAction(
                { action: "END_ALL_ATTEMPTS", reason },
                "All active attempts finalized and exam closed."
              );
            }}
          >
            <OctagonAlert className="h-4 w-4" />
            End All Active Attempts
          </Button>
        )}

        <Button
          variant="outline"
          size="sm"
          className="text-red-400 border-red-500/40 hover:bg-red-500/10"
          onClick={async () => {
            if (!window.confirm("Delete this examination and all its attempts permanently?")) {
              return;
            }
            const res = await fetch(`/api/admin/exams/${examId}`, { method: "DELETE" });
            if (res.ok) {
              toast.success("Examination deleted.");
              router.push("/admin/exams");
              router.refresh();
            } else {
              const d = await res.json().catch(() => ({}));
              toast.error(d.error ?? "Failed to delete examination");
            }
          }}
        >
          <Trash2 className="h-4 w-4" />
          Delete Exam
        </Button>
      </div>

      <div className="flex gap-2">
        <Input
          placeholder="Broadcast announcement to all students in this exam..."
          value={announcement}
          onChange={(e) => setAnnouncement(e.target.value)}
        />
        <Button
          variant="outline"
          onClick={() => {
            if (!announcement.trim()) return;
            callAction(
              { action: "ANNOUNCE", message: announcement.trim() },
              "Announcement broadcasted."
            );
            setAnnouncement("");
          }}
        >
          <Megaphone className="h-4 w-4" />
          Broadcast
        </Button>
      </div>
    </div>
  );
}
