// Playwright "storyline" harness (Phase 12). Run from book-buddha/:  npx playwright test
// Needs no install: @playwright/test and its Chromium are already on this PC.
// Every run rebuilds the API, starts it on port 3110 with a FRESH throwaway database
// (temp folder), and starts the web app on port 5290 pointed at that API.
import { defineConfig, devices } from "@playwright/test";
import { mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";

// Playwright re-loads this file in each worker: compute the path once, share it via env.
process.env.BB_STORY_DB ??= join(tmpdir(), `bb-story-${Date.now()}`, "story.db");
const dbPath = process.env.BB_STORY_DB;
mkdirSync(dirname(dbPath), { recursive: true });

export default defineConfig({
  testDir: "web/e2e/story",
  testMatch: "**/*.story.ts",
  workers: 1,
  fullyParallel: false,
  retries: 0,
  reporter: "list",
  timeout: 10 * 60 * 1000,
  expect: { timeout: 15_000 },
  use: {
    baseURL: "http://localhost:5290",
    trace: "retain-on-failure",
    viewport: { width: 1280, height: 800 },
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"], viewport: { width: 1280, height: 800 } } }],
  webServer: [
    {
      command: "npx tsc -p . && node dist/api/main.js",
      url: "http://127.0.0.1:3110/health",
      reuseExistingServer: false,
      timeout: 180_000,
      env: { BOOK_BUDDHA_DATABASE: dbPath, BOOK_BUDDHA_PORT: "3110" },
    },
    {
      command: "node node_modules/vite/bin/vite.js --port 5290 --strictPort",
      url: "http://localhost:5290",
      reuseExistingServer: false,
      timeout: 120_000,
      env: { BOOK_BUDDHA_API_URL: "http://127.0.0.1:3110" },
    },
  ],
});
