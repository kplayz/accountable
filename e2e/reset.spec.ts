import { expect, resetData, test } from "./fixtures";
import { apiGet, dealByName } from "./helpers";

// Criterion 2: `npm run seed`, run while the app is open, puts the sample data back.

type Counts = { organizations: number; contacts: number; deals: number };

async function counts(): Promise<Counts> {
  const [organizations, contacts, deals] = await Promise.all([
    apiGet<unknown[]>("/organizations"),
    apiGet<unknown[]>("/contacts"),
    apiGet<unknown[]>("/deals"),
  ]);
  return { organizations: organizations.length, contacts: contacts.length, deals: deals.length };
}

test("npm run seed, run while the app is open, brings back the sample data", async ({ page }) => {
  const sample = await counts();
  const deal = await dealByName("Website rebuild");

  // Add an organization and delete a deal, as someone trying the app might.
  await page.goto("/organizations");
  await page.getByRole("button", { name: "Add organization" }).click();
  const dialog = page.getByRole("dialog", { name: "Add organization" });
  await dialog.getByLabel("Name").fill("Quietwater Studios");
  await dialog.getByRole("button", { name: "Add organization" }).click();
  await expect(dialog).toBeHidden();
  await page.getByPlaceholder("Search organizations").fill("Quietwater");
  await expect(page.getByRole("link", { name: "Quietwater Studios", exact: true })).toBeVisible();

  await page.goto(`/deals/${deal.id}`);
  await page.getByRole("button", { name: "Delete deal" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Delete deal" }).click();
  await expect(page).toHaveURL(/\/deals$/);
  await page.getByPlaceholder("Search deals").fill("Website rebuild");
  await expect(page.getByText('No deals match "Website rebuild".')).toBeVisible();
  expect(await counts()).toEqual({
    ...sample,
    organizations: sample.organizations + 1,
    deals: sample.deals - 1,
  });

  // The servers keep running while the seed replaces the data.
  resetData();
  expect(await counts()).toEqual(sample);

  await page.reload();
  await page.getByPlaceholder("Search deals").fill("Website rebuild");
  await expect(page.getByRole("link", { name: "Website rebuild", exact: true })).toBeVisible();

  await page
    .getByRole("navigation", { name: "Sections" })
    .getByRole("link", { name: "Organizations" })
    .click();
  await page.getByPlaceholder("Search organizations").fill("Quietwater");
  await expect(page.getByText('No organizations match "Quietwater".')).toBeVisible();
});
