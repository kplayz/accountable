import path from "node:path";
import { defineConfig } from "@playwright/test";

const root = path.resolve(__dirname, "..");

/** The end-to-end tests' own database. Never data/accountable.db. */
export const E2E_DB = path.resolve(__dirname, ".tmp", "accountable-e2e.db");
export const API_URL = "http://127.0.0.1:8100";
export const APP_URL = "http://127.0.0.1:5180";
/** A production build of the frontend, for timing screens without React's development mode. */
export const BUILT_APP_URL = "http://127.0.0.1:5181";
const BUILT_DIR = path.resolve(__dirname, ".tmp", "dist");
/** The HTML report, written only on CI. */
const REPORT_DIR = path.resolve(__dirname, ".tmp", "report");

export default defineConfig({
  testDir: ".",
  testMatch: "*.spec.ts",
  workers: 1,
  fullyParallel: false,
  forbidOnly: true,
  retries: 0,
  timeout: 45_000,
  expect: { timeout: 7_000 },
  // With CI set, also an HTML report with the traces of failed tests. The workflow no longer runs these tests.
  reporter: process.env.CI
    ? [["list"], ["html", { outputFolder: REPORT_DIR, open: "never" }]]
    : [["list"]],
  outputDir: path.resolve(__dirname, ".tmp", "results"),
  use: {
    baseURL: APP_URL,
    channel: "chrome",
    viewport: { width: 1440, height: 900 },
    trace: "retain-on-failure",
  },
  webServer: [
    {
      command: `uv run python -m backend.seed && uv run uvicorn backend.main:app --host 127.0.0.1 --port 8100`,
      cwd: root,
      url: `${API_URL}/api/health`,
      env: { ACCOUNTABLE_DB: E2E_DB },
      reuseExistingServer: false,
      timeout: 120_000,
      stdout: "ignore",
    },
    {
      command: "npm run dev -w frontend -- --port 5180 --strictPort --mode e2e",
      cwd: root,
      url: APP_URL,
      env: { ACCOUNTABLE_API_PORT: "8100" },
      reuseExistingServer: false,
      timeout: 120_000,
    },
    {
      command: `npx vite build --outDir "${BUILT_DIR}" --emptyOutDir --logLevel warn && npx vite preview --outDir "${BUILT_DIR}" --port 5181 --strictPort`,
      cwd: path.resolve(root, "frontend"),
      url: BUILT_APP_URL,
      env: { ACCOUNTABLE_API_PORT: "8100" },
      reuseExistingServer: false,
      timeout: 120_000,
    },
  ],
});
