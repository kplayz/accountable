import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures";
import { PEOPLE, SESSION_KEY } from "./helpers";

// Signing in with the local stand-in, staying signed in, and what a signed-out browser sees (2.8,
// Q9). Signing out comes with the menu under your initials.

const signInHeading = (page: Page) => page.getByRole("heading", { level: 1, name: "Sign in" });

test.describe("signed out", () => {
  test.use({ signedIn: false });

  for (const address of [
    "/",
    "/organizations",
    "/organizations/1",
    "/contacts",
    "/contacts/1",
    "/deals",
    "/deals/1",
    "/pipeline",
    "/no-such-page",
  ]) {
    test(`${address} shows the sign-in screen, with no sidebar`, async ({ page }) => {
      await page.goto(address);
      await expect(signInHeading(page)).toBeVisible();
      await expect(page.getByText("Accountable", { exact: true })).toBeVisible();
      await expect(page.getByRole("navigation", { name: "Sections" })).toHaveCount(0);
      await expect(page.getByRole("complementary")).toHaveCount(0);
      await expect(page).toHaveURL(address);
    });
  }

  test("the stand-in lists the made-up people, with their names and emails", async ({ page }) => {
    await page.goto("/");
    await expect(
      page.getByText(
        "This copy runs on this computer with made-up people. Choose who to sign in as.",
      ),
    ).toBeVisible();
    await expect(page.getByRole("listitem")).toHaveText([
      `${PEOPLE.priya.name}${PEOPLE.priya.email}`,
      `${PEOPLE.sam.name}${PEOPLE.sam.email}`,
      `${PEOPLE.lena.name}${PEOPLE.lena.email}`,
      PEOPLE.jordan.email,
    ]);
    await expect(page.getByLabel("Password")).toHaveCount(0);
  });

  test("every API route refuses the request, apart from the open ones (Q9)", async ({
    request,
  }) => {
    const refused = [
      ["GET", "/api/me"],
      ["GET", "/api/dashboard"],
      ["GET", "/api/organizations"],
      ["GET", "/api/organizations/1"],
      ["GET", "/api/organizations/1/timeline"],
      ["POST", "/api/organizations"],
      ["PATCH", "/api/organizations/1"],
      ["DELETE", "/api/organizations/1"],
      ["GET", "/api/contacts"],
      ["GET", "/api/contacts/1/delete-impact"],
      ["GET", "/api/deals"],
      ["POST", "/api/deals/1/move"],
      ["POST", "/api/activities"],
      ["PATCH", "/api/activities/1"],
      ["DELETE", "/api/activities/1"],
      ["GET", "/api/search?q=harbor"],
    ];
    for (const [method, address] of refused) {
      const response = await request.fetch(address, {
        method,
        data: method === "GET" ? undefined : {},
      });
      expect(response.status(), `${method} ${address}`).toBe(401);
      expect(await response.json()).toEqual({ detail: "Sign in to continue." });
    }
    expect((await request.get("/api/health")).status()).toBe(200);
    expect((await request.get("/api/sign-in-settings")).status()).toBe(200);
  });

  test("choosing a made-up person shows the page that was asked for, and a refresh keeps it", async ({
    page,
  }) => {
    await page.goto("/deals/1");
    await page.getByRole("button", { name: PEOPLE.sam.name }).click();
    const title = page.getByRole("heading", { level: 1 });
    await expect(title).not.toHaveText("Sign in");
    await expect(page.getByRole("navigation", { name: "Sections" })).toBeVisible();
    await expect(page).toHaveURL("/deals/1");
    const dealName = await title.textContent();

    await page.reload();
    await expect(page.getByRole("heading", { level: 1, name: dealName! })).toBeVisible();
    await expect(signInHeading(page)).toHaveCount(0);
  });
});

test.describe("a sign-in that has ended", () => {
  // Chrome's own line for the refused request, which a page can't prevent (Q6).
  test.use({ allowConsole: [/status of 401/] });

  test("shows the sign-in screen, then the same page once signed in again", async ({ page }) => {
    await page.goto("/organizations");
    await expect(page.getByRole("heading", { level: 1, name: "Organizations" })).toBeVisible();

    await page.evaluate(
      ([key]) => localStorage.setItem(key, JSON.stringify({ token: "no-longer-good" })),
      [SESSION_KEY],
    );
    await page.reload();
    await expect(signInHeading(page)).toBeVisible();
    await expect(page.getByRole("navigation", { name: "Sections" })).toHaveCount(0);
    expect(await page.evaluate(([key]) => localStorage.getItem(key), [SESSION_KEY])).toBeNull();

    await page.getByRole("button", { name: PEOPLE.priya.name }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Organizations" })).toBeVisible();
    await expect(page).toHaveURL("/organizations");
  });
});
