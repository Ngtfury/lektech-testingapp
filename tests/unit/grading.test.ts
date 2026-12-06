import { describe, expect, it } from "vitest";
import {
  calculateWeightedScore,
  compareOutputs,
  computeLetterGrade,
} from "@/lib/services/grading";

describe("Grading & Output Comparison Engine", () => {
  it("supports normalized whitespace comparison", () => {
    expect(
      compareOutputs({
        actual: "0 1  \r\n",
        expected: "0 1\n",
        mode: "NORMALIZED_WHITESPACE",
      })
    ).toBe(true);
  });

  it("supports exact comparison", () => {
    expect(
      compareOutputs({
        actual: "0 1 ",
        expected: "0 1",
        mode: "EXACT",
      })
    ).toBe(false);
  });

  it("supports numeric tolerance comparison", () => {
    expect(
      compareOutputs({
        actual: "3.14159",
        expected: "3.14160",
        mode: "NUMERIC_TOLERANCE",
        numericTolerance: 1e-4,
      })
    ).toBe(true);
  });

  it("calculates weighted partial score accurately", () => {
    const score = calculateWeightedScore({
      testCases: [
        { id: "t1", weight: 2 },
        { id: "t2", weight: 3 },
        { id: "t3", weight: 5 },
      ],
      passedTestCaseIds: new Set(["t1", "t2"]),
      maxMarks: 20,
    });
    expect(score).toBe(10);
  });

  it("computes letter grades", () => {
    expect(computeLetterGrade(95)).toBe("A+");
    expect(computeLetterGrade(75)).toBe("B+");
    expect(computeLetterGrade(32)).toBe("F");
  });
});
