import { describe, expect, it } from "vitest";
import {
  MAX_RECORDING_SECONDS,
  trimSegmentsFromStart,
} from "@/lib/services/recording-retention";
import type { RecordingSegment } from "@/types/domain";

function makeSeg(seq: number, durationSeconds: number): RecordingSegment {
  return {
    id: `seg-${seq}`,
    recordingJobId: "job-1",
    attemptId: "att-1",
    examId: "exam-1",
    organizationId: "org-1",
    segmentSequence: seq,
    intervalStartSeconds: (seq - 1) * durationSeconds,
    intervalEndSeconds: seq * durationSeconds,
    storageKey: `seg-${seq}.webm`,
    status: "AVAILABLE",
    durationSeconds,
    fileSizeBytes: 1000,
    startedAt: "2026-12-01T10:00:00.000Z",
    endedAt: "2026-12-01T10:03:00.000Z",
    retentionExpiresAt: "2026-12-31T10:00:00.000Z",
    preservedForReview: false,
  };
}

describe("30-Minute Rolling Recording Retention", () => {
  it("keeps all segments when total duration is <= 30 minutes", () => {
    const segs = Array.from({ length: 10 }, (_, i) => makeSeg(i + 1, 180)); // 10 * 3m = 30m
    const { kept, trimmed } = trimSegmentsFromStart(segs, MAX_RECORDING_SECONDS);
    expect(kept).toHaveLength(10);
    expect(trimmed).toHaveLength(0);
  });

  it("trims oldest segments from the first (not the last) when > 30 minutes", () => {
    const segs = Array.from({ length: 12 }, (_, i) => makeSeg(i + 1, 180)); // 12 * 3m = 36m
    const { kept, trimmed } = trimSegmentsFromStart(segs, MAX_RECORDING_SECONDS);
    expect(trimmed.map((s) => s.segmentSequence)).toEqual([1, 2]);
    expect(kept.map((s) => s.segmentSequence)).toEqual([3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
  });
});
