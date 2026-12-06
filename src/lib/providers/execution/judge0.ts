import { getEnv } from "@/lib/env";
import type { ExecutionVerdict, SupportedLanguage } from "@/types/domain";
import type {
  ExecutionPollResult,
  ExecutionProvider,
  ExecutionRequest,
  ExecutionSubmissionResult,
  ProviderLanguageInfo,
} from "./types";

interface Judge0Language {
  id: number;
  name: string;
}

interface Judge0SubmissionResponse {
  token: string;
  status?: { id: number; description: string };
  stdout?: string | null;
  stderr?: string | null;
  compile_output?: string | null;
  time?: string | null;
  memory?: number | null;
}

function mapJudge0StatusToVerdict(statusId?: number): ExecutionVerdict {
  switch (statusId) {
    case 1:
      return "QUEUED";
    case 2:
      return "PROCESSING";
    case 3:
      return "ACCEPTED";
    case 4:
      return "WRONG_ANSWER";
    case 5:
      return "TIME_LIMIT_EXCEEDED";
    case 6:
      return "COMPILATION_ERROR";
    case 7:
    case 8:
    case 9:
    case 10:
    case 11:
    case 12:
      return "RUNTIME_ERROR";
    case 13:
    case 14:
      return "INTERNAL_ERROR";
    default:
      return "PROCESSING";
  }
}

function matchLanguageKey(name: string): SupportedLanguage | null {
  const lower = name.toLowerCase();
  if (lower.startsWith("c (")) return "c";
  if (lower.startsWith("c++")) return "cpp";
  if (lower.startsWith("python (3") || lower.startsWith("python 3")) return "python3";
  if (lower.startsWith("java (")) return "java";
  if (lower.startsWith("javascript (node")) return "javascript";
  return null;
}

export class Judge0ExecutionProvider implements ExecutionProvider {
  readonly name = "judge0" as const;
  private cachedLanguages: ProviderLanguageInfo[] | null = null;
  private languagesCachedAt = 0;

  private getHeaders(): Record<string, string> {
    const env = getEnv();
    const headers: Record<string, string> = {
      "Content-Type": "application/json",
    };
    if (env.JUDGE0_API_KEY) {
      headers["X-RapidAPI-Key"] = env.JUDGE0_API_KEY;
      headers["X-Auth-Token"] = env.JUDGE0_API_KEY;
    }
    return headers;
  }

  private getBaseUrl(): string {
    const env = getEnv();
    if (!env.JUDGE0_API_URL) {
      throw new Error("JUDGE0_API_URL is not configured");
    }
    return env.JUDGE0_API_URL.replace(/\/+$/, "");
  }

  async getSupportedLanguages(): Promise<ProviderLanguageInfo[]> {
    const now = Date.now();
    if (this.cachedLanguages && now - this.languagesCachedAt < 300_000) {
      return this.cachedLanguages;
    }

    const res = await fetch(`${this.getBaseUrl()}/languages`, {
      headers: this.getHeaders(),
      cache: "no-store",
    });

    if (!res.ok) {
      throw new Error(`Judge0 /languages failed with ${res.status}`);
    }

    const raw = (await res.json()) as Judge0Language[];
    const mapped: ProviderLanguageInfo[] = [];
    const seen = new Set<SupportedLanguage>();

    for (const item of raw) {
      const key = matchLanguageKey(item.name);
      if (key && !seen.has(key)) {
        seen.add(key);
        mapped.push({ id: item.id, name: item.name, languageKey: key });
      }
    }

    this.cachedLanguages = mapped;
    this.languagesCachedAt = now;
    return mapped;
  }

  async submitExecution(req: ExecutionRequest): Promise<ExecutionSubmissionResult> {
    const langs = await this.getSupportedLanguages();
    const langInfo = langs.find((l) => l.languageKey === req.language);
    if (!langInfo) {
      throw new Error(`Language ${req.language} is not available in Judge0 deployment`);
    }

    const cpuTimeSec = Math.min(Math.max(req.timeLimitMs / 1000, 0.5), 10);
    const wallTimeSec = Math.min(cpuTimeSec * 2 + 1, 15);
    const memoryKb = Math.min(Math.max(req.memoryLimitKb, 32768), 256000);

    const payload = {
      source_code: Buffer.from(req.sourceCode, "utf-8").toString("base64"),
      language_id: langInfo.id,
      stdin: Buffer.from(req.stdin, "utf-8").toString("base64"),
      expected_output: req.expectedOutput
        ? Buffer.from(req.expectedOutput, "utf-8").toString("base64")
        : undefined,
      cpu_time_limit: cpuTimeSec,
      wall_time_limit: wallTimeSec,
      memory_limit: memoryKb,
      max_processes_and_or_threads: 30,
      enable_network: false,
      callback_url: req.callbackUrl,
    };

    const res = await fetch(
      `${this.getBaseUrl()}/submissions?base64_encoded=true&wait=false`,
      {
        method: "POST",
        headers: this.getHeaders(),
        body: JSON.stringify(payload),
      }
    );

    if (!res.ok) {
      throw new Error(`Judge0 submission failed with status ${res.status}`);
    }

    const data = (await res.json()) as Judge0SubmissionResponse;
    return { externalToken: data.token, provider: "judge0" };
  }

  async getExecutionResult(externalToken: string): Promise<ExecutionPollResult> {
    const decode = (v?: string | null) =>
      v ? Buffer.from(v, "base64").toString("utf-8") : null;

    // Poll open-source Judge0 CE until execution finishes (up to ~8s)
    for (let attempt = 0; attempt < 20; attempt++) {
      const res = await fetch(
        `${this.getBaseUrl()}/submissions/${encodeURIComponent(externalToken)}?base64_encoded=true`,
        {
          headers: this.getHeaders(),
          cache: "no-store",
        }
      );

      if (!res.ok) {
        throw new Error(`Judge0 poll failed with status ${res.status}`);
      }

      const data = (await res.json()) as Judge0SubmissionResponse;
      const verdict = mapJudge0StatusToVerdict(data.status?.id);

      if (verdict !== "QUEUED" && verdict !== "PROCESSING") {
        return {
          externalToken: data.token,
          verdict,
          stdout: decode(data.stdout),
          stderr: decode(data.stderr),
          compileOutput: decode(data.compile_output),
          executionTimeMs: data.time ? Math.round(parseFloat(data.time) * 1000) : null,
          memoryKb: data.memory ?? null,
        };
      }

      await new Promise((r) => setTimeout(r, 400));
    }

    return {
      externalToken,
      verdict: "PROCESSING",
      stdout: null,
      stderr: null,
      compileOutput: null,
      executionTimeMs: null,
      memoryKb: null,
    };
  }

  async healthCheck(): Promise<{ ok: boolean; details: string }> {
    try {
      const langs = await this.getSupportedLanguages();
      return {
        ok: langs.length > 0,
        details: `Judge0 connected (${langs.length} languages discovered)`,
      };
    } catch (err) {
      return {
        ok: false,
        details: err instanceof Error ? err.message : "Judge0 unreachable",
      };
    }
  }
}
