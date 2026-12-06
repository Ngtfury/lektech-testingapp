import type { Question, SupportedLanguage } from "@/types/domain";

const DEFAULT_STARTERS = (fnHint: string): Record<SupportedLanguage, string> => ({
  python3: `import sys\n\ndef solve():\n    data = sys.stdin.read().split()\n    if not data:\n        return\n    # ${fnHint}\n\nif __name__ == '__main__':\n    solve()\n`,
  javascript: `'use strict';\nconst fs = require('fs');\nconst data = fs.readFileSync(0, 'utf-8').trim().split(/\\s+/);\n// ${fnHint}\n`,
  cpp: `#include <bits/stdc++.h>\nusing namespace std;\n\nint main() {\n    ios::sync_with_stdio(false);\n    cin.tie(nullptr);\n    // ${fnHint}\n    return 0;\n}\n`,
  c: `#include <stdio.h>\n#include <stdlib.h>\n\nint main() {\n    // ${fnHint}\n    return 0;\n}\n`,
  java: `import java.io.*;\nimport java.util.*;\n\npublic class Main {\n    public static void main(String[] args) throws Exception {\n        // ${fnHint}\n    }\n}\n`,
});

export interface SeedQuestionInput {
  id: string;
  versionId: string;
  questionType: "CODING" | "MCQ";
  title: string;
  slug: string;
  description: string;
  difficulty: "EASY" | "MEDIUM" | "HARD";
  topicTags: string[];
  inputFormat: string;
  outputFormat: string;
  constraints: string;
  examples: Array<{ input: string; output: string; explanation?: string }>;
  mcqOptions?: string[];
  correctOptionIndex?: number;
  maxMarks: number;
  timeLimitMs: number;
  memoryLimitKb: number;
  starterTemplates: Record<SupportedLanguage, string>;
  testCases: Array<{
    input: string;
    expectedOutput: string;
    isHidden: boolean;
    weight: number;
  }>;
}

export const PRODUCTION_QUESTIONS: SeedQuestionInput[] = [
  // === 10 PROGRAMMING MCQ QUESTIONS ===
  {
    id: "33333333-3333-4333-8333-333333333101",
    versionId: "44444444-4444-4444-8444-444444444101",
    questionType: "MCQ",
    title: "MCQ 1: Recurrence Time Complexity",
    slug: "mcq-recurrence-master-theorem",
    description:
      "What is the tight asymptotic time complexity of the recurrence relation:\n\n`T(n) = 2T(n/2) + n log n` with `T(1) = O(1)`?",
    difficulty: "MEDIUM",
    topicTags: ["Algorithms", "Master Theorem"],
    inputFormat: "",
    outputFormat: "",
    constraints: "",
    examples: [],
    mcqOptions: [
      "O(n log n)",
      "O(n log^2 n)",
      "O(n^2)",
      "O(n sqrt(n))",
    ],
    correctOptionIndex: 1,
    maxMarks: 2,
    timeLimitMs: 1000,
    memoryLimitKb: 65536,
    starterTemplates: DEFAULT_STARTERS("MCQ"),
    testCases: [],
  },
  {
    id: "33333333-3333-4333-8333-333333333102",
    versionId: "44444444-4444-4444-8444-444444444102",
    questionType: "MCQ",
    title: "MCQ 2: JavaScript Event Loop Execution Order",
    slug: "mcq-js-event-loop",
    description:
      "What is the exact console output of the following JavaScript snippet?\n\n```js\nconsole.log('A');\nsetTimeout(() => console.log('B'), 0);\nPromise.resolve().then(() => console.log('C'));\nconsole.log('D');\n```",
    difficulty: "MEDIUM",
    topicTags: ["JavaScript", "Concurrency"],
    inputFormat: "",
    outputFormat: "",
    constraints: "",
    examples: [],
    mcqOptions: [
      "A, B, C, D",
      "A, D, B, C",
      "A, D, C, B",
      "A, C, D, B",
    ],
    correctOptionIndex: 2,
    maxMarks: 2,
    timeLimitMs: 1000,
    memoryLimitKb: 65536,
    starterTemplates: DEFAULT_STARTERS("MCQ"),
    testCases: [],
  },
  {
    id: "33333333-3333-4333-8333-333333333103",
    versionId: "44444444-4444-4444-8444-444444444103",
    questionType: "MCQ",
    title: "MCQ 3: 0/1 Knapsack 1D DP Iteration Order",
    slug: "mcq-knapsack-1d-dp",
    description:
      "When optimizing 0/1 Knapsack from a 2D `dp[i][w]` table to a 1D `dp[w]` array, why must the inner capacity loop iterate backwards from `W` down to `weight[i]`?",
    difficulty: "MEDIUM",
    topicTags: ["Dynamic Programming"],
    inputFormat: "",
    outputFormat: "",
    constraints: "",
    examples: [],
    mcqOptions: [
      "To improve CPU cache spatial locality",
      "To ensure each item is considered at most once (avoiding Unbounded Knapsack transitions)",
      "To prevent integer overflow on negative weights",
      "Because backwards loops execute in fewer instructions",
    ],
    correctOptionIndex: 1,
    maxMarks: 2,
    timeLimitMs: 1000,
    memoryLimitKb: 65536,
    starterTemplates: DEFAULT_STARTERS("MCQ"),
    testCases: [],
  },
  {
    id: "33333333-3333-4333-8333-333333333104",
    versionId: "44444444-4444-4444-8444-444444444104",
    questionType: "MCQ",
    title: "MCQ 4: PostgreSQL Transaction Isolation",
    slug: "mcq-sql-isolation-levels",
    description:
      "Which SQL transaction anomaly can still occur under `READ COMMITTED` in PostgreSQL, but is prevented under `REPEATABLE READ` (Snapshot Isolation)?",
    difficulty: "HARD",
    topicTags: ["Databases", "PostgreSQL"],
    inputFormat: "",
    outputFormat: "",
    constraints: "",
    examples: [],
    mcqOptions: [
      "Dirty Read",
      "Non-Repeatable Read",
      "Write Skew",
      "Lost Update via Explicit Row Lock",
    ],
    correctOptionIndex: 1,
    maxMarks: 2,
    timeLimitMs: 1000,
    memoryLimitKb: 65536,
    starterTemplates: DEFAULT_STARTERS("MCQ"),
    testCases: [],
  },
  {
    id: "33333333-3333-4333-8333-333333333105",
    versionId: "44444444-4444-4444-8444-444444444105",
    questionType: "MCQ",
    title: "MCQ 5: Bit Manipulation — Clear Lowest Set Bit",
    slug: "mcq-bit-manipulation-lowest-set",
    description:
      "For a positive 32-bit unsigned integer `n`, what does the expression `n & (n - 1)` compute?",
    difficulty: "EASY",
    topicTags: ["Bit Manipulation"],
    inputFormat: "",
    outputFormat: "",
    constraints: "",
    examples: [],
    mcqOptions: [
      "Sets the lowest unset bit of n to 1",
      "Clears the rightmost (least significant) set bit of n",
      "Isolates the rightmost set bit of n",
      "Checks whether n is an odd number",
    ],
    correctOptionIndex: 1,
    maxMarks: 2,
    timeLimitMs: 1000,
    memoryLimitKb: 65536,
    starterTemplates: DEFAULT_STARTERS("MCQ"),
    testCases: [],
  },
  {
    id: "33333333-3333-4333-8333-333333333106",
    versionId: "44444444-4444-4444-8444-444444444106",
    questionType: "MCQ",
    title: "MCQ 6: C++ Virtual Destructors",
    slug: "mcq-cpp-virtual-destructor",
    description:
      "What happens when you `delete` a derived-class object through a base-class pointer whose destructor is NOT declared `virtual`?",
    difficulty: "MEDIUM",
    topicTags: ["C++", "Memory Management"],
    inputFormat: "",
    outputFormat: "",
    constraints: "",
    examples: [],
    mcqOptions: [
      "The compiler automatically promotes the base destructor to virtual",
      "Both destructors are called in reverse order safely",
      "Undefined behavior (typically only the base destructor runs, leaking derived resources)",
      "A runtime std::bad_cast exception is thrown",
    ],
    correctOptionIndex: 2,
    maxMarks: 2,
    timeLimitMs: 1000,
    memoryLimitKb: 65536,
    starterTemplates: DEFAULT_STARTERS("MCQ"),
    testCases: [],
  },
  {
    id: "33333333-3333-4333-8333-333333333107",
    versionId: "44444444-4444-4444-8444-444444444107",
    questionType: "MCQ",
    title: "MCQ 7: Web Security — HttpOnly Cookies",
    slug: "mcq-web-security-httponly",
    description:
      "Which attack vector is directly mitigated by marking a session cookie with the `HttpOnly` attribute?",
    difficulty: "EASY",
    topicTags: ["Security", "Web"],
    inputFormat: "",
    outputFormat: "",
    constraints: "",
    examples: [],
    mcqOptions: [
      "SQL Injection",
      "Reading the session cookie via document.cookie during an XSS attack",
      "Man-in-the-middle TLS downgrade",
      "Cross-Site Request Forgery (CSRF) on form POSTs",
    ],
    correctOptionIndex: 1,
    maxMarks: 2,
    timeLimitMs: 1000,
    memoryLimitKb: 65536,
    starterTemplates: DEFAULT_STARTERS("MCQ"),
    testCases: [],
  },
  {
    id: "33333333-3333-4333-8333-333333333108",
    versionId: "44444444-4444-4444-8444-444444444108",
    questionType: "MCQ",
    title: "MCQ 8: Graph Algorithms — Bellman-Ford vs Dijkstra",
    slug: "mcq-graph-shortest-paths",
    description:
      "Why does standard Dijkstra's algorithm fail on graphs containing negative-weight edges even if there are no negative cycles?",
    difficulty: "MEDIUM",
    topicTags: ["Graphs", "Shortest Path"],
    inputFormat: "",
    outputFormat: "",
    constraints: "",
    examples: [],
    mcqOptions: [
      "Priority queues cannot store negative numbers",
      "Dijkstra greedily finalizes the minimum-distance vertex assuming future paths cannot decrease its distance",
      "Bellman-Ford uses DFS while Dijkstra uses BFS",
      "Negative edges always cause infinite loops in adjacency lists",
    ],
    correctOptionIndex: 1,
    maxMarks: 2,
    timeLimitMs: 1000,
    memoryLimitKb: 65536,
    starterTemplates: DEFAULT_STARTERS("MCQ"),
    testCases: [],
  },
  {
    id: "33333333-3333-4333-8333-333333333109",
    versionId: "44444444-4444-4444-8444-444444444109",
    questionType: "MCQ",
    title: "MCQ 9: Deadlock Prevention via Lock Ordering",
    slug: "mcq-os-deadlock-coffman",
    description:
      "Enforcing a strict global ascending order in which threads must acquire mutexes breaks which Coffman deadlock condition?",
    difficulty: "MEDIUM",
    topicTags: ["Operating Systems", "Concurrency"],
    inputFormat: "",
    outputFormat: "",
    constraints: "",
    examples: [],
    mcqOptions: [
      "Mutual Exclusion",
      "Hold and Wait",
      "No Preemption",
      "Circular Wait",
    ],
    correctOptionIndex: 3,
    maxMarks: 2,
    timeLimitMs: 1000,
    memoryLimitKb: 65536,
    starterTemplates: DEFAULT_STARTERS("MCQ"),
    testCases: [],
  },
  {
    id: "33333333-3333-4333-8333-333333333110",
    versionId: "44444444-4444-4444-8444-444444444110",
    questionType: "MCQ",
    title: "MCQ 10: Hash Table Open Addressing",
    slug: "mcq-hash-table-clustering",
    description:
      "In open-addressing hash tables, which probing strategy eliminates primary clustering while still suffering from secondary clustering?",
    difficulty: "HARD",
    topicTags: ["Data Structures", "Hashing"],
    inputFormat: "",
    outputFormat: "",
    constraints: "",
    examples: [],
    mcqOptions: [
      "Linear Probing",
      "Quadratic Probing",
      "Separate Chaining",
      "Cuckoo Hashing",
    ],
    correctOptionIndex: 1,
    maxMarks: 2,
    timeLimitMs: 1000,
    memoryLimitKb: 65536,
    starterTemplates: DEFAULT_STARTERS("MCQ"),
    testCases: [],
  },

  // === 3 VERY VERY HARD PROGRAMMING QUESTIONS ===
  {
    id: "33333333-3333-4333-8333-333333333201",
    versionId: "44444444-4444-4444-8444-444444444201",
    questionType: "CODING",
    title: "Burst Balloons (Interval DP)",
    slug: "hard-burst-balloons",
    description:
      "You are given `n` balloons, indexed from `0` to `n - 1`. Each balloon is painted with a number on it represented by an array `nums`.\n\nYou are asked to burst all the balloons. If you burst the `i`-th balloon, you will get `nums[i - 1] * nums[i] * nums[i + 1]` coins. If `i - 1` or `i + 1` goes out of bounds of the array, then treat it as if there is a balloon with a `1` painted on it.\n\nReturn the maximum coins you can collect by bursting the balloons wisely.",
    difficulty: "HARD",
    topicTags: ["Interval DP", "Dynamic Programming"],
    inputFormat: "First line: integer N.\nSecond line: N space-separated integers.",
    outputFormat: "Single integer: maximum coins obtainable.",
    constraints: "1 <= N <= 300\n0 <= nums[i] <= 100",
    examples: [
      {
        input: "4\n3 1 5 8",
        output: "167",
        explanation: "Burst 1 -> 3*1*5=15, burst 5 -> 3*5*8=120, burst 3 -> 1*3*8=24, burst 8 -> 1*8*1=8. Total = 167.",
      },
      {
        input: "2\n1 5",
        output: "10",
      },
    ],
    maxMarks: 30,
    timeLimitMs: 2500,
    memoryLimitKb: 262144,
    starterTemplates: DEFAULT_STARTERS("Read N and nums[], compute max burst coins using Interval DP"),
    testCases: [
      { input: "4\n3 1 5 8", expectedOutput: "167", isHidden: false, weight: 2 },
      { input: "2\n1 5", expectedOutput: "10", isHidden: false, weight: 2 },
      { input: "1\n9", expectedOutput: "9", isHidden: true, weight: 3 },
      { input: "5\n7 9 8 0 7", expectedOutput: "1654", isHidden: true, weight: 4 },
      { input: "6\n2 4 6 8 10 12", expectedOutput: "2424", isHidden: true, weight: 5 },
      { input: "4\n0 0 0 0", expectedOutput: "0", isHidden: true, weight: 4 },
    ],
  },
  {
    id: "33333333-3333-4333-8333-333333333202",
    versionId: "44444444-4444-4444-8444-444444444202",
    questionType: "CODING",
    title: "Shortest Path in Grid with Obstacle Elimination",
    slug: "hard-shortest-path-obstacle-elimination",
    description:
      "You are given an `m x n` integer matrix `grid` where each cell is either `0` (empty) or `1` (obstacle). You can move up, down, left, or right from and to an empty cell in one step.\n\nReturn the minimum number of steps to walk from the upper-left corner `(0, 0)` to the lower-right corner `(m - 1, n - 1)` given that you can eliminate at most `k` obstacles. If it is not possible to find such a walk, print `-1`.",
    difficulty: "HARD",
    topicTags: ["BFS", "Shortest Path", "State Space Search"],
    inputFormat: "First line: three integers M, N, K.\nNext M lines: N space-separated integers (0 or 1).",
    outputFormat: "Single integer: minimum steps or -1.",
    constraints: "1 <= M, N <= 40\n0 <= K <= M * N",
    examples: [
      {
        input: "5 3 1\n0 0 0\n1 1 0\n0 0 0\n0 1 1\n0 0 0",
        output: "6",
        explanation: "Eliminating obstacle at (3,2) gives shortest path of length 6.",
      },
      {
        input: "3 3 1\n0 1 1\n1 1 1\n1 0 0",
        output: "-1",
      },
    ],
    maxMarks: 30,
    timeLimitMs: 2500,
    memoryLimitKb: 262144,
    starterTemplates: DEFAULT_STARTERS("Read M, N, K and grid, run 3D state BFS tracking remaining k"),
    testCases: [
      { input: "5 3 1\n0 0 0\n1 1 0\n0 0 0\n0 1 1\n0 0 0", expectedOutput: "6", isHidden: false, weight: 2 },
      { input: "3 3 1\n0 1 1\n1 1 1\n1 0 0", expectedOutput: "-1", isHidden: false, weight: 2 },
      { input: "1 1 0\n0", expectedOutput: "0", isHidden: true, weight: 3 },
      { input: "3 3 2\n0 1 1\n1 1 1\n1 0 0", expectedOutput: "4", isHidden: true, weight: 4 },
      { input: "4 4 1\n0 1 0 0\n0 1 0 1\n0 0 1 0\n1 1 1 0", expectedOutput: "6", isHidden: true, weight: 5 },
      { input: "2 3 0\n0 1 0\n0 0 0", expectedOutput: "3", isHidden: true, weight: 4 },
    ],
  },
  {
    id: "33333333-3333-4333-8333-333333333203",
    versionId: "44444444-4444-4444-8444-444444444203",
    questionType: "CODING",
    title: "Ways to Reorder Array to Get Same BST",
    slug: "hard-ways-to-reorder-same-bst",
    description:
      "Given an array `nums` that represents a permutation of integers from `1` to `n`. We are going to construct a Binary Search Tree (BST) by inserting the elements of `nums` in order into an initially empty BST.\n\nFind the number of different ways to reorder `nums` so that the constructed BST is identical to that formed from the original array `nums`.\n\nSince the answer may be very large, print it modulo `10^9 + 7` (1000000007).",
    difficulty: "HARD",
    topicTags: ["Combinatorics", "BST", "Divide and Conquer"],
    inputFormat: "First line: integer N.\nSecond line: N space-separated distinct integers (a permutation of 1..N).",
    outputFormat: "Single integer: number of ways modulo 1000000007.",
    constraints: "1 <= N <= 1000",
    examples: [
      {
        input: "3\n2 1 3",
        output: "1",
        explanation: "Only [2, 3, 1] produces the same BST as [2, 1, 3].",
      },
      {
        input: "5\n3 4 5 1 2",
        output: "5",
      },
    ],
    maxMarks: 30,
    timeLimitMs: 2500,
    memoryLimitKb: 262144,
    starterTemplates: DEFAULT_STARTERS("Use Pascal's triangle / nCr mod 1e9+7 and divide-and-conquer on BST root"),
    testCases: [
      { input: "3\n2 1 3", expectedOutput: "1", isHidden: false, weight: 2 },
      { input: "5\n3 4 5 1 2", expectedOutput: "5", isHidden: false, weight: 2 },
      { input: "3\n1 2 3", expectedOutput: "0", isHidden: true, weight: 3 },
      { input: "6\n3 1 2 5 4 6", expectedOutput: "19", isHidden: true, weight: 4 },
      { input: "7\n4 2 1 3 6 5 7", expectedOutput: "79", isHidden: true, weight: 5 },
      { input: "1\n1", expectedOutput: "0", isHidden: true, weight: 4 },
    ],
  },
];

export function toDomainQuestion(q: SeedQuestionInput, orgId: string): Question {
  const now = new Date().toISOString();
  return {
    id: q.id,
    organizationId: orgId,
    currentVersionId: q.versionId,
    questionType: q.questionType,
    title: q.title,
    slug: q.slug,
    description: q.description,
    difficulty: q.difficulty,
    topicTags: q.topicTags,
    inputFormat: q.inputFormat,
    outputFormat: q.outputFormat,
    constraints: q.constraints,
    examples: q.examples,
    mcqOptions: q.mcqOptions,
    correctOptionIndex: q.correctOptionIndex,
    maxMarks: q.maxMarks,
    timeLimitMs: q.timeLimitMs,
    memoryLimitKb: q.memoryLimitKb,
    comparisonMode: "NORMALIZED_WHITESPACE",
    supportedLanguages: ["c", "cpp", "python3", "java", "javascript"],
    starterTemplates: q.starterTemplates,
    testCases: q.testCases.map((tc, idx) => ({
      id: `${q.id}-tc-${idx + 1}`,
      questionVersionId: q.versionId,
      input: tc.input,
      expectedOutput: tc.expectedOutput,
      isHidden: tc.isHidden,
      weight: tc.weight,
      orderIndex: idx,
    })),
    versionNumber: 1,
    createdAt: now,
    updatedAt: now,
  };
}
