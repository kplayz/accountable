import { execSync } from "node:child_process";
import path from "node:path";
import { test as base, expect, type Page } from "@playwright/test";
import { PEOPLE, type Person, SESSION_KEY, tokenFor } from "./helpers";
import { APP_URL, BUILT_APP_URL, E2E_DB } from "./playwright.config";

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

/** The browser's storage with a person's stand-in sign-in, on the dev server and the build. */
async function signedInStorage(person: Person) {
  const session = JSON.stringify({ token: await tokenFor(person) });
  return {
    cookies: [],
    origins: [APP_URL, BUILT_APP_URL].map((origin) => ({
      origin,
      localStorage: [{ name: SESSION_KEY, value: session }],
    })),
  };
}

/**
 * Signs the page in as another made-up person mid-test, as if they'd signed in on this browser:
 * their sign-in replaces the one in the page's storage, and the page loads again.
 */
export async function signInAs(page: Page, person: Person) {
  const session = JSON.stringify({ token: await tokenFor(person) });
  if (page.url() === "about:blank") await page.goto("/"); // storage belongs to the app's address
  await page.evaluate(([key, value]) => localStorage.setItem(key, value), [SESSION_KEY, session]);
  await page.reload();
}

type Fixtures = {
  /** Console messages a test expects, such as the error a held-back failed save logs. */
  allowConsole: RegExp[];
  /** Starts the test signed in as Priya Shah. The tests of signing in and out turn it off. */
  signedIn: boolean;
  freshData: void;
};

export const test = base.extend<Fixtures>({
  allowConsole: [[], { option: true }],
  signedIn: [true, { option: true }],

  // storageState fills the browser's storage once, as the test's browser starts. addInitScript
  // would put the sign-in back on every load, so a test of Sign out would sign straight back in
  // (Risk 22).
  storageState: async ({ signedIn }, use) => {
    await use(signedIn ? await signedInStorage(PEOPLE.priya) : undefined);
  },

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
