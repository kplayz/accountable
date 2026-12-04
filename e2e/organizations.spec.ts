import { expect, test } from "./fixtures";
import { apiGet, contactByName, orgByName, tableRows } from "./helpers";

// Criteria 2 and 3: add, search, sort, edit and delete organizations; linked records on the page.

test("add an organization, find it by searching, and edit it; it's still there after a refresh", async ({
  page,
}) => {
  await page.goto("/organizations");
  await page.getByRole("button", { name: "Add organization" }).click();
  const dialog = page.getByRole("dialog", { name: "Add organization" });
  await dialog.getByLabel("Name").fill("Quietwater Studios");
  await dialog.getByLabel("Website").fill("quietwater.example");
  await dialog.getByLabel("Industry").fill("Media");
  await dialog.getByRole("button", { name: "Add organization" }).click();
  await expect(dialog).toBeHidden();

  await page.getByPlaceholder("Search organizations").fill("quietWATER");
  await expect(tableRows(page)).toHaveCount(1);
  const row = tableRows(page).first();
  await expect(row.getByRole("link", { name: "Quietwater Studios" })).toBeVisible();
  await expect(row.getByRole("link", { name: "quietwater.example" })).toHaveAttribute(
    "href",
    "https://quietwater.example",
  );

  await row.getByRole("button", { name: "Edit Quietwater Studios" }).click();
  const edit = page.getByRole("dialog", { name: "Edit organization" });
  await edit.getByLabel("Name").fill("Quietwater Media");
  await edit.getByRole("button", { name: "Save organization" }).click();
  await expect(edit).toBeHidden();

  await page.reload();
  await page.getByPlaceholder("Search organizations").fill("quietwater");
  await expect(tableRows(page)).toHaveCount(1);
  await expect(tableRows(page).getByRole("link", { name: "Quietwater Media" })).toBeVisible();
});

test("search says so when nothing matches", async ({ page }) => {
  await page.goto("/organizations");
  await page.getByPlaceholder("Search organizations").fill("zzz");
  await expect(page.getByText('No organizations match "zzz".')).toBeVisible();
});

test("sorts by name both ways", async ({ page }) => {
  await page.goto("/organizations");
  const names = (await apiGet<{ name: string }[]>("/organizations"))
    .map((o) => o.name)
    .sort((a, b) => a.localeCompare(b));
  const firstName = tableRows(page).first().getByRole("link").first();
  await expect(firstName).toHaveText(names[0]);
  await page.getByRole("button", { name: "Name" }).click();
  await expect(firstName).toHaveText(names[names.length - 1]);
  await expect(page.getByRole("columnheader", { name: "Name" })).toHaveAttribute(
    "aria-sort",
    "descending",
  );
  await page.getByRole("button", { name: "Name" }).click();
  await expect(firstName).toHaveText(names[0]);
});

test("a row opens the organization's page, with its website, contacts, deals and timeline", async ({
  page,
}) => {
  await page.goto("/organizations");
  await page
    .getByRole("row", { name: /Coldwater Logistics/ })
    .getByRole("cell")
    .nth(1)
    .click();
  await expect(page).toHaveURL(/\/organizations\/\d+$/);
  await expect(page.getByRole("heading", { level: 1, name: "Coldwater Logistics" })).toBeVisible();

  const details = page.getByRole("region", { name: "Details" });
  const website = details.getByRole("link", { name: "coldwaterlogistics.example" });
  await expect(website).toHaveAttribute("href", "https://coldwaterlogistics.example");
  await expect(website).toHaveAttribute("target", "_blank");

  const org = await orgByName("Coldwater Logistics");
  const detail = await apiGet<{ contacts: { name: string }[]; deals: { name: string }[] }>(
    `/organizations/${org.id}`,
  );
  const contacts = page.getByRole("region", { name: "Contacts" });
  for (const c of detail.contacts)
    await expect(contacts.getByRole("link", { name: c.name })).toBeVisible();
  const deals = page.getByRole("region", { name: "Deals" });
  for (const d of detail.deals)
    await expect(deals.getByRole("link", { name: d.name })).toBeVisible();
  await expect(
    page.getByRole("region", { name: "Timeline" }).getByRole("listitem").first(),
  ).toBeVisible();
});

test("Add contact on an organization's page starts at that organization", async ({ page }) => {
  const org = await orgByName("Tidewell Labs");
  await page.goto(`/organizations/${org.id}`);
  await page.getByRole("button", { name: "Add contact" }).click();
  const dialog = page.getByRole("dialog", { name: "Add contact" });
  await expect(dialog.getByLabel("Organization", { exact: true })).toHaveText(/Tidewell Labs/);
  await dialog.getByLabel("Name").fill("Nora Quint");
  await dialog.getByRole("button", { name: "Add contact" }).click();
  await expect(dialog).toBeHidden();
  await expect(
    page.getByRole("region", { name: "Contacts" }).getByRole("link", { name: "Nora Quint" }),
  ).toBeVisible();
  expect((await contactByName("Nora Quint")).organization?.name).toBe("Tidewell Labs");
});

test("deleting an organization spells out what happens, deletes its deals and keeps its contacts", async ({
  page,
}) => {
  const org = await orgByName("Harbor Health");
  const impact = await apiGet<{ deals: number; activities: number; contacts_kept: number }>(
    `/organizations/${org.id}/delete-impact`,
  );
  const detail = await apiGet<{ contacts: { name: string }[]; deals: { name: string }[] }>(
    `/organizations/${org.id}`,
  );

  await page.goto(`/organizations/${org.id}`);
  await page.getByRole("button", { name: "Delete organization" }).click();
  const dialog = page.getByRole("alertdialog");
  await expect(dialog).toContainText(
    `Delete Harbor Health? This also deletes its ${impact.deals} deals and the ${impact.activities} activities on them. ` +
      `Its ${impact.contacts_kept} contacts are kept, with no organization. This can't be undone.`,
  );
  await dialog.getByRole("button", { name: "Delete organization" }).click();
  await expect(page).toHaveURL(/\/organizations$/);

  await page.getByRole("link", { name: "Deals", exact: true }).click();
  for (const d of detail.deals) {
    await page.getByPlaceholder("Search deals").fill(d.name);
    await expect(page.getByRole("row", { name: new RegExp(`Harbor Health`) })).toHaveCount(0);
  }
  await page.getByRole("link", { name: "Contacts", exact: true }).click();
  for (const c of detail.contacts) {
    await page.getByPlaceholder("Search contacts").fill(c.name);
    await expect(
      page.getByRole("row", { name: new RegExp(c.name) }).getByText("No organization"),
    ).toBeVisible();
  }
});

test("the industry box suggests the industries already in use", async ({ page }) => {
  const orgs = await apiGet<{ industry: string | null }[]>("/organizations");
  const industries = [
    ...new Set(orgs.map((o) => o.industry).filter((i): i is string => Boolean(i))),
  ].sort();
  await page.goto("/organizations");
  await page.getByRole("button", { name: "Add organization" }).click();
  const industry = page.getByRole("dialog", { name: "Add organization" }).getByLabel("Industry");
  const list = await industry.getAttribute("list");
  const suggested = await page
    .locator(`datalist[id="${list}"] option`)
    .evaluateAll((options) => options.map((o) => (o as HTMLOptionElement).value));
  expect(suggested).toEqual(industries);
});
