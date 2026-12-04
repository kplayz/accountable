import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures";
import { dealByName, startInDarkMode } from "./helpers";
import { BUILT_APP_URL } from "./playwright.config";

// Spec 2.7: the sidebar's switch turns dark mode on and off, the choice is remembered after a
// reload, and a dark reload is dark from its first draw.

const LIGHT_PAGE = "rgb(240, 244, 245)";
const DARK_PAGE = "rgb(4, 35, 46)";
const LIGHT_MUTED = "rgb(78, 110, 120)";
const DARK_MUTED = "rgb(143, 169, 177)";

const darkMode = (page: Page) =>
  page.getByRole("complementary").getByRole("switch", { name: "Dark mode" });

async function open(page: Page, path: string, heading: string) {
  await page.goto(path);
  await expect(page.getByRole("heading", { level: 1, name: heading })).toBeVisible();
}

test("the switch turns dark mode on, and it stays on after a reload", async ({ page }) => {
  const body = page.locator("body");
  await open(page, "/", "Dashboard");
  const axisLabel = page
    .getByRole("region", { name: "Revenue won by month" })
    .locator(".recharts-xAxis-tick-labels text")
    .first();
  await expect(darkMode(page)).not.toBeChecked();
  await expect(body).toHaveCSS("background-color", LIGHT_PAGE);
  await expect(axisLabel).toHaveCSS("fill", LIGHT_MUTED);

  await darkMode(page).click();
  await expect(darkMode(page)).toBeChecked();
  await expect(body).toHaveCSS("background-color", DARK_PAGE);
  await expect(axisLabel).toHaveCSS("fill", DARK_MUTED);

  await page.reload();
  await expect(darkMode(page)).toBeChecked();
  await expect(body).toHaveCSS("background-color", DARK_PAGE);

  const deal = await dealByName("Website rebuild");
  for (const [path, heading] of [
    ["/organizations", "Organizations"],
    [`/deals/${deal.id}`, deal.name],
    ["/pipeline", "Pipeline"],
    ["/no-such-page", "Page not found"],
  ]) {
    await open(page, path, heading);
    await expect(darkMode(page), path).toBeChecked();
    await expect(body, path).toHaveCSS("background-color", DARK_PAGE);
  }

  await darkMode(page).click();
  await page.reload();
  await expect(page.getByRole("heading", { level: 1, name: "Page not found" })).toBeVisible();
  await expect(darkMode(page)).not.toBeChecked();
  await expect(body).toHaveCSS("background-color", LIGHT_PAGE);
});

test("a dark reload is dark before the app's code runs", async ({ page }) => {
  await startInDarkMode(page);
  // The production build, whose stylesheet loads from index.html as on any real reload. The dev
  // server loads the styles from the app's code, so there they'd go too.
  await page.route(`${BUILT_APP_URL}/assets/*.js`, (route) =>
    route.fulfill({ contentType: "text/javascript", body: "" }),
  );
  await page.goto(BUILT_APP_URL);

  await expect(page.locator("#root")).toBeEmpty(); // the app's code never ran
  await expect(page.locator("html")).toHaveClass(/\bdark\b/);
  await expect(page.locator("body")).toHaveCSS("background-color", DARK_PAGE);
});
