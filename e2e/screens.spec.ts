import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures";
import {
  askCopilot,
  column,
  contactByName,
  dealByName,
  expectNoHorizontalScroll,
  expectPageNotToScrollSideways,
  orgByName,
  PEOPLE,
} from "./helpers";

// Q4: on the smallest screen the app supports, 1280 x 720, no screen scrolls sideways, and the
// board scrolls inside its own area.

test.use({ viewport: { width: 1280, height: 720 } });

/** Opens a screen and waits for its main heading. */
async function open(page: Page, path: string, heading: string) {
  await page.goto(path);
  await expect(page.getByRole("heading", { level: 1, name: heading })).toBeVisible();
}

test("no screen scrolls sideways at 1280 x 720", async ({ page }) => {
  const org = await orgByName("Northgate Hotels");
  const contact = await contactByName("Dana Reyes");
  const deal = await dealByName("Website rebuild");
  const screens: [string, string][] = [
    ["/", "Dashboard"],
    ["/organizations", "Organizations"],
    ["/contacts", "Contacts"],
    ["/deals", "Deals"],
    ["/pipeline", "Pipeline"],
    [`/organizations/${org.id}`, org.name],
    [`/contacts/${contact.id}`, contact.name],
    [`/deals/${deal.id}`, deal.name],
    ["/no-such-page", "Page not found"],
  ];
  for (const [path, heading] of screens) {
    await open(page, path, heading);
    await page.waitForLoadState("networkidle");
    await expectNoHorizontalScroll(page);
    // Beside the Copilot panel a table may scroll, inside its own area.
    await askCopilot(page);
    await expectPageNotToScrollSideways(page);
  }
});

test.describe("signed out", () => {
  test.use({ signedIn: false });

  test("the sign-in screen fits at 1280 x 720, every made-up person in view", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible();
    for (const person of Object.values(PEOPLE)) {
      await expect(page.getByText(person.email)).toBeInViewport({ ratio: 1 });
    }
    await expectNoHorizontalScroll(page);
  });
});

test("dialogs fit at 1280 x 720, with their buttons in reach", async ({ page }) => {
  const deal = await dealByName("Website rebuild");
  await open(page, `/deals/${deal.id}`, deal.name);
  for (const [button, name, save] of [
    ["Edit deal", "Edit deal", "Save deal"],
    ["Log activity", "Log activity", "Log activity"],
  ]) {
    await page.getByRole("button", { name: button }).click();
    const dialog = page.getByRole("dialog", { name });
    await expect(dialog).toBeVisible();
    await expectNoHorizontalScroll(page);
    const box = await dialog.boundingBox();
    expect(box!.width).toBeLessThanOrEqual(1280);
    await dialog.getByRole("button", { name: save }).scrollIntoViewIfNeeded();
    await expect(dialog.getByRole("button", { name: save })).toBeInViewport();
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
  }
});

test("the board scrolls inside its own area, and the page doesn't", async ({ page }) => {
  await open(page, "/pipeline", "Pipeline");
  const board = page.locator("div.overflow-x-auto").filter({ has: column(page, "New") });
  const sizes = await board.evaluate((el) => ({ scroll: el.scrollWidth, client: el.clientWidth }));
  expect(sizes.scroll).toBeGreaterThan(sizes.client);
  await expectNoHorizontalScroll(page);

  // The heading, since the column itself runs below the fold.
  const lost = column(page, "Lost").getByRole("heading", { level: 2 });
  await expect(lost).not.toBeInViewport({ ratio: 1 });
  await board.evaluate((el) => el.scrollTo({ left: el.scrollWidth }));
  await expect(lost).toBeInViewport({ ratio: 1 });
  await expectNoHorizontalScroll(page);
  expect(await page.evaluate(() => window.scrollX)).toBe(0);
});

test.describe("beside the Copilot panel", () => {
  test("table rows keep space between them", async ({ page }) => {
    await open(page, "/deals", "Deals");
    await askCopilot(page);
    // The names wrap in the narrower table, so their text mustn't reach the cell's edges.
    const gaps = await page.locator("tbody tr td:first-child").evaluateAll((cells) =>
      cells.map((cell) => {
        const text = document.createRange();
        text.selectNodeContents(cell);
        const inner = text.getBoundingClientRect();
        const outer = cell.getBoundingClientRect();
        return Math.min(inner.top - outer.top, outer.bottom - inner.bottom);
      }),
    );
    expect(Math.min(...gaps)).toBeGreaterThanOrEqual(4);
  });

  test("the funnel keeps each share by its stage", async ({ page }) => {
    await open(page, "/", "Dashboard");
    await askCopilot(page);
    const list = page.getByRole("list", { name: "Value reaching each stage" });
    await expect.poll(async () => (await list.boundingBox())!.width).toBeLessThanOrEqual(224);
  });

  test("the top bar stays when the page scrolls", async ({ page }) => {
    await open(page, "/deals", "Deals");
    await askCopilot(page);
    await expect(page.getByRole("table")).toBeVisible();
    await page.mouse.move(500, 500);
    await page.mouse.wheel(0, 1000);
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(64);
    await expect(page.getByRole("button", { name: "Copilot" })).toBeInViewport({ ratio: 1 });
  });
});
