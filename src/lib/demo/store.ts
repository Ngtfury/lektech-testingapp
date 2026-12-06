import fs from "fs";
import os from "os";
import path from "path";
import { createInitialDemoState, type DemoState } from "./seed-data";

// Store outside .next/ so Next.js dev/Turbopack/Webpack watchers never panic on state writes
const STATE_FILE = path.join(os.tmpdir(), "lektech-internships-demo-state.json");

const globalForDemo = globalThis as unknown as {
  __lektechDemoState?: DemoState;
};

export function getDemoState(): DemoState {
  if (globalForDemo.__lektechDemoState) {
    return globalForDemo.__lektechDemoState;
  }

  try {
    if (fs.existsSync(STATE_FILE)) {
      const raw = fs.readFileSync(STATE_FILE, "utf-8");
      const parsed = JSON.parse(raw) as DemoState;
      globalForDemo.__lektechDemoState = parsed;
      return parsed;
    }
  } catch {
    // Fallback to fresh initial state
  }

  const initial = createInitialDemoState();
  globalForDemo.__lektechDemoState = initial;
  saveDemoState(initial);
  return initial;
}

export function saveDemoState(state: DemoState): void {
  globalForDemo.__lektechDemoState = state;
  try {
    const dir = path.dirname(STATE_FILE);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    fs.writeFileSync(STATE_FILE, JSON.stringify(state, null, 2), "utf-8");
  } catch {
    // Ignore read-only filesystem in edge/serverless preview if applicable
  }
}

export function resetDemoState(): DemoState {
  const initial = createInitialDemoState();
  saveDemoState(initial);
  return initial;
}
