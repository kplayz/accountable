import type { Locator, Page } from "@playwright/test";
import { expect, test } from "./fixtures";
import {
  apiGet,
  apiSend,
  column,
  type Deal,
  dealByName,
  dragCard,
  formatDay,
  money,
  pickRecord,
  todayISO,
} from "./helpers";

// Criterion 4: the board. Dragging by mouse and keyboard, the figures, the order of the cards,
// late cards, the 30-day window for Won and Lost, the close date question, and failed saves.

const OPEN = ["new", "qualified", "proposal", "negotiation"];
const STAGE_NAME: Record<string, string> = {
  new: "New",
  qualified: "Qualified",
  proposal: "Proposal",
  negotiation: "Negotiation",
  won: "Won",
  lost: "Lost",
};

/** The board's own rules, worked out here from the API to check the screen against. */
function onBoard(d: Deal, today: string): boolean {
  return OPEN.includes(d.stage) || d.close_date >= shift(today, -30);
}

function shift(iso: string, days: number): string {
  const [y, m, d] = iso.split("-").map(Number);
  const date = new Date(y, m - 1, d + days);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

async function columnFromApi(stage: string): Promise<Deal[]> {
  const today = todayISO();
  const deals = await apiGet<Deal[]>("/deals");
  return deals
    .filter((d) => d.stage === stage && onBoard(d, today))
    .sort((a, b) => a.position - b.position || a.id - b.id);
}

function expected(deals: Deal[]): number {
  return Math.round(deals.reduce((sum, d) => sum + d.value * d.probability, 0) / 100);
}

/** The names of the cards a column shows, top to bottom. */
function names(col: Locator): Locator {
  return col.getByRole("heading", { level: 3 });
}

function cardIn(col: Locator, name: string): Locator {
  return col.getByRole("link", {
    name: new RegExp(`^${name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`),
  });
}

function figure(page: Page, label: string): Locator {
  return page
    .locator("dl > div")
    .filter({ has: page.getByText(label, { exact: true }) })
    .locator("dd");
}

/**
 * Space on a focused card picks it up. The live region says so, then at once says where it is.
 *
 * dnd-kit's keyboard sensor starts listening for the arrow keys in a setTimeout after the pick-up,
 * and the announcement can be drawn before that runs. A key pressed in between is lost. A person
 * can't press the next key that quickly, but a test can on a busy computer. Waiting for a timeout
 * set now means dnd-kit's has run, since timers with the same delay run in the order they're set.
 */
async function pickUp(page: Page, name: string) {
  await page.keyboard.press("Space");
  await expect(
    page.getByText(new RegExp(`^(Picked up ${name}|${name} is over New)`)),
  ).toBeAttached();
  await page.evaluate(() => new Promise((resolve) => setTimeout(resolve)));
}

async function openBoard(page: Page) {
  await page.goto("/pipeline");
  await expect(column(page, "New").getByRole("link").first()).toBeVisible();
}

test("dragging a card from Proposal to Negotiation changes its stage and probability, as the Deals table shows", async ({
  page,
}) => {
  const [moving] = await columnFromApi("proposal");
  await openBoard(page);
  const negotiation = column(page, "Negotiation");
  await dragCard(
    page,
    cardIn(column(page, "Proposal"), moving.name),
    negotiation.getByRole("link").first(),
  );

  await expect(cardIn(negotiation, moving.name)).toBeVisible();
  await expect(cardIn(column(page, "Proposal"), moving.name)).toHaveCount(0);
  await expect.poll(async () => (await dealByName(moving.name)).stage).toBe("negotiation");
  expect((await dealByName(moving.name)).probability).toBe(75);

  await page.getByRole("link", { name: "Deals", exact: true }).click();
  await page.getByPlaceholder("Search deals").fill(moving.name);
  const row = page.locator("tbody tr").filter({ hasText: moving.name });
  await expect(row).toContainText("Negotiation");
  await expect(row).toContainText("75%");
});

test("the figures change as soon as the card is dropped, before the save comes back", async ({
  page,
}) => {
  const deals = await apiGet<Deal[]>("/deals");
  const [moving] = await columnFromApi("proposal");
  const open = deals.filter((d) => OPEN.includes(d.stage));
  const after = open.map((d) =>
    d.id === moving.id ? { ...d, stage: "negotiation", probability: 75 } : d,
  );
  const negotiationAfter = after.filter((d) => d.stage === "negotiation");
  const proposalAfter = after.filter((d) => d.stage === "proposal");
  expect(expected(after)).not.toBe(expected(open));

  let release = () => {};
  const held = new Promise<void>((resolve) => (release = resolve));
  await page.route("**/api/deals/*/move", async (route) => {
    await held;
    await route.continue();
  });

  await openBoard(page);
  await expect(figure(page, "Expected revenue")).toHaveText(money(expected(open)));
  const negotiation = column(page, "Negotiation");
  await dragCard(
    page,
    cardIn(column(page, "Proposal"), moving.name),
    negotiation.getByRole("link").first(),
  );

  // The save is still held back here.
  await expect(figure(page, "Expected revenue")).toHaveText(money(expected(after)));
  await expect(figure(page, "Open pipeline")).toHaveText(
    money(open.reduce((s, d) => s + d.value, 0)),
  );
  await expect(negotiation.getByRole("heading", { level: 2 })).toHaveText(
    `Negotiation${negotiationAfter.length} deals`,
  );
  await expect(negotiation).toContainText(money(negotiationAfter.reduce((s, d) => s + d.value, 0)));
  await expect(negotiation).toContainText(`Expected ${money(expected(negotiationAfter))}`);
  await expect(column(page, "Proposal")).toContainText(
    money(proposalAfter.reduce((s, d) => s + d.value, 0)),
  );
  expect((await dealByName(moving.name)).stage).toBe("proposal");

  release();
  await expect.poll(async () => (await dealByName(moving.name)).stage).toBe("negotiation");
});

test("a card dropped between two cards in another column, and one moved up in its own, stay put after a refresh", async ({
  page,
}) => {
  const qualified = await columnFromApi("qualified");
  const negotiation = await columnFromApi("negotiation");
  const proposal = await columnFromApi("proposal");
  const moving = qualified[0];
  const negotiationOrder = [
    negotiation[0].name,
    negotiation[1].name,
    moving.name,
    ...negotiation.slice(2).map((d) => d.name),
  ];
  const proposalOrder = [
    proposal[2].name,
    proposal[0].name,
    proposal[1].name,
    ...proposal.slice(3).map((d) => d.name),
  ];

  await openBoard(page);
  await dragCard(
    page,
    cardIn(column(page, "Qualified"), moving.name),
    cardIn(column(page, "Negotiation"), negotiation[2].name),
  );
  await expect(names(column(page, "Negotiation"))).toHaveText(negotiationOrder);
  await expect
    .poll(async () => (await columnFromApi("negotiation")).map((d) => d.name))
    .toEqual(negotiationOrder);

  await dragCard(
    page,
    cardIn(column(page, "Proposal"), proposal[2].name),
    cardIn(column(page, "Proposal"), proposal[0].name),
  );
  await expect(names(column(page, "Proposal"))).toHaveText(proposalOrder);
  await expect
    .poll(async () => (await columnFromApi("proposal")).map((d) => d.name))
    .toEqual(proposalOrder);
  expect((await dealByName(proposal[2].name)).probability).toBe(proposal[2].probability);

  await page.reload();
  await expect(names(column(page, "Negotiation"))).toHaveText(negotiationOrder);
  await expect(names(column(page, "Proposal"))).toHaveText(proposalOrder);
});

test("a card can be moved with the keyboard: Space, the arrow keys, then Space", async ({
  page,
}) => {
  const [moving] = await columnFromApi("new");
  await openBoard(page);
  await cardIn(column(page, "New"), moving.name).focus();
  await pickUp(page, moving.name);
  await page.keyboard.press("ArrowRight");
  await expect(page.getByText(`${moving.name} is over Qualified`)).toBeAttached();
  await page.keyboard.press("Space");

  await expect(cardIn(column(page, "Qualified"), moving.name)).toBeVisible();
  await expect.poll(async () => (await dealByName(moving.name)).stage).toBe("qualified");
  expect((await dealByName(moving.name)).probability).toBe(25);
  await expect(page).toHaveURL(/\/pipeline$/);
});

test("Escape puts a held card back where it was", async ({ page }) => {
  const [moving] = await columnFromApi("new");
  const before = (await columnFromApi("new")).map((d) => d.name);
  await openBoard(page);
  await cardIn(column(page, "New"), moving.name).focus();
  await pickUp(page, moving.name);
  await page.keyboard.press("ArrowRight");
  await expect(page.getByText(`${moving.name} is over Qualified`)).toBeAttached();
  await page.keyboard.press("Escape");
  await expect(names(column(page, "New"))).toHaveText(before);
  expect((await dealByName(moving.name)).stage).toBe("new");
});

test("Add deal in a column starts the deal at that stage, and it goes to the top", async ({
  page,
}) => {
  await openBoard(page);
  await column(page, "Qualified").getByRole("button", { name: "Add deal in Qualified" }).click();
  const dialog = page.getByRole("dialog", { name: "Add deal" });
  await expect(dialog.getByLabel("Stage")).toHaveText("Qualified");
  await expect(dialog.getByLabel("Probability of close (%)")).toHaveValue("25");
  await dialog.getByLabel("Name").fill("Branch network audit");
  await pickRecord(dialog, "Organization", "Fernhill Bank");
  await dialog.getByLabel("Value in US dollars").fill("42000");
  await dialog.getByLabel("Close date").fill(todayISO(45));
  await dialog.getByRole("button", { name: "Add deal" }).click();
  await expect(dialog).toBeHidden();

  await expect(names(column(page, "Qualified")).first()).toHaveText("Branch network audit");
  const deal = await dealByName("Branch network audit");
  expect([deal.stage, deal.probability]).toEqual(["qualified", 25]);
});

test("Add deal above the board starts the deal at New", async ({ page }) => {
  await openBoard(page);
  await page.getByRole("button", { name: "Add deal", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "Add deal" });
  await expect(dialog.getByLabel("Stage")).toHaveText("New");
  await expect(dialog.getByLabel("Probability of close (%)")).toHaveValue("10");
});

test("late cards say Late, with their close date", async ({ page }) => {
  const today = todayISO();
  const deals = await apiGet<Deal[]>("/deals");
  const late = deals.filter((d) => OPEN.includes(d.stage) && d.close_date < today);
  expect(late.length).toBe(4);

  await openBoard(page);
  await expect(page.getByRole("main").getByText("Late", { exact: true })).toHaveCount(late.length);
  for (const d of late) {
    const c = cardIn(column(page, STAGE_NAME[d.stage]), d.name);
    await expect(c).toContainText("Late");
    await expect(c.locator("time")).toHaveAttribute("datetime", d.close_date);
  }
});

test("clicking a card opens the deal's page", async ({ page }) => {
  const [deal] = await columnFromApi("negotiation");
  await openBoard(page);
  await cardIn(column(page, "Negotiation"), deal.name).click();
  await expect(page).toHaveURL(new RegExp(`/deals/${deal.id}$`));
  await expect(page.getByRole("heading", { level: 1, name: deal.name })).toBeVisible();
});

test("Won and Lost show only the last 30 days, with figures for the cards they show", async ({
  page,
}) => {
  const today = todayISO();
  const deals = await apiGet<Deal[]>("/deals");
  await openBoard(page);
  for (const stage of ["won", "lost"]) {
    const all = deals.filter((d) => d.stage === stage);
    const shown = await columnFromApi(stage);
    expect(shown.length).toBeLessThan(all.length);
    expect(shown.every((d) => d.close_date >= shift(today, -30))).toBe(true);

    const col = column(page, STAGE_NAME[stage]);
    await expect(names(col)).toHaveText(shown.map((d) => d.name));
    await expect(col.getByRole("heading", { level: 2 })).toHaveText(
      `${STAGE_NAME[stage]}${shown.length} deals`,
    );
    await expect(col).toContainText(money(shown.reduce((s, d) => s + d.value, 0)));
    await expect(col).toContainText("Last 30 days");
  }
});

test("a drop in Won asks about the close date: Keep leaves it, Set to changes it to today", async ({
  page,
}) => {
  const today = todayISO();
  const [first, second] = (await columnFromApi("negotiation")).filter(
    (d) => d.close_date !== today,
  );

  await openBoard(page);
  const won = column(page, "Won");
  await dragCard(
    page,
    cardIn(column(page, "Negotiation"), first.name),
    won.getByRole("link").first(),
  );
  let dialog = page.getByRole("dialog", { name: "Set the close date to today?" });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole("button", { name: `Set to ${formatDay(today)}` })).toBeVisible();
  await dialog.getByRole("button", { name: `Keep ${formatDay(first.close_date)}` }).click();
  await expect(dialog).toBeHidden();
  const kept = await dealByName(first.name);
  expect([kept.stage, kept.close_date]).toEqual(["won", first.close_date]);

  await dragCard(
    page,
    cardIn(column(page, "Negotiation"), second.name),
    won.getByRole("link").first(),
  );
  dialog = page.getByRole("dialog", { name: "Set the close date to today?" });
  await dialog.getByRole("button", { name: `Set to ${formatDay(today)}` }).click();
  await expect(dialog).toBeHidden();
  await expect.poll(async () => (await dealByName(second.name)).close_date).toBe(today);
  expect((await dealByName(second.name)).stage).toBe("won");
  await expect(cardIn(won, second.name)).toContainText(formatDay(today));
});

test("an empty column still takes a card", async ({ page }) => {
  for (const d of await columnFromApi("lost")) {
    await apiSend("POST", `/deals/${d.id}/move`, { stage: "won", before_id: null });
  }
  const [moving] = await columnFromApi("proposal");

  await openBoard(page);
  const lost = column(page, "Lost");
  await expect(lost.getByRole("link")).toHaveCount(0);
  await dragCard(page, cardIn(column(page, "Proposal"), moving.name), lost, "inside");
  // Answer the close date question before looking at the column: once the move is saved, which can
  // take a few milliseconds, the dialog hides the board from screen readers, and from getByRole.
  const dialog = page.getByRole("dialog", { name: "Set the close date to today?" });
  await dialog.getByRole("button", { name: `Keep ${formatDay(moving.close_date)}` }).click();
  await expect(dialog).toBeHidden();
  await expect(cardIn(lost, moving.name)).toBeVisible();
  const saved = await dealByName(moving.name);
  expect([saved.stage, saved.probability]).toEqual(["lost", 0]);
});

test.describe("when the save fails", () => {
  test.use({ allowConsole: [/status of 500/] });

  test("the card goes back and a message says so", async ({ page }) => {
    const [moving] = await columnFromApi("proposal");
    const proposalBefore = (await columnFromApi("proposal")).map((d) => d.name);
    await page.route("**/api/deals/*/move", (route) =>
      route.fulfill({
        status: 500,
        contentType: "application/json",
        body: JSON.stringify({ detail: "Database is locked" }),
      }),
    );

    await openBoard(page);
    await dragCard(
      page,
      cardIn(column(page, "Proposal"), moving.name),
      column(page, "Negotiation").getByRole("link").first(),
    );
    await expect(page.getByText("Couldn't move the deal. Try again.")).toBeVisible();
    await expect(names(column(page, "Proposal"))).toHaveText(proposalBefore);
    await expect(cardIn(column(page, "Negotiation"), moving.name)).toHaveCount(0);
    expect((await dealByName(moving.name)).stage).toBe("proposal");
  });
});
