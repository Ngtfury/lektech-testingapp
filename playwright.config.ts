import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: "./tests/e2e",
  fullyParallel: false,
  retries: 0,
  use: {
    baseURL: "http://localhost:3001",
    trace: "on-first-retry",
    viewport: { width: 1280, height: 800 },
  },
  projects: [
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"] },
    },
  ],
  webServer: {
    command: "npx next start -p 3001",
    url: "http://localhost:3001/api/health",
    reuseExistingServer: false,
    timeout: 60_000,
    env: {
      DEMO_MODE: "true",
      NODE_ENV: "production",
    },
  },
});
