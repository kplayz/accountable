import type { Locator, Page } from "@playwright/test";
import { expect, test } from "./fixtures";
import {
  apiGet,
  chooseOption,
  contactByName,
  type Deal,
  dealByName,
  money,
  moneyShort,
  monthStart,
  todayISO,
} from "./helpers";

// Criteria 5 and 6: the dashboard's figures match the data, the three charts are drawn with
// their labels, and the follow-ups and recent activity work and link to their records.

const OPEN = ["new", "qualified", "proposal", "negotiation"];

type Entry = {
  id: number;
  description: string;
  follow_up_date: string | null;
  contact: { id: number; name: string } | null;
  deal: { id: number; name: string } | null;
};
type Dashboard = {
  funnel: { stage: string; value: number; count: number }[];
  months: { month: string; revenue: number; deals: number }[];
  follow_ups: { overdue: Entry[]; coming_up: Entry[] };
  recent: Entry[];
};

function region(scope: Page | Locator, name: string): Locator {
  return scope.getByRole("region", { name, exact: true });
}

/** A follow-ups list, Overdue or Coming up, with "Show N more" opened. */
async function followUpList(page: Page, name: "Overdue" | "Coming up"): Promise<Locator> {
  const group = region(region(page, "Follow-ups"), name);
  const more = group.getByRole("button", { name: /^Show \d+ more$/ });
  if (await more.isVisible()) await more.click();
  return group.getByRole("listitem");
}

/** A short amount ($2.25M) on screen, with the full amount on hover and for screen readers. */
async function expectShortMoney(scope: Locator, value: number) {
  const amount = scope.getByTitle(money(value), { exact: true });
  await expect(amount.locator('[aria-hidden="true"]')).toHaveText(moneyShort(value));
  await expect(amount.locator(".sr-only")).toHaveText(money(value));
}

async function openDashboard(page: Page) {
  await page.goto("/");
  await expect(region(page, "Recent activity").getByRole("listitem").first()).toBeVisible();
}

/** The figures in 3.7, worked out here from the deals themselves. */
function figuresFrom(deals: Deal[]) {
  const thisMonth = monthStart(0).slice(0, 7);
  const lastMonth = monthStart(1).slice(0, 7);
  const since = monthStart(11);
  const open = deals.filter((d) => OPEN.includes(d.stage));
  const won = (month: string) =>
    deals.filter((d) => d.stage === "won" && d.close_date.startsWith(month));
  const closed = deals.filter((d) => d.close_date >= since && d.close_date < monthStart(-1));
  return {
    openValue: open.reduce((s, d) => s + d.value, 0),
    openCount: open.length,
    expected: Math.round(open.reduce((s, d) => s + d.value * d.probability, 0) / 100),
    wonThisMonth: won(thisMonth),
    wonLastMonth: won(lastMonth).reduce((s, d) => s + d.value, 0),
    won12: closed.filter((d) => d.stage === "won").length,
    lost12: closed.filter((d) => d.stage === "lost").length,
    revenue12: closed.filter((d) => d.stage === "won").reduce((s, d) => s + d.value, 0),
  };
}

test("the four figures equal what the deals add up to", async ({ page }) => {
  const f = figuresFrom(await apiGet<Deal[]>("/deals"));
  const lastMonthName = new Date(`${monthStart(1)}T12:00:00`).toLocaleString("en-US", {
    month: "long",
  });
  const wonCount = f.wonThisMonth.length;

  await openDashboard(page);
  const open = region(page, "Open pipeline");
  await expectShortMoney(open, f.openValue);
  await expect(open).toContainText(`${f.openCount} open deals`);

  await expectShortMoney(region(page, "Expected revenue"), f.expected);

  const wonValue = f.wonThisMonth.reduce((s, d) => s + d.value, 0);
  const won = region(page, "Won this month");
  await expectShortMoney(won, wonValue);
  await expect(won).toContainText(
    `${wonCount} ${wonCount === 1 ? "deal" : "deals"} so far. ${lastMonthName}: ${money(f.wonLastMonth)}`,
  );

  const rate = region(page, "Win rate");
  await expect(rate).toContainText(`${Math.round((f.won12 / (f.won12 + f.lost12)) * 100)}%`);
  await expect(rate).toContainText(`${f.won12} won and ${f.lost12} lost in 12 months`);
});

test("the line chart, the bar chart and the funnel are drawn with their labels", async ({
  page,
}) => {
  const f = figuresFrom(await apiGet<Deal[]>("/deals"));
  const data = await apiGet<Dashboard>("/dashboard");
  await openDashboard(page);

  const revenue = region(page, "Revenue won by month");
  await expect(revenue).toContainText(money(f.revenue12));
  await expect(revenue.locator(".recharts-area-curve")).toBeVisible();
  await expect(revenue.locator(".recharts-xAxis .recharts-cartesian-axis-tick")).toHaveCount(12);
  await expect(revenue.getByText("Best month", { exact: true })).toBeVisible();
  await expect(revenue.getByText("So far", { exact: true })).toBeVisible();
  const current = data.months[data.months.length - 1];
  await expect(revenue.locator(".recharts-label-list")).toContainText(
    `${moneyShort(current.revenue)}So far`,
  );

  const bars = region(page, "Deals won by month");
  await expect(bars.locator(".recharts-bar-rectangle")).toHaveCount(12);
  await expect(bars.locator(".recharts-label-list text").last()).toHaveText(String(current.deals));

  const funnel = region(page, "Value reaching each stage");
  await expect(funnel.locator("polygon")).toHaveCount(5);
  const rows = funnel
    .getByRole("list", { name: "Value reaching each stage" })
    .getByRole("listitem");
  await expect(rows).toHaveCount(5);
  const names = ["New", "Qualified", "Proposal", "Negotiation", "Won"];
  for (const [i, stage] of data.funnel.entries()) {
    await expect(rows.nth(i)).toContainText(names[i]);
    await expectShortMoney(rows.nth(i), stage.value);
    await expect(rows.nth(i)).toContainText(`${stage.count} deals`);
    if (i > 0) {
      await expect(rows.nth(i)).toContainText(
        `${Math.round((stage.value / data.funnel[i - 1].value) * 100)}%`,
      );
    }
  }
  await expect(funnel).toContainText(
    "Percentages show how much of the value at the stage before got this far.",
  );
});

test("the overdue and coming-up lists match the data, in order", async ({ page }) => {
  const data = await apiGet<Dashboard>("/dashboard");
  expect(data.follow_ups.overdue).toHaveLength(5);
  expect(data.follow_ups.coming_up).toHaveLength(6);
  await openDashboard(page);

  for (const [name, entries] of [
    ["Overdue", data.follow_ups.overdue],
    ["Coming up", data.follow_ups.coming_up],
  ] as const) {
    const items = await followUpList(page, name);
    await expect(items).toHaveCount(entries.length);
    for (const [i, entry] of entries.entries()) {
      await expect(items.nth(i)).toContainText(entry.description);
      await expect(items.nth(i).getByRole("link")).toHaveText((entry.deal ?? entry.contact)!.name);
    }
  }
  const overdue = await followUpList(page, "Overdue");
  await expect(overdue.first()).toContainText(/\d+ days? overdue/);
  await expect((await followUpList(page, "Coming up")).first()).toContainText("Today");
});

test("marking a follow-up done takes it off the dashboard", async ({ page }) => {
  const data = await apiGet<Dashboard>("/dashboard");
  const first = data.follow_ups.overdue[0];
  await openDashboard(page);
  const overdue = region(region(page, "Follow-ups"), "Overdue");
  await overdue.getByRole("checkbox", { name: `Mark done: ${first.description}` }).click();
  await expect(overdue.getByText(first.description)).toHaveCount(0);
  await expect(overdue.getByRole("listitem")).toHaveCount(4);
  await expect(overdue.getByRole("heading")).toHaveText(/^Overdue\s*4$/);
  expect((await apiGet<Dashboard>("/dashboard")).follow_ups.overdue.map((e) => e.id)).not.toContain(
    first.id,
  );
});

test("the names in follow-ups and recent activity link to their pages", async ({ page }) => {
  const data = await apiGet<Dashboard>("/dashboard");
  const followUp = data.follow_ups.overdue[0];
  const record = followUp.deal ?? followUp.contact!;
  await openDashboard(page);
  await (
    await followUpList(page, "Overdue")
  )
    .first()
    .getByRole("link", { name: record.name })
    .click();
  await expect(page).toHaveURL(new RegExp(`/(deals|contacts)/${record.id}$`));
  await expect(page.getByRole("heading", { level: 1, name: record.name })).toBeVisible();

  const recent = data.recent[0];
  const target = recent.deal ?? recent.contact!;
  await openDashboard(page);
  await region(page, "Recent activity")
    .getByRole("listitem")
    .first()
    .getByRole("link", { name: target.name })
    .click();
  await expect(page.getByRole("heading", { level: 1, name: target.name })).toBeVisible();
});

test("a new follow-up due tomorrow appears under Coming up", async ({ page }) => {
  const contact = await contactByName("Marcus Bell");
  await page.goto(`/contacts/${contact.id}`);
  await page.getByRole("button", { name: "Log activity" }).click();
  const dialog = page.getByRole("dialog", { name: "Log activity" });
  await dialog.getByRole("radio", { name: "Call" }).check();
  await dialog.getByLabel("Description").fill("Ask about the second warehouse");
  await dialog.getByLabel("Follow-up date").fill(todayISO(1));
  await dialog.getByRole("button", { name: "Log activity" }).click();
  await expect(dialog).toBeHidden();

  await page
    .getByRole("navigation", { name: "Sections" })
    .getByRole("link", { name: "Dashboard" })
    .click();
  const item = (await followUpList(page, "Coming up")).filter({
    hasText: "Ask about the second warehouse",
  });
  await expect(item).toContainText("Tomorrow");
  await expect(item.getByRole("link", { name: "Marcus Bell" })).toBeVisible();
  await expect(region(page, "Recent activity").getByRole("listitem").first()).toContainText(
    "Ask about the second warehouse",
  );
});

test("marking a deal won updates Won this month, and this month's point and bar", async ({
  page,
}) => {
  const deals = await apiGet<Deal[]>("/deals");
  const before = figuresFrom(deals);
  const data = await apiGet<Dashboard>("/dashboard");
  const current = data.months[data.months.length - 1];
  const deal = deals.filter((d) => d.stage === "negotiation").sort((a, b) => b.value - a.value)[0];
  const wonValue = before.wonThisMonth.reduce((s, d) => s + d.value, 0) + deal.value;

  await page.goto(`/deals/${deal.id}`);
  await page.getByRole("button", { name: "Edit deal" }).click();
  const dialog = page.getByRole("dialog", { name: "Edit deal" });
  await chooseOption(dialog, "Stage", "Won");
  await dialog.getByLabel("Close date").fill(todayISO());
  await dialog.getByRole("button", { name: "Save deal" }).click();
  await expect(dialog).toBeHidden();
  expect((await dealByName(deal.name)).stage).toBe("won");

  await page
    .getByRole("navigation", { name: "Sections" })
    .getByRole("link", { name: "Dashboard" })
    .click();
  const won = region(page, "Won this month");
  await expectShortMoney(won, wonValue);
  await expect(won).toContainText(`${before.wonThisMonth.length + 1} deals so far`);
  await expect(region(page, "Revenue won by month").locator(".recharts-label-list")).toContainText(
    `${moneyShort(current.revenue + deal.value)}So far`,
  );
  await expect(
    region(page, "Deals won by month").locator(".recharts-label-list text").last(),
  ).toHaveText(String(current.deals + 1));
  const recent = region(page, "Recent activity").getByRole("listitem");
  await expect(
    recent.nth(0).or(recent.nth(1)).filter({ hasText: "Moved from Negotiation to Won" }),
  ).toBeVisible();
});
