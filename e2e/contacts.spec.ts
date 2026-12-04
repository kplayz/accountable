import { expect, test } from "./fixtures";
import { apiGet, contactByName, dealByName, pickRecord, tableRows } from "./helpers";

// Criteria 2 and 3: the status filter, adding contacts at each status, the R12 warning, deleting.

type Contact = { id: number; name: string; status: string };

test("the status filter shows counts and is kept in the address after a refresh", async ({
  page,
}) => {
  const contacts = await apiGet<Contact[]>("/contacts");
  const count = (status: string) => contacts.filter((c) => c.status === status).length;

  await page.goto("/contacts");
  const filter = page.getByRole("group", { name: "Filter by status" });
  await expect(filter.getByRole("button", { name: `All ${contacts.length}` })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await filter.getByRole("button", { name: `Customers ${count("customer")}` }).click();
  await expect(page).toHaveURL(/\/contacts\?status=customer$/);

  await page.reload();
  await expect(
    filter.getByRole("button", { name: `Customers ${count("customer")}` }),
  ).toHaveAttribute("aria-pressed", "true");
  await expect(tableRows(page)).toHaveCount(Math.min(50, count("customer")));
  await expect(tableRows(page).getByText("Lead", { exact: true })).toHaveCount(0);
  await expect(tableRows(page).getByText("Customer", { exact: true }).first()).toBeVisible();
});

test("add a lead, a qualified contact and a customer, one of them with no organization", async ({
  page,
}) => {
  await page.goto("/contacts");

  // A lead, from the All view, which starts new contacts as leads.
  await page.getByRole("button", { name: "Add contact" }).click();
  let dialog = page.getByRole("dialog", { name: "Add contact" });
  await expect(dialog.getByLabel("Status")).toHaveText(/Lead/);
  await dialog.getByLabel("Name").fill("Hana Ito");
  await dialog.getByLabel("Email").fill("hana@quietwater.example");
  await dialog.getByRole("button", { name: "Add contact" }).click();
  await expect(dialog).toBeHidden();

  // A qualified contact at an organization, from the Qualified view.
  await page
    .getByRole("group", { name: "Filter by status" })
    .getByRole("button", { name: /^Qualified/ })
    .click();
  await page.getByRole("button", { name: "Add contact" }).click();
  dialog = page.getByRole("dialog", { name: "Add contact" });
  await expect(dialog.getByLabel("Status")).toHaveText(/Qualified/);
  await dialog.getByLabel("Name").fill("Ravi Bose");
  await pickRecord(dialog, "Organization", "Fernhill Bank");
  await dialog.getByRole("button", { name: "Add contact" }).click();
  await expect(dialog).toBeHidden();

  // A customer, from the Customers view.
  await page
    .getByRole("group", { name: "Filter by status" })
    .getByRole("button", { name: /^Customers/ })
    .click();
  await page.getByRole("button", { name: "Add contact" }).click();
  dialog = page.getByRole("dialog", { name: "Add contact" });
  await expect(dialog.getByLabel("Status")).toHaveText(/Customer/);
  await dialog.getByLabel("Name").fill("Lena Park");
  await pickRecord(dialog, "Organization", "Harbor Health");
  await dialog.getByRole("button", { name: "Add contact" }).click();
  await expect(dialog).toBeHidden();

  const hana = await contactByName("Hana Ito");
  expect([hana.status, hana.organization]).toEqual(["lead", null]);
  const ravi = await contactByName("Ravi Bose");
  expect([ravi.status, ravi.organization?.name]).toEqual(["qualified", "Fernhill Bank"]);
  const lena = await contactByName("Lena Park");
  expect([lena.status, lena.organization?.name]).toEqual(["customer", "Harbor Health"]);

  await page
    .getByRole("group", { name: "Filter by status" })
    .getByRole("button", { name: /^All/ })
    .click();
  await page.getByPlaceholder("Search contacts").fill("Hana Ito");
  await expect(tableRows(page).first().getByText("No organization")).toBeVisible();
});

test("Add contact straight after a filter click starts at that filter's status, even on a slow computer", async ({
  page,
}) => {
  await page.goto("/contacts");
  const filter = page.getByRole("group", { name: "Filter by status" });
  await expect(filter.getByRole("button", { name: /^All/ })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  // Six times slower, the filter used to show after the click on Add contact, which opened as a lead.
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Emulation.setCPUThrottlingRate", { rate: 6 });
  await filter.getByRole("button", { name: /^Customers/ }).click();
  await page.getByRole("button", { name: "Add contact" }).click();
  await expect(page.getByRole("dialog", { name: "Add contact" }).getByLabel("Status")).toHaveText(
    /Customer/,
  );
});

test("an email that isn't one gets a message on its field", async ({ page }) => {
  await page.goto("/contacts");
  await page.getByRole("button", { name: "Add contact" }).click();
  const dialog = page.getByRole("dialog", { name: "Add contact" });
  await dialog.getByLabel("Name").fill("Bad Email");
  await dialog.getByLabel("Email").fill("not-an-email");
  await dialog.getByRole("button", { name: "Add contact" }).click();
  await expect(dialog.getByText("Enter an email address like dana@example.com.")).toBeVisible();
  await expect(dialog.getByLabel("Email")).toHaveAttribute("aria-invalid", "true");
});

test("moving a main contact to another organization warns first, then removes them from those deals", async ({
  page,
}) => {
  const dana = await contactByName("Dana Reyes");
  await page.goto(`/contacts/${dana.id}`);
  const deals = page.getByRole("region", { name: "Deals" });
  await expect(deals.getByRole("link", { name: "Website rebuild" })).toBeVisible();
  await expect(deals.getByRole("link", { name: "Lab results portal" })).toBeVisible();

  await page.getByRole("button", { name: "Edit contact" }).click();
  const dialog = page.getByRole("dialog", { name: "Edit contact" });
  await expect(dialog.getByRole("status")).toHaveCount(0);
  await pickRecord(dialog, "Organization", "Fernhill Bank");
  await expect(dialog.getByRole("status")).toHaveText(
    "Dana Reyes will be removed as main contact from 2 deals at Harbor Health.",
  );
  await dialog.getByRole("button", { name: "Save contact" }).click();
  await expect(dialog).toBeHidden();

  await expect(
    page.getByRole("region", { name: "Details" }).getByRole("link", { name: "Fernhill Bank" }),
  ).toBeVisible();
  await expect(deals.getByText("Not the main contact on any deal.")).toBeVisible();
  expect((await dealByName("Website rebuild")).main_contact).toBeNull();
});

test("the contact page shows their organization and the deals where they're main contact", async ({
  page,
}) => {
  await page.goto("/contacts");
  await page.getByPlaceholder("Search contacts").fill("Dana Reyes");
  await tableRows(page).first().getByRole("link", { name: "Dana Reyes" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Dana Reyes" })).toBeVisible();
  await page
    .getByRole("region", { name: "Details" })
    .getByRole("link", { name: "Harbor Health" })
    .click();
  await expect(page.getByRole("heading", { level: 1, name: "Harbor Health" })).toBeVisible();
  await page.goBack();
  await page
    .getByRole("region", { name: "Deals" })
    .getByRole("link", { name: "Website rebuild" })
    .click();
  await expect(page.getByRole("heading", { level: 1, name: "Website rebuild" })).toBeVisible();
});

test("deleting a contact spells out what happens and keeps their deals with no main contact", async ({
  page,
}) => {
  const dana = await contactByName("Dana Reyes");
  const impact = await apiGet<{ activities: number; deals_kept: number }>(
    `/contacts/${dana.id}/delete-impact`,
  );
  await page.goto("/contacts");
  await page.getByPlaceholder("Search contacts").fill("Dana Reyes");
  await tableRows(page).first().getByRole("button", { name: "Delete Dana Reyes" }).click();
  const dialog = page.getByRole("alertdialog");
  await expect(dialog).toContainText(
    `Delete Dana Reyes? The ${impact.activities} activities logged on this contact are deleted. ` +
      `The ${impact.deals_kept} deals where they're main contact are kept, with no main contact. This can't be undone.`,
  );
  await dialog.getByRole("button", { name: "Delete contact" }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByText('No contacts match "Dana Reyes".')).toBeVisible();
  expect((await dealByName("Website rebuild")).main_contact).toBeNull();
});
