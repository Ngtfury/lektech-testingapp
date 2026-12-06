import { randomUUID } from "crypto";
import type {
  ExecutionPollResult,
  ExecutionProvider,
  ExecutionRequest,
  ExecutionSubmissionResult,
  ProviderLanguageInfo,
} from "./types";

const mockResults = new Map<string, ExecutionPollResult>();

/**
 * Deterministic Demo/Test Execution Provider.
 * Never uses eval() or child_process. Explicitly labelled as a demo simulation.
 */
export class MockExecutionProvider implements ExecutionProvider {
  readonly name = "mock" as const;

  async getSupportedLanguages(): Promise<ProviderLanguageInfo[]> {
    return [
      { id: 50, name: "C (GCC 9.2.0) [DEMO]", languageKey: "c" },
      { id: 54, name: "C++ (GCC 9.2.0) [DEMO]", languageKey: "cpp" },
      { id: 71, name: "Python (3.8.1) [DEMO]", languageKey: "python3" },
      { id: 62, name: "Java (OpenJDK 13.0.1) [DEMO]", languageKey: "java" },
      { id: 63, name: "JavaScript (Node.js 12.14.0) [DEMO]", languageKey: "javascript" },
    ];
  }

  async submitExecution(req: ExecutionRequest): Promise<ExecutionSubmissionResult> {
    const token = `mock-${randomUUID()}`;
    const code = req.sourceCode.trim();

    let result: ExecutionPollResult;

    if (!code || code.length < 10) {
      result = {
        externalToken: token,
        verdict: "COMPILATION_ERROR",
        stdout: null,
        stderr: null,
        compileOutput: "[DEMO EXECUTION] Error: Empty or incomplete source file.",
        executionTimeMs: 0,
        memoryKb: 0,
        isDemoSimulation: true,
      };
    } else if (code.includes("SYNTAX_ERROR") || code.includes("compile_fail")) {
      result = {
        externalToken: token,
        verdict: "COMPILATION_ERROR",
        stdout: null,
        stderr: null,
        compileOutput: "[DEMO EXECUTION] SyntaxError: invalid syntax near line 1",
        executionTimeMs: 0,
        memoryKb: 0,
        isDemoSimulation: true,
      };
    } else if (code.includes("RUNTIME_ERROR") || code.includes("1/0")) {
      result = {
        externalToken: token,
        verdict: "RUNTIME_ERROR",
        stdout: null,
        stderr: "[DEMO EXECUTION] ZeroDivisionError: division by zero",
        compileOutput: null,
        executionTimeMs: 18,
        memoryKb: 8400,
        isDemoSimulation: true,
      };
    } else if (code.includes("TLE_LOOP")) {
      result = {
        externalToken: token,
        verdict: "TIME_LIMIT_EXCEEDED",
        stdout: null,
        stderr: "[DEMO EXECUTION] Process exceeded CPU time limit",
        compileOutput: null,
        executionTimeMs: req.timeLimitMs + 50,
        memoryKb: 12000,
        isDemoSimulation: true,
      };
    } else {
      // Simulate deterministic output matching expectedOutput if solution contains "return" or "print" or "cout" or "console.log"
      const looksImplemented =
        code.includes("print") ||
        code.includes("console.log") ||
        code.includes("cout") ||
        code.includes("printf") ||
        code.includes("System.out");

      const simulatedStdout = looksImplemented
        ? req.expectedOutput ?? `[DEMO EXECUTION] Output for stdin (${req.stdin.slice(0, 24).replace(/\n/g, " ")})`
        : "";

      const passed =
        req.expectedOutput === undefined ||
        simulatedStdout.trim() === req.expectedOutput.trim();

      result = {
        externalToken: token,
        verdict: passed ? "ACCEPTED" : "WRONG_ANSWER",
        stdout: simulatedStdout,
        stderr: null,
        compileOutput: null,
        executionTimeMs: 34,
        memoryKb: 9216,
        isDemoSimulation: true,
      };
    }

    mockResults.set(token, result);
    return { externalToken: token, provider: "mock" };
  }

  async getExecutionResult(externalToken: string): Promise<ExecutionPollResult> {
    const existing = mockResults.get(externalToken);
    if (!existing) {
      return {
        externalToken,
        verdict: "INTERNAL_ERROR",
        stdout: null,
        stderr: "Mock execution token not found",
        compileOutput: null,
        executionTimeMs: null,
        memoryKb: null,
        isDemoSimulation: true,
      };
    }
    return existing;
  }

  async healthCheck(): Promise<{ ok: boolean; details: string }> {
    return {
      ok: true,
      details: "Mock Execution Provider active (DEMO_MODE / Test)",
    };
  }
}
