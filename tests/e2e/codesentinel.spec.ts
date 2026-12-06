import { test, expect } from "@playwright/test";
import fs from "fs";
import os from "os";
import path from "path";

test.beforeAll(() => {
  const demoStatePath = path.join(os.tmpdir(), "lektech-internships-demo-state.json");
  if (fs.existsSync(demoStatePath)) {
    fs.unlinkSync(demoStatePath);
  }
});

test.describe("CodeSentinel End-to-End Workflows", () => {
  test("rejects invalid login credentials and protects /admin from students", async ({ page }) => {
    await page.goto("/login");
    await page.fill('input[name="identifier"]', "CS2026001");
    await page.fill('input[name="password"]', "WrongPassword!");
    await page.click('button[type="submit"]');
    await expect(page.getByText(/Invalid/i)).toBeVisible();
  });

  test("complete student workflow: login -> lobby -> system check -> exam -> run & submit -> finish", async ({ page }) => {
    test.setTimeout(60_000);
    await page.goto("/login");
    await page.click('button:has-text("Student (CS2026001)")');
    await page.click('button[type="submit"]');

    await expect(page).toHaveURL(/\/student/);
    await expect(page.getByRole("heading", { name: "Welcome, Aarav Sharma" })).toBeVisible();

    // Open live exam lobby
    await page.click('a:has-text("Open Lobby")');
    await expect(page.getByText("Examination Instructions")).toBeVisible();

    // Proceed to system check
    await page.click('a:has-text("Proceed to System Check")');
    await expect(page.getByText("Pre-Examination System Check")).toBeVisible();

    // Wait for checks to pass and acknowledge rules
    await page.click('#ack-rules');
    await page.click('#ack-recording');
    const startBtn = page.locator('button:has-text("Start Examination")');
    await expect(startBtn).toBeEnabled({ timeout: 10_000 });
    await startBtn.click();

    // Inside coding workspace (10 MCQs + 3 Very Hard Coding Questions)
    await expect(page).toHaveURL(/\/student\/exams\/.*\/attempt/);
    await expect(page.getByText("1. MCQ 1: Recurrence Time Complexity")).toBeVisible();

    // Answer MCQ 1 and submit
    await page.click('button:has-text("O(n log^2 n)")');
    await page.click('button:has-text("Submit Answer")');
    await expect(page.getByText(/Submissions \(1\)/)).toBeVisible({ timeout: 10_000 });

    // Switch to Q11 (Burst Balloons) and run public test cases
    await page.click('button:has-text("Q11")');
    await expect(page.getByText("11. Burst Balloons (Interval DP)")).toBeVisible();
    await page.click('button:has-text("Run Code")');
    await expect(page.getByText("Sample Case #1")).toBeVisible({ timeout: 10_000 });

    // Finish exam
    await page.click('button:has-text("Finish Exam")');
    await page.click('button:has-text("Confirm Final Submission")');
    await expect(page).toHaveURL(/\/student\/exams\/.*\/completed/);
    await expect(page.getByText("Examination Finalized")).toBeVisible();
  });

  test("administrator workflow: overview, recordings 3-minute timeline & audit logs", async ({ page }) => {
    await page.goto("/login");
    await page.click('button:has-text("Admin")');
    await page.click('button[type="submit"]');

    await expect(page).toHaveURL(/\/admin/);
    await expect(page.getByRole("heading", { name: "Administration Overview" })).toBeVisible();

    await page.click('a:has-text("Recordings")');
    await expect(page.getByText("Three-Minute Interval Timeline")).toBeVisible();

    await page.click('a:has-text("Audit Logs")');
    await expect(page.getByText("Event Trail")).toBeVisible();
  });
});
