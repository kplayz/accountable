import { expect, test } from "./fixtures";
import {
  apiGet,
  chooseOption,
  type Deal,
  dealByName,
  formatDay,
  pickRecord,
  tableRows,
  todayISO,
} from "./helpers";

// Criteria 2 and 4: the deal form's rules, late deals, sorting, paging and deleting.

test("a deal can't be saved without an organization, and the form says why", async ({ page }) => {
  await page.goto("/deals");
  await page.getByRole("button", { name: "Add deal" }).click();
  const dialog = page.getByRole("dialog", { name: "Add deal" });
  await dialog.getByLabel("Name").fill("Orphan project");
  await dialog.getByLabel("Value in US dollars").fill("20000");
  await dialog.getByLabel("Close date").fill(todayISO(30));
  await dialog.getByRole("button", { name: "Add deal" }).click();
  await expect(dialog.getByText("Choose an organization.")).toBeVisible();
  await expect(dialog).toBeVisible();
});

test("the main contact picker lists only people at the chosen organization", async ({ page }) => {
  const org = (await apiGet<{ id: number; name: string }[]>("/organizations")).find(
    (o) => o.name === "Fernhill Bank",
  )!;
  const people = (
    await apiGet<{ name: string; organization: { id: number } | null }[]>("/contacts")
  )
    .filter((c) => c.organization?.id === org.id)
    .map((c) => c.name)
    .sort();

  await page.goto("/deals");
  await page.getByRole("button", { name: "Add deal" }).click();
  const dialog = page.getByRole("dialog", { name: "Add deal" });
  await expect(dialog.getByLabel("Main contact")).toBeDisabled();
  await pickRecord(dialog, "Organization", "Fernhill Bank");
  await dialog.getByLabel("Main contact").click();
  const options = page.getByRole("option");
  await expect(options).toHaveCount(people.length + 1); // and "No main contact"
  const shown = (await options.allTextContents()).filter((t) => t !== "No main contact").sort();
  expect(shown).toEqual(people);
});

test("adding a deal: choosing a stage fills in its probability, and Won doesn't ask about the close date", async ({
  page,
}) => {
  await page.goto("/deals");
  await page.getByRole("button", { name: "Add deal" }).click();
  const dialog = page.getByRole("dialog", { name: "Add deal" });
  await dialog.getByLabel("Name").fill("Vault migration");
  await pickRecord(dialog, "Organization", "Fernhill Bank");
  await expect(dialog.getByLabel("Probability of close (%)")).toHaveValue("10");
  await chooseOption(dialog, "Stage", "Proposal");
  await expect(dialog.getByLabel("Probability of close (%)")).toHaveValue("50");
  await chooseOption(dialog, "Stage", "Won");
  await expect(dialog.getByLabel("Probability of close (%)")).toHaveValue("100");
  await dialog.getByLabel("Value in US dollars").fill("$64,500");
  await dialog.getByLabel("Close date").fill(todayISO(-10));
  await dialog.getByRole("button", { name: "Add deal" }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByRole("dialog")).toHaveCount(0);

  const deal = await dealByName("Vault migration");
  expect([deal.stage, deal.probability, deal.value, deal.close_date]).toEqual([
    "won",
    100,
    64500,
    todayISO(-10),
  ]);
});

test("editing the stage in the form fills in the new probability", async ({ page }) => {
  const deal = await dealByName("Website rebuild");
  await page.goto(`/deals/${deal.id}`);
  await page.getByRole("button", { name: "Edit deal" }).click();
  const dialog = page.getByRole("dialog", { name: "Edit deal" });
  await chooseOption(dialog, "Stage", "Negotiation");
  await expect(dialog.getByLabel("Probability of close (%)")).toHaveValue("75");
  await dialog.getByRole("button", { name: "Save deal" }).click();
  await expect(dialog).toBeHidden();
  const details = page.getByRole("region", { name: "Details" });
  await expect(details.getByText("75%")).toBeVisible();
  expect((await dealByName("Website rebuild")).probability).toBe(75);
});

test("late deals say so in the table and on their page", async ({ page }) => {
  const today = todayISO();
  const deals = await apiGet<Deal[]>("/deals");
  const late = deals.filter(
    (d) =>
      ["new", "qualified", "proposal", "negotiation"].includes(d.stage) && d.close_date < today,
  );
  expect(late.length).toBeGreaterThan(0);

  await page.goto("/deals");
  for (const deal of late) {
    await page.getByPlaceholder("Search deals").fill(deal.name);
    const row = tableRows(page).filter({
      has: page.getByRole("link", { name: deal.name, exact: true }),
    });
    await expect(row.getByText("Late", { exact: true })).toBeVisible();
    await expect(row.getByText(formatDay(deal.close_date))).toHaveCSS("color", "rgb(200, 35, 79)");
  }
  // A won deal is never late, whatever its date.
  const won = deals.find((d) => d.stage === "won" && d.close_date < today)!;
  await page.getByPlaceholder("Search deals").fill(won.name);
  await expect(tableRows(page).first().getByText("Late", { exact: true })).toHaveCount(0);

  await page.goto(`/deals/${late[0].id}`);
  await expect(page.getByText("Late", { exact: true })).toBeVisible();
});

test("the table starts sorted by close date, soonest first, 50 rows a page", async ({ page }) => {
  const deals = await apiGet<Deal[]>("/deals");
  const sorted = [...deals].sort((a, b) => a.close_date.localeCompare(b.close_date));
  await page.goto("/deals");
  await expect(page.getByRole("columnheader", { name: "Close date" })).toHaveAttribute(
    "aria-sort",
    "ascending",
  );
  await expect(tableRows(page)).toHaveCount(Math.min(50, deals.length));
  await expect(tableRows(page).first().getByRole("cell").nth(6)).toHaveText(
    formatDay(sorted[0].close_date),
  );

  const pages = page.getByRole("navigation", { name: "Pages" });
  await expect(pages).toContainText(`1 to 50 of ${deals.length}`);
  await pages.getByRole("button", { name: "Next" }).click();
  await expect(tableRows(page)).toHaveCount(deals.length - 50);
  await expect(pages).toContainText(`51 to ${deals.length} of ${deals.length}`);
  await expect(pages.getByRole("button", { name: "Next" })).toBeDisabled();
  await pages.getByRole("button", { name: "Previous" }).click();
  await expect(tableRows(page)).toHaveCount(50);
});

test("deleting a deal says how many activities go with it, then removes it", async ({ page }) => {
  const deal = await dealByName("Website rebuild");
  const impact = await apiGet<{ activities: number }>(`/deals/${deal.id}/delete-impact`);
  await page.goto(`/deals/${deal.id}`);
  await page.getByRole("button", { name: "Delete deal" }).click();
  const dialog = page.getByRole("alertdialog");
  await expect(dialog).toContainText(
    `Delete Website rebuild? The ${impact.activities} activities logged on this deal are deleted. This can't be undone.`,
  );
  await dialog.getByRole("button", { name: "Delete deal" }).click();
  await expect(page).toHaveURL(/\/deals$/);
  await page.getByPlaceholder("Search deals").fill("Website rebuild");
  await expect(page.getByText('No deals match "Website rebuild".')).toBeVisible();
});
