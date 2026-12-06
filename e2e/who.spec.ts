import { type Page } from "@playwright/test";
import { expect, signInAs, test } from "./fixtures";
import {
  chooseOption,
  contactByName,
  dealByName,
  formatDay,
  PEOPLE,
  pickRecord,
  todayISO,
} from "./helpers";

// Success criterion 3: every record says who added it and who last changed it (R25), with the
// person's name, or their email when they have none (R26).

function entry(page: Page, description: string) {
  return page.getByRole("list", { name: "Timeline" }).getByRole("listitem").filter({
    hasText: description,
  });
}

async function logActivity(page: Page, kind: "Note" | "Call", description: string) {
  await page.getByRole("button", { name: "Log activity" }).click();
  const dialog = page.getByRole("dialog", { name: "Log activity" });
  await dialog.getByRole("radio", { name: kind }).check();
  await dialog.getByLabel("Description").fill(description);
  await dialog.getByRole("button", { name: "Log activity" }).click();
  await expect(dialog).toBeHidden();
}

test("a deal added as Priya Shah and changed as Sam Okafor shows both names on its page and in its timeline", async ({
  page,
}) => {
  const today = formatDay(todayISO());

  // Priya, signed in by the fixtures, adds the deal and logs a note on it.
  await page.goto("/deals");
  await page.getByRole("button", { name: "Add deal" }).click();
  const add = page.getByRole("dialog", { name: "Add deal" });
  await add.getByLabel("Name").fill("Lighthouse audit");
  await pickRecord(add, "Organization", "Fernhill Bank");
  await add.getByLabel("Value in US dollars").fill("18000");
  await add.getByLabel("Close date").fill(todayISO(30));
  await add.getByRole("button", { name: "Add deal" }).click();
  await expect(add).toBeHidden();

  const deal = await dealByName("Lighthouse audit");
  await page.goto(`/deals/${deal.id}`);
  const details = page.getByRole("region", { name: "Details" });
  await expect(details.getByText(`Added by Priya Shah on ${today}`)).toBeVisible();
  await expect(details.getByText(/Last changed/)).toHaveCount(0);
  await logActivity(page, "Note", "Sent the audit outline");
  await expect(entry(page, "Sent the audit outline")).toContainText(/[AP]M · Priya Shah/);

  // Sam signs in on the same browser and moves the deal on a stage.
  await signInAs(page, PEOPLE.sam);
  await page.getByRole("button", { name: "Edit deal" }).click();
  const edit = page.getByRole("dialog", { name: "Edit deal" });
  await chooseOption(edit, "Stage", "Qualified");
  await edit.getByRole("button", { name: "Save deal" }).click();
  await expect(edit).toBeHidden();

  await expect(details.getByText(`Added by Priya Shah on ${today}`)).toBeVisible();
  await expect(details.getByText(`Last changed by Sam Okafor on ${today}`)).toBeVisible();
  // The automatic entry for the stage move is added by the person who moved it.
  await expect(entry(page, "Moved from New to Qualified")).toContainText(/[AP]M · Sam Okafor/);
  await expect(entry(page, "Sent the audit outline")).toContainText(/[AP]M · Priya Shah/);

  // Both names are saved, not only shown.
  await page.reload();
  await expect(details.getByText(`Added by Priya Shah on ${today}`)).toBeVisible();
  await expect(details.getByText(`Last changed by Sam Okafor on ${today}`)).toBeVisible();
});

test("an activity logged as jordan@accountable.example, who has no name, shows the email", async ({
  page,
}) => {
  await signInAs(page, PEOPLE.jordan);
  const contact = await contactByName("Marcus Bell");
  await page.goto(`/contacts/${contact.id}`);
  await logActivity(page, "Call", "Checked in about the renewal");
  await expect(entry(page, "Checked in about the renewal")).toContainText(
    /[AP]M · jordan@accountable\.example/,
  );
});
