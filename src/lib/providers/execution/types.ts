import type { ExecutionVerdict, SupportedLanguage } from "@/types/domain";

export interface ExecutionRequest {
  sourceCode: string;
  language: SupportedLanguage;
  stdin: string;
  expectedOutput?: string;
  timeLimitMs: number;
  memoryLimitKb: number;
  callbackUrl?: string;
}

export interface ExecutionSubmissionResult {
  externalToken: string;
  provider: "judge0" | "mock";
}

export interface ExecutionPollResult {
  externalToken: string;
  verdict: ExecutionVerdict;
  stdout: string | null;
  stderr: string | null;
  compileOutput: string | null;
  executionTimeMs: number | null;
  memoryKb: number | null;
  isDemoSimulation?: boolean;
}

export interface ProviderLanguageInfo {
  id: number;
  name: string;
  languageKey: SupportedLanguage;
}

export interface ExecutionProvider {
  readonly name: "judge0" | "mock";
  submitExecution(req: ExecutionRequest): Promise<ExecutionSubmissionResult>;
  getExecutionResult(externalToken: string): Promise<ExecutionPollResult>;
  getSupportedLanguages(): Promise<ProviderLanguageInfo[]>;
  healthCheck(): Promise<{ ok: boolean; details: string }>;
}
