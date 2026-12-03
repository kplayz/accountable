import { execSync } from "node:child_process";
import path from "node:path";
import { test as base, expect } from "@playwright/test";
import { E2E_DB } from "./playwright.config";

const root = path.resolve(__dirname, "..");
const REAL_DB = path.resolve(root, "data", "accountable.db");

if (path.resolve(E2E_DB) === REAL_DB) {
  throw new Error("The end-to-end tests must not use data/accountable.db.");
}

/** Resets the e2e database to the sample data, the same way a user would. */
export function resetData() {
  execSync("npm run seed", {
    cwd: root,
    env: { ...process.env, ACCOUNTABLE_DB: E2E_DB },
    stdio: "pipe",
  });
}

type Fixtures = {
  /** Console messages a test expects, such as the error a held-back failed save logs. */
  allowConsole: RegExp[];
  freshData: void;
};

export const test = base.extend<Fixtures>({
  allowConsole: [[], { option: true }],

  // Every test starts from fresh sample data.
  freshData: [
    async ({}, use) => {
      resetData();
      await use();
    },
    { auto: true },
  ],

  // Any console error or warning, uncaught error, or request off the computer fails the test.
  page: async ({ page, allowConsole }, use) => {
    const problems: string[] = [];
    page.on("console", (message) => {
      const type = message.type();
      if (type !== "error" && type !== "warning") return;
      const text = message.text();
      if (allowConsole.some((pattern) => pattern.test(text))) return;
      problems.push(`${type}: ${text}`);
    });
    page.on("pageerror", (error) => problems.push(`page error: ${error.message}`));
    page.on("request", (request) => {
      const url = new URL(request.url());
      if (!["http:", "https:", "ws:", "wss:"].includes(url.protocol)) return;
      if (url.hostname !== "127.0.0.1" && url.hostname !== "localhost") {
        problems.push(`request off the computer: ${request.url()}`);
      }
    });
    await use(page);
    expect(problems, "console errors, warnings or requests off the computer").toEqual([]);
  },
});

export { expect };
