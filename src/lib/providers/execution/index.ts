import { hasJudge0Config, isDemoMode } from "@/lib/env";
import { Judge0ExecutionProvider } from "./judge0";
import { MockExecutionProvider } from "./mock-execution";
import type { ExecutionProvider } from "./types";

export function getExecutionProvider(): ExecutionProvider {
  if (hasJudge0Config()) {
    return new Judge0ExecutionProvider();
  }
  if (isDemoMode() || process.env.NODE_ENV === "test") {
    return new MockExecutionProvider();
  }
  throw new Error(
    "Code execution provider is not configured. Set JUDGE0_API_URL in production."
  );
}

export type { ExecutionProvider, ExecutionRequest, ExecutionPollResult } from "./types";
