import { hasLiveKitConfig, isDemoMode } from "@/lib/env";
import { LiveKitMediaProvider } from "./livekit";
import { MockMediaProvider } from "./mock-media";
import type { MediaProvider } from "./types";

export function getMediaProvider(): MediaProvider {
  if (hasLiveKitConfig()) {
    return new LiveKitMediaProvider();
  }
  if (isDemoMode() || process.env.NODE_ENV === "test") {
    return new MockMediaProvider();
  }
  throw new Error(
    "Media provider is not configured. Set LiveKit environment variables in production."
  );
}

export type { MediaProvider, MediaTokenResult, RecordingJobHandle } from "./types";
