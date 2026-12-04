import { type Page } from "@playwright/test";
import { expect, test } from "./fixtures";
import {
  apiGet,
  apiSend,
  chooseOption,
  contactByName,
  dealByName,
  orgByName,
  todayISO,
} from "./helpers";

// Criterion 5: timelines, logging and editing activity, follow-ups, and the automatic entries.

type Entry = {
  id: number;
  kind: string;
  description: string;
  follow_up_date: string | null;
  follow_up_done: boolean;
};

function timeline(page: Page) {
  return page.getByRole("list", { name: "Timeline" });
}

function entry(page: Page, description: string) {
  return timeline(page).getByRole("listitem").filter({ hasText: description });
}

async function logActivity(
  page: Page,
  kind: "Note" | "Call" | "Email",
  description: string,
  followUp?: string,
) {
  await page.getByRole("button", { name: "Log activity" }).click();
  const dialog = page.getByRole("dialog", { name: "Log activity" });
  await dialog.getByRole("radio", { name: kind }).check();
  await dialog.getByLabel("Description").fill(description);
  if (followUp) await dialog.getByLabel("Follow-up date").fill(followUp);
  await dialog.getByRole("button", { name: "Log activity" }).click();
  await expect(dialog).toBeHidden();
}

test("a note with a follow-up, logged on a contact, shows first in their timeline", async ({
  page,
}) => {
  const contact = await contactByName("Marcus Bell");
  await page.goto(`/contacts/${contact.id}`);
  await logActivity(page, "Note", "Wants a quote for the second warehouse", todayISO(3));
  const first = timeline(page).getByRole("listitem").first();
  await expect(first).toContainText("Wants a quote for the second warehouse");
  await expect(first).toContainText(/Today, \d{1,2}:\d{2} [AP]M/);
  await expect(
    first.getByRole("checkbox", { name: "Mark done: Wants a quote for the second warehouse" }),
  ).not.toBeChecked();
});

test("an activity logged on a deal shows on the deal, its main contact and its organization", async ({
  page,
}) => {
  const deal = await dealByName("Website rebuild");
  await page.goto(`/deals/${deal.id}`);
  await logActivity(page, "Call", "Walked through the sitemap");
  await expect(entry(page, "Walked through the sitemap")).toBeVisible();

  await page
    .getByRole("region", { name: "Details" })
    .getByRole("link", { name: deal.main_contact!.name })
    .click();
  await expect(
    entry(page, "Walked through the sitemap").getByRole("link", { name: "Website rebuild" }),
  ).toBeVisible();

  await page.goto(`/organizations/${deal.organization.id}`);
  await expect(
    entry(page, "Walked through the sitemap").getByRole("link", { name: "Website rebuild" }),
  ).toBeVisible();
});

test("notes can be edited, and deleting one asks first", async ({ page }) => {
  const contact = await contactByName("Marcus Bell");
  await page.goto(`/contacts/${contact.id}`);
  await logActivity(page, "Note", "First draft of the note");

  await entry(page, "First draft of the note").getByRole("button", { name: "Edit note" }).click();
  const edit = page.getByRole("dialog", { name: "Edit note" });
  await expect(edit.getByLabel("Description")).toHaveValue("First draft of the note");
  await edit.getByLabel("Description").fill("Second draft of the note");
  await edit.getByRole("button", { name: "Save note" }).click();
  await expect(edit).toBeHidden();
  await expect(entry(page, "Second draft of the note")).toBeVisible();
  await expect(entry(page, "First draft of the note")).toHaveCount(0);

  await entry(page, "Second draft of the note")
    .getByRole("button", { name: "Delete note" })
    .click();
  const confirm = page.getByRole("alertdialog");
  await expect(confirm).toContainText("Delete this note? This can't be undone.");
  await confirm.getByRole("button", { name: "Cancel" }).click();
  await expect(entry(page, "Second draft of the note")).toBeVisible();

  await entry(page, "Second draft of the note")
    .getByRole("button", { name: "Delete note" })
    .click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Delete note" }).click();
  await expect(entry(page, "Second draft of the note")).toHaveCount(0);
});

test("automatic entries have no Edit or Delete", async ({ page }) => {
  const deal = await dealByName("Website rebuild");
  await page.goto(`/deals/${deal.id}`);
  const moves = timeline(page)
    .getByRole("listitem")
    .filter({ hasText: /^Moved from/ });
  await expect(moves.first()).toBeVisible();
  const count = await moves.count();
  for (let i = 0; i < count; i++) {
    await expect(moves.nth(i).getByRole("button")).toHaveCount(0);
  }
});

test("a follow-up marked done on the timeline can be marked not done again", async ({ page }) => {
  const contact = await contactByName("Marcus Bell");
  const savedEntry = async (id: number) =>
    (await apiGet<Entry[]>(`/contacts/${contact.id}/timeline`)).find((e) => e.id === id)!;
  const entries = await apiGet<Entry[]>(`/contacts/${contact.id}/timeline`);
  const open = entries.find((e) => e.follow_up_date && !e.follow_up_done)!;
  await page.goto(`/contacts/${contact.id}`);

  const box = entry(page, open.description).getByRole("checkbox");
  await expect(box).not.toBeChecked();
  await box.click();
  await expect(entry(page, open.description).getByRole("checkbox")).toBeChecked();
  await expect(entry(page, open.description)).toContainText("done");
  expect((await savedEntry(open.id)).follow_up_done).toBe(true);

  await entry(page, open.description).getByRole("checkbox").click();
  await expect(entry(page, open.description).getByRole("checkbox")).not.toBeChecked();
  expect((await savedEntry(open.id)).follow_up_done).toBe(false);
});

test("the contact and deal names in timeline entries link to their pages", async ({ page }) => {
  const org = await orgByName("Coldwater Logistics");
  await page.goto(`/organizations/${org.id}`);
  const dealLink = timeline(page).getByRole("link", { name: "IT support retainer" }).first();
  await dealLink.click();
  await expect(page.getByRole("heading", { level: 1, name: "IT support retainer" })).toBeVisible();

  await page.goto(`/organizations/${org.id}`);
  await timeline(page).getByRole("link", { name: "Marcus Bell" }).first().click();
  await expect(page.getByRole("heading", { level: 1, name: "Marcus Bell" })).toBeVisible();
});

test("a stage change adds its entry to the deal's timeline and the dashboard", async ({ page }) => {
  const deal = await dealByName("Website rebuild");
  await page.goto(`/deals/${deal.id}`);
  await page.getByRole("button", { name: "Edit deal" }).click();
  const dialog = page.getByRole("dialog", { name: "Edit deal" });
  await chooseOption(dialog, "Stage", "Negotiation");
  await dialog.getByRole("button", { name: "Save deal" }).click();
  await expect(dialog).toBeHidden();
  const first = timeline(page).getByRole("listitem").first();
  await expect(first).toContainText("Moved from Proposal to Negotiation");
  await expect(first.getByRole("button")).toHaveCount(0);

  await page
    .getByRole("navigation", { name: "Sections" })
    .getByRole("link", { name: "Dashboard" })
    .click();
  const recent = page
    .getByRole("region", { name: "Recent activity" })
    .getByRole("listitem")
    .first();
  await expect(recent).toContainText("Moved from Proposal to Negotiation");
  await expect(recent.getByRole("link", { name: "Website rebuild" })).toBeVisible();
});

test("moving a deal to Won makes its main contact a customer, with the entry on their timeline", async ({
  page,
}) => {
  // A qualified contact who is main contact on an open deal.
  const deals = await apiGet<
    {
      id: number;
      name: string;
      stage: string;
      main_contact: { id: number; name: string } | null;
    }[]
  >("/deals");
  const contacts = await apiGet<{ id: number; status: string }[]>("/contacts");
  const status = new Map(contacts.map((c) => [c.id, c.status]));
  const deal = deals.find(
    (d) =>
      ["new", "qualified", "proposal", "negotiation"].includes(d.stage) &&
      d.main_contact &&
      status.get(d.main_contact.id) !== "customer",
  )!;
  const person = deal.main_contact!;

  await page.goto(`/deals/${deal.id}`);
  await page.getByRole("button", { name: "Edit deal" }).click();
  const dialog = page.getByRole("dialog", { name: "Edit deal" });
  await chooseOption(dialog, "Stage", "Won");
  await dialog.getByRole("button", { name: "Save deal" }).click();
  await expect(dialog).toBeHidden();

  await page
    .getByRole("region", { name: "Details" })
    .getByRole("link", { name: person.name })
    .click();
  await expect(page.getByRole("heading", { level: 1, name: person.name })).toBeVisible();
  await expect(page.locator("header").getByText("Customer", { exact: true })).toBeVisible();
  await expect(entry(page, `Became a customer when ${deal.name} was won`)).toBeVisible();
  expect((await apiSend<{ status: string }>("GET", `/contacts/${person.id}`)).status).toBe(
    "customer",
  );
});
