import type { QuestionComparisonMode, TestCase } from "@/types/domain";

export function compareOutputs(params: {
  actual: string | null;
  expected: string;
  mode: QuestionComparisonMode;
  numericTolerance?: number | null;
}): boolean {
  if (params.actual === null || params.actual === undefined) return false;

  if (params.mode === "EXACT") {
    return params.actual === params.expected;
  }

  if (params.mode === "NORMALIZED_WHITESPACE") {
    const normalize = (s: string) =>
      s
        .replace(/\r\n/g, "\n")
        .split("\n")
        .map((line) => line.trimEnd())
        .join("\n")
        .trim();
    return normalize(params.actual) === normalize(params.expected);
  }

  // NUMERIC_TOLERANCE
  const tol = params.numericTolerance ?? 1e-6;
  const actualTokens = params.actual.trim().split(/\s+/);
  const expectedTokens = params.expected.trim().split(/\s+/);
  if (actualTokens.length !== expectedTokens.length) return false;

  for (let i = 0; i < expectedTokens.length; i++) {
    const aNum = Number(actualTokens[i]);
    const eNum = Number(expectedTokens[i]);
    if (Number.isNaN(aNum) || Number.isNaN(eNum)) {
      if (actualTokens[i] !== expectedTokens[i]) return false;
    } else if (Math.abs(aNum - eNum) > tol) {
      return false;
    }
  }
  return true;
}

export function calculateWeightedScore(params: {
  testCases: Array<Pick<TestCase, "id" | "weight">>;
  passedTestCaseIds: Set<string>;
  maxMarks: number;
}): number {
  const totalWeight = params.testCases.reduce((sum, tc) => sum + tc.weight, 0);
  if (totalWeight <= 0) return 0;

  const passedWeight = params.testCases
    .filter((tc) => params.passedTestCaseIds.has(tc.id))
    .reduce((sum, tc) => sum + tc.weight, 0);

  return Math.round((passedWeight / totalWeight) * params.maxMarks * 100) / 100;
}

export function computeLetterGrade(percentage: number): string {
  if (percentage >= 90) return "A+";
  if (percentage >= 80) return "A";
  if (percentage >= 70) return "B+";
  if (percentage >= 60) return "B";
  if (percentage >= 50) return "C";
  if (percentage >= 40) return "D";
  return "F";
}
