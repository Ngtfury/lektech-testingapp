import type { RecordingSegment } from "@/types/domain";

export const MAX_RECORDING_SECONDS = 30 * 60; // 30 minutes (1800 seconds)

/**
 * Enforces the 30-minute maximum recording duration by trimming the oldest
 * segments from the beginning ("trim from the first, not the last").
 */
export function trimSegmentsFromStart(
  segments: RecordingSegment[],
  maxSeconds: number = MAX_RECORDING_SECONDS
): { kept: RecordingSegment[]; trimmed: RecordingSegment[] } {
  const ordered = [...segments].sort(
    (a, b) => a.segmentSequence - b.segmentSequence
  );

  let totalSeconds = ordered.reduce((sum, s) => sum + s.durationSeconds, 0);
  const trimmed: RecordingSegment[] = [];
  const kept: RecordingSegment[] = [];

  for (const seg of ordered) {
    if (totalSeconds > maxSeconds && ordered.length - trimmed.length > 1) {
      trimmed.push(seg);
      totalSeconds -= seg.durationSeconds;
    } else {
      kept.push(seg);
    }
  }

  return { kept, trimmed };
}
