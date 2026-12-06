import { describe, expect, it } from "vitest";
import { checkRateLimit } from "@/lib/services/rate-limit";
import { sanitizeQuestionHtml } from "@/lib/services/sanitize";
import { MockExecutionProvider } from "@/lib/providers/execution/mock-execution";
import { MockMediaProvider } from "@/lib/providers/media/mock-media";

describe("Security, Sanitization, Rate Limiting & Providers", () => {
  it("strips dangerous XSS scripts from question HTML", () => {
    const dirty = `<p>Solve <strong>Two Sum</strong></p><script>alert("xss")</script><img src=x onerror="alert(1)" />`;
    const clean = sanitizeQuestionHtml(dirty);
    expect(clean).toContain("<strong>Two Sum</strong>");
    expect(clean).not.toContain("<script>");
    expect(clean).not.toContain("onerror");
  });

  it("enforces sliding-window rate limits", () => {
    const key = `test-rl-${Date.now()}`;
    expect(checkRateLimit({ key, maxRequests: 2, windowMs: 10000 }).allowed).toBe(true);
    expect(checkRateLimit({ key, maxRequests: 2, windowMs: 10000 }).allowed).toBe(true);
    expect(checkRateLimit({ key, maxRequests: 2, windowMs: 10000 }).allowed).toBe(false);
  });

  it("handles compilation, runtime, and TLE verdicts in MockExecutionProvider", async () => {
    const exec = new MockExecutionProvider();
    const compileSub = await exec.submitExecution({
      sourceCode: "SYNTAX_ERROR",
      language: "python3",
      stdin: "",
      timeLimitMs: 2000,
      memoryLimitKb: 262144,
    });
    expect((await exec.getExecutionResult(compileSub.externalToken)).verdict).toBe(
      "COMPILATION_ERROR"
    );

    const tleSub = await exec.submitExecution({
      sourceCode: "while True: pass # TLE_LOOP",
      language: "python3",
      stdin: "",
      timeLimitMs: 1000,
      memoryLimitKb: 262144,
    });
    expect((await exec.getExecutionResult(tleSub.externalToken)).verdict).toBe(
      "TIME_LIMIT_EXCEEDED"
    );
  });

  it("rejects invalid LiveKit webhook signatures", async () => {
    const media = new MockMediaProvider();
    await expect(
      media.verifyWebhook('{"event":"egress_ended","id":"evt-1"}', "invalid-sig")
    ).rejects.toThrow("Invalid webhook signature");

    const ok = await media.verifyWebhook(
      '{"event":"egress_ended","id":"evt-1"}',
      "mock-valid-signature"
    );
    expect(ok.event).toBe("egress_ended");
  });
});
