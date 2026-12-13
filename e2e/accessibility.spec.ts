import AxeBuilder from "@axe-core/playwright";
import type { Locator, Page } from "@playwright/test";
import { expect, test } from "./fixtures";
import {
  apiGet,
  askCopilot,
  card,
  column,
  contactByName,
  type Deal,
  dealByName,
  dragCard,
  orgByName,
  PEOPLE,
  scriptedModel,
  startInDarkMode,
} from "./helpers";

// Q8: keyboard access, a visible focus ring, labelled fields and readable contrast. axe checks
// every screen and every dialog, the sign-in screen included, for serious and critical problems,
// contrast included, in light mode and again in dark mode.

const MODES = ["light", "dark"] as const;

/**
 * axe's serious and critical findings on the page once it settles, one line each. Fades finish
 * first: a toast that has just appeared is faint for a moment, and axe would fail its contrast.
 */
async function expectNoSeriousProblems(page: Page, where: string) {
  await page.evaluate(() =>
    Promise.all(
      document
        .getAnimations()
        .filter(
          (a) => a.playState === "running" && a.effect?.getComputedTiming().endTime !== Infinity,
        )
        .map((a) => a.finished.catch(() => {})), // An element removed mid-fade cancels its fade.
    ),
  );
  const results = await new AxeBuilder({ page }).analyze();
  const serious = results.violations
    .filter((v) => v.impact === "serious" || v.impact === "critical")
    .map(
      (v) =>
        `${v.id} (${v.impact}): ${v.help}, at ${v.nodes
          .map((n) => n.target.join(" "))
          .slice(0, 3)
          .join("; ")}`,
    );
  expect(serious, `axe on ${where}`).toEqual([]);
}

async function open(page: Page, path: string, heading: string) {
  await page.goto(path);
  await expect(page.getByRole("heading", { level: 1, name: heading })).toBeVisible();
  await page.waitForLoadState("networkidle");
}

const CERULEAN = "rgb(17, 138, 178)";
/** Dark mode's ring, since Cerulean only reaches about 3:1 on its Midnight dialogs. */
const LIGHT_CERULEAN = "rgb(92, 195, 230)";
const SEA_GREEN = "rgb(6, 214, 160)";

/**
 * The focused element has the 2px focus ring: Cerulean (the lighter one in dark mode), or Sea
 * Green on the Midnight sidebar, where Cerulean would only just reach 3:1 against the background.
 */
async function expectFocusRing(page: Page, what: string, color = CERULEAN) {
  const ring = await page.evaluate(async () => {
    const focused = document.activeElement as HTMLElement;
    // The activity type's radios are drawn as pills, and the pill around the radio shows the ring.
    const pill = focused.matches('input[type="radio"]') ? focused.closest("label") : null;
    const el = pill ?? focused;
    await Promise.all(el.getAnimations().map((a) => a.finished)); // links fade their colors in
    const style = getComputedStyle(el);
    return { style: style.outlineStyle, width: style.outlineWidth, color: style.outlineColor };
  });
  expect(ring, `focus ring on ${what}`).toEqual({ style: "solid", width: "2px", color });
}

/**
 * The dialog's form fields: text boxes, date and number inputs, selects and pickers. Radix keeps a
 * hidden native select beside each of its selects for the browser's form filling; that one is
 * left out, since nobody reaches it.
 */
function fields(dialog: Locator): Locator {
  return dialog.locator(
    ':is(input:not([type="hidden"]), textarea, select, [role="combobox"]):not([aria-hidden="true"])',
  );
}

for (const mode of MODES) {
  test(`axe finds no serious problems on any screen, in ${mode} mode`, async ({ page }) => {
    if (mode === "dark") await startInDarkMode(page);
    const org = await orgByName("Northgate Hotels");
    const contact = await contactByName("Dana Reyes");
    const deal = await dealByName("Website rebuild");
    for (const [path, heading] of [
      ["/", "Dashboard"],
      ["/organizations", "Organizations"],
      ["/contacts", "Contacts"],
      ["/deals", "Deals"],
      ["/pipeline", "Pipeline"],
      [`/organizations/${org.id}`, org.name],
      [`/contacts/${contact.id}`, contact.name],
      [`/deals/${deal.id}`, deal.name],
      ["/no-such-page", "Page not found"],
    ]) {
      await open(page, path, heading);
      await expectNoSeriousProblems(page, path);
    }
  });

  test(`axe finds no serious problems in any dialog or picker, in ${mode} mode`, async ({
    page,
  }) => {
    if (mode === "dark") await startInDarkMode(page);
    const check = async (dialog: Locator, where: string) => {
      await expect(dialog).toBeVisible();
      await expectNoSeriousProblems(page, where);
    };
    const close = async (dialog: Locator) => {
      await page.keyboard.press("Escape");
      await expect(dialog).toBeHidden();
    };

    await open(page, "/organizations", "Organizations");
    await page.getByRole("button", { name: "Add organization" }).click();
    await check(page.getByRole("dialog", { name: "Add organization" }), "Add organization");
    await close(page.getByRole("dialog", { name: "Add organization" }));
    await page
      .locator("tbody tr")
      .first()
      .getByRole("button", { name: /^Delete / })
      .click();
    await check(page.getByRole("alertdialog"), "the delete question");
    await close(page.getByRole("alertdialog"));

    await open(page, "/contacts", "Contacts");
    await page.getByRole("button", { name: "Add contact" }).click();
    const addContact = page.getByRole("dialog", { name: "Add contact" });
    await check(addContact, "Add contact");
    await addContact.getByLabel("Organization", { exact: true }).click();
    await check(page.getByPlaceholder("Search", { exact: true }), "the organization picker");
    await page.keyboard.press("Escape");
    await close(addContact);

    const deal = await dealByName("Website rebuild");
    await open(page, `/deals/${deal.id}`, deal.name);
    await page.getByRole("button", { name: "Edit deal" }).click();
    const editDeal = page.getByRole("dialog", { name: "Edit deal" });
    await check(editDeal, "Edit deal");
    await editDeal.getByLabel("Stage", { exact: true }).click();
    await check(page.getByRole("listbox"), "the stage list");
    await page.keyboard.press("Escape");
    await close(editDeal);

    await page.getByRole("button", { name: "Log activity" }).click();
    const log = page.getByRole("dialog", { name: "Log activity" });
    await check(log, "Log activity");
    await log.getByLabel("Description").fill("Checked the dialog");
    await log.getByRole("button", { name: "Log activity" }).click();
    await expect(log).toBeHidden();
    await page
      .getByRole("list", { name: "Timeline" })
      .getByRole("button", { name: "Edit note" })
      .first()
      .click();
    await check(page.getByRole("dialog", { name: "Edit note" }), "Edit note");
    await close(page.getByRole("dialog", { name: "Edit note" }));

    const org = await orgByName("Northgate Hotels");
    await open(page, `/organizations/${org.id}`, org.name);
    await page.getByRole("button", { name: "Edit organization" }).click();
    await check(page.getByRole("dialog", { name: "Edit organization" }), "Edit organization");
    await close(page.getByRole("dialog", { name: "Edit organization" }));

    const contact = await contactByName("Dana Reyes");
    await open(page, `/contacts/${contact.id}`, contact.name);
    await page.getByRole("button", { name: "Edit contact" }).click();
    await check(page.getByRole("dialog", { name: "Edit contact" }), "Edit contact");
    await close(page.getByRole("dialog", { name: "Edit contact" }));

    await open(page, "/pipeline", "Pipeline");
    const moving = (await apiGet<Deal[]>("/deals")).find((d) => d.stage === "negotiation")!;
    await dragCard(page, card(page, moving.name), column(page, "Won").getByRole("link").first());
    await check(
      page.getByRole("dialog", { name: "Set the close date to today?" }),
      "the close date question",
    );
  });

  test.describe("signed out", () => {
    test.use({ signedIn: false });

    test(`axe finds no serious problems on the sign-in screen, in ${mode} mode`, async ({
      page,
    }) => {
      if (mode === "dark") await startInDarkMode(page);
      await page.goto("/");
      await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible();
      await expect(page.getByText(PEOPLE.priya.email)).toBeVisible();
      await expectNoSeriousProblems(page, "the sign-in screen");
    });
  });

  test(`Tab reaches the sidebar and the table's actions, with a focus ring, in ${mode} mode`, async ({
    page,
  }) => {
    if (mode === "dark") await startInDarkMode(page);
    const ring = mode === "dark" ? LIGHT_CERULEAN : CERULEAN;
    await open(page, "/organizations", "Organizations");
    const first = (await page.locator("tbody tr").first().getByRole("link").first().textContent())!;
    const sidebar = ["Dashboard", "Organizations", "Contacts", "Deals", "Pipeline", "Dark mode"];
    const wanted = [...sidebar, "Add organization", `Edit ${first}`, `Delete ${first}`];
    const reached: string[] = [];
    for (let i = 0; i < 40 && reached.length < wanted.length; i++) {
      await page.keyboard.press("Tab");
      const name = await page.evaluate(() => {
        const el = document.activeElement as HTMLElement;
        return el.getAttribute("aria-label") ?? el.textContent?.trim() ?? "";
      });
      if (wanted.includes(name) && !reached.includes(name)) {
        reached.push(name);
        await expectFocusRing(page, name, sidebar.includes(name) ? SEA_GREEN : ring);
      }
    }
    expect(reached).toEqual(wanted);
  });
}

test("every field in every form has a label, and Tab reaches each one with a focus ring", async ({
  page,
}) => {
  const deal = await dealByName("Website rebuild");
  const forms: [string, string, string][] = [
    ["/organizations", "Add organization", "Add organization"],
    ["/contacts", "Add contact", "Add contact"],
    ["/deals", "Add deal", "Add deal"],
    [`/deals/${deal.id}`, "Log activity", "Log activity"],
  ];
  for (const [path, button, name] of forms) {
    await page.goto(path);
    await page.getByRole("button", { name: button }).first().focus();
    await page.keyboard.press("Enter");
    const dialog = page.getByRole("dialog", { name });
    await expect(dialog).toBeVisible();

    const all = await fields(dialog).count();
    expect(all, `fields in ${name}`).toBeGreaterThan(1);
    for (let i = 0; i < all; i++) {
      await expect(fields(dialog).nth(i), `field ${i + 1} in ${name}`).toHaveAccessibleName(/\S/);
    }

    // Main contact waits for an organization, so only the fields open now take focus. A group of
    // radios is one Tab stop, with the arrow keys moving inside it.
    const enabled = fields(dialog).and(dialog.locator(":enabled"));
    const keys = await enabled.evaluateAll((els) =>
      els.map((el, i) => {
        const key = el.matches('input[type="radio"]')
          ? `radios ${el.getAttribute("name")}`
          : String(i);
        el.setAttribute("data-field", key);
        return key;
      }),
    );
    const count = new Set(keys).size;

    // Tab round the dialog: focus stays inside it, so every field comes round.
    const reached = new Set<string>();
    for (let i = 0; i < 30 && reached.size < count; i++) {
      await page.keyboard.press("Tab");
      const field = await page.evaluate(
        () => document.activeElement?.getAttribute("data-field") ?? null,
      );
      if (field !== null && !reached.has(field)) {
        reached.add(field);
        await expectFocusRing(page, `${name}, ${field}`);
      }
    }
    expect(reached.size, `fields Tab reaches in ${name}`).toBe(count);
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
  }
});

for (const mode of MODES) {
  test(`the Copilot panel has no serious problems, in ${mode} mode`, async ({ page }) => {
    if (mode === "dark") await startInDarkMode(page);
    const deal = await dealByName("Website rebuild");
    const stage = deal.stage === "negotiation" ? "proposal" : "negotiation";
    await scriptedModel(page, [
      { uses: [["get_deal", { id: deal.id }]] },
      { content: "Here it is.", uses: [["edit_deal", { id: deal.id, stage }]] },
    ]);
    await open(page, "/", "Dashboard");
    const panel = await askCopilot(page);
    await expectNoSeriousProblems(page, "the empty panel");

    await askCopilot(page, "Move the website rebuild");
    await expect(panel.getByRole("button", { name: "Confirm" })).toBeVisible();
    await expectNoSeriousProblems(page, "the panel with a tool line, an answer and a card");
  });
}
