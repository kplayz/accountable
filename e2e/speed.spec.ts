import { execSync } from "node:child_process";
import path from "node:path";
import type { Locator, Page } from "@playwright/test";
import { expect, test } from "./fixtures";
import { column } from "./helpers";
import { BUILT_APP_URL, E2E_DB } from "./playwright.config";

// Q3: with the full-size data set (500 organizations, 2,000 contacts, 1,000 deals and 10,000
// activities), every screen is ready within a second of being opened.
//
// Each section is opened from the sidebar with nothing in the browser's cache yet, and each record
// page from its list, the way someone using the app opens them. The clock runs from the click until
// the screen's content is drawn. Every screen is opened once first, with the sample data, so the
// browser has already compiled the app's code, as it has after a first visit: Q3 is about the amount
// of data, not a browser's first start.
//
// This times a production build of the frontend. `npm run dev` runs React in development mode,
// which does several times the work per element: at full size the board's 700 cards take about
// 0.7 to 1.3 seconds there, against 0.35 to 0.7 in the build. The sample data is unaffected.
//
// It runs signed in, as Priya Shah: the fixtures put her sign-in in the build's storage too, so
// every request carries a token and the backend checks each one, as it would for a real visit.

const BUDGET_MS = 1000;

test.use({ baseURL: BUILT_APP_URL });
const root = path.resolve(__dirname, "..");

function loadFullSize() {
  execSync("uv run python -m backend.tests.fullsize", {
    cwd: root,
    env: { ...process.env, ACCOUNTABLE_DB: E2E_DB },
    stdio: "pipe",
  });
}

/** Clicks, then waits until everything in `ready` is drawn, and returns the time in between. */
async function timed(click: Locator, ...ready: Locator[]): Promise<number> {
  const start = performance.now();
  await click.click();
  for (const part of ready) await part.waitFor({ state: "visible" });
  return Math.round(performance.now() - start);
}

/**
 * A fresh copy of the app, open on a page that loads no data, so nothing is cached. It shows only
 * once the saved sign-in is read, not the sign-in screen.
 */
async function freshApp(page: Page) {
  await page.goto("/no-such-page");
  await expect(page.getByRole("heading", { name: "Page not found" })).toBeVisible();
}

function sidebar(page: Page, name: string): Locator {
  return page.getByRole("navigation", { name: "Sections" }).getByRole("link", { name });
}

function pages(page: Page, total: string): Locator {
  return page.getByRole("navigation", { name: "Pages" }).getByText(`1 to 50 of ${total}`);
}

/** A record page's timeline, or the line it shows when there's nothing logged. */
function timeline(page: Page): Locator {
  return page
    .getByRole("list", { name: "Timeline" })
    .or(page.getByText("Nothing logged yet."))
    .first();
}

test("every screen is ready within a second at full size", async ({ page }) => {
  test.setTimeout(120_000);
  const sections: [string, (page: Page) => Locator][] = [
    [
      "Dashboard",
      (p) => p.getByRole("region", { name: "Recent activity" }).getByRole("listitem").first(),
    ],
    ["Organizations", (p) => pages(p, "500")],
    ["Contacts", (p) => pages(p, "2,000")],
    ["Deals", (p) => pages(p, "1,000")],
    ["Pipeline", (p) => column(p, "New").getByRole("link").first()],
  ];
  const records: [string, string][] = [
    ["Organizations", "organization page"],
    ["Contacts", "contact page"],
    ["Deals", "deal page"],
  ];

  // A first visit to every screen, with the sample data.
  for (const [name] of sections) {
    await freshApp(page);
    await sidebar(page, name).click();
    await expect(page.getByRole("heading", { level: 1, name })).toBeVisible();
  }
  for (const [section] of records) {
    await sidebar(page, section).click();
    await page.locator("tbody tr").first().getByRole("link").first().click();
    await timeline(page).waitFor();
  }

  loadFullSize();
  const times: Record<string, number> = {};
  for (const [name, ready] of sections) {
    await freshApp(page);
    times[name] = await timed(sidebar(page, name), ready(page));
  }

  for (const [section, label] of records) {
    await freshApp(page);
    await sidebar(page, section).click();
    const link = page.locator("tbody tr").first().getByRole("link").first();
    const name = (await link.textContent())!;
    times[label] = await timed(
      link,
      page.getByRole("heading", { level: 1, name, exact: true }),
      timeline(page),
    );
  }

  console.log(
    "Time to ready at full size (ms): " +
      Object.entries(times)
        .map(([screen, ms]) => `${screen} ${ms}`)
        .join(", "),
  );
  for (const [screen, ms] of Object.entries(times)) {
    expect(ms, `${screen} took ${ms}ms`).toBeLessThan(BUDGET_MS);
  }
});
