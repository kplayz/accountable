import { type Locator, type Page, expect } from "@playwright/test";
import { API_URL } from "./playwright.config";

export type Deal = {
  id: number;
  name: string;
  organization: { id: number; name: string };
  main_contact: { id: number; name: string } | null;
  stage: string;
  value: number;
  probability: number;
  close_date: string;
  position: number;
};

export type Person = { id: string; name: string; email: string };

/**
 * The made-up people of the sample data, with the ids `seed.MADE_UP_PEOPLE` gives them (3.8).
 * `name` is the name the app shows.
 */
export const PEOPLE = {
  priya: {
    id: "00000000-0000-4000-8000-000000000001",
    name: "Priya Shah",
    email: "priya@accountable.example",
  },
  sam: {
    id: "00000000-0000-4000-8000-000000000002",
    name: "Sam Okafor",
    email: "sam@accountable.example",
  },
  lena: {
    id: "00000000-0000-4000-8000-000000000003",
    name: "Lena Ortiz",
    email: "lena@accountable.example",
  },
  // No display name, so the app shows the email (R26).
  jordan: {
    id: "00000000-0000-4000-8000-000000000004",
    name: "jordan@accountable.example",
    email: "jordan@accountable.example",
  },
} satisfies Record<string, Person>;

/** Where the browser keeps the local stand-in's sign-in, as `{ "token" }` (3.12). */
export const SESSION_KEY = "accountable-session";

/**
 * A request to the e2e backend on a connection of its own. `resetData()` blocks Node while the
 * seed runs, and a seed longer than uvicorn's 5 seconds of keep-alive leaves a kept connection
 * closed at the far end without Node noticing, so the next request on it fails with ECONNRESET.
 */
function backend(
  path: string,
  init: { method?: string; headers?: Record<string, string>; body?: string } = {},
): Promise<Response> {
  return fetch(`${API_URL}/api${path}`, {
    ...init,
    headers: { ...init.headers, Connection: "close" },
  });
}

// The stand-in's tokens last 30 days, and resetting the data keeps its key, so one each will do.
const tokens = new Map<string, string>();

/** A stand-in token for a made-up person, from the e2e backend's own sign-in route (3.4). */
export async function tokenFor(person: Person): Promise<string> {
  const kept = tokens.get(person.id);
  if (kept) return kept;
  const response = await backend("/local/sign-in", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ person_id: person.id }),
  });
  if (!response.ok) throw new Error(`Signing in as ${person.name} gave ${response.status}`);
  const { token } = (await response.json()) as { token: string };
  tokens.set(person.id, token);
  return token;
}

/** Reads straight from the e2e backend, to check what the screen shows. */
export async function apiGet<T>(path: string, as: Person = PEOPLE.priya): Promise<T> {
  const response = await backend(path, {
    headers: { Authorization: `Bearer ${await tokenFor(as)}` },
  });
  if (!response.ok) throw new Error(`GET ${path} gave ${response.status}`);
  return (await response.json()) as T;
}

/** Changes data straight through the e2e backend, signed in as Priya Shah unless `as` says. */
export async function apiSend<T>(
  method: string,
  path: string,
  body?: unknown,
  as: Person = PEOPLE.priya,
): Promise<T> {
  const response = await backend(path, {
    method,
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${await tokenFor(as)}`,
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (!response.ok)
    throw new Error(`${method} ${path} gave ${response.status}: ${await response.text()}`);
  return (response.status === 204 ? undefined : await response.json()) as T;
}

export async function dealByName(name: string): Promise<Deal> {
  const deals = await apiGet<Deal[]>("/deals");
  const deal = deals.find((d) => d.name === name);
  if (!deal) throw new Error(`No deal called ${name}`);
  return deal;
}

/** Saves dark mode before every page load, so the page is dark from its first draw (spec 2.7). */
export async function startInDarkMode(page: Page) {
  await page.addInitScript(() => localStorage.setItem("accountable-theme", "dark"));
}

/** Today on this computer, as YYYY-MM-DD. */
export function todayISO(offsetDays = 0): string {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** Dec 3, 2026 */
export function formatDay(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number);
  return `${MONTHS[m - 1]} ${d}, ${y}`;
}

export function money(n: number): string {
  return `$${Math.round(n).toLocaleString("en-US")}`;
}

/** The short form the dashboard uses on charts: $950, $50k, $1.2M. Written out here to check it. */
export function moneyShort(amount: number): string {
  const n = Math.round(amount);
  const trim = (x: number, digits: number) => x.toFixed(digits).replace(/\.?0+$/, "");
  if (Math.abs(n) < 1000) return `$${n}`;
  if (Math.abs(n) < 999_500) {
    const k = n / 1000;
    return `$${Math.abs(k) < 10 ? trim(k, 1) : Math.round(k)}k`;
  }
  return `$${trim(n / 1_000_000, 2)}M`;
}

/** The first of the month `back` months before this one, as YYYY-MM-DD. */
export function monthStart(back = 0): string {
  const d = new Date();
  const first = new Date(d.getFullYear(), d.getMonth() - back, 1);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${first.getFullYear()}-${pad(first.getMonth() + 1)}-01`;
}

/** A board column, found by its stage name. */
export function column(page: Page, stage: string): Locator {
  return page.getByRole("region", { name: `${stage} column` });
}

export function card(page: Page, name: string): Locator {
  return page.getByRole("link", {
    name: new RegExp(`^${name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`),
  });
}

/**
 * Drags a board card with the mouse: press, move a few pixels past dnd-kit's 5px start
 * distance, glide to the target in steps, then release.
 *
 * The glide first lines up with the target inside the card's own column, then crosses into the
 * target's column. A slot opens wherever the pointer first meets a card in another column and
 * pushes the cards below it down, so a diagonal glide could open it above an earlier card.
 */
export async function dragCard(
  page: Page,
  source: Locator,
  target: Locator,
  where: "above" | "below" | "inside" = "above",
) {
  await source.scrollIntoViewIfNeeded();
  const from = await source.boundingBox();
  if (!from) throw new Error("The card to drag isn't on screen.");
  const startX = from.x + from.width / 2;
  const startY = from.y + from.height / 2;
  await page.mouse.move(startX, startY);
  await page.mouse.down();
  await page.mouse.move(startX, startY + 8, { steps: 2 });

  const to = await target.boundingBox();
  if (!to) throw new Error("The drop target isn't on screen.");
  const x = to.x + to.width / 2;
  const y =
    where === "above"
      ? to.y + Math.min(8, to.height / 4)
      : where === "below"
        ? to.y + to.height - 6
        : to.y + to.height / 2;
  await page.mouse.move(startX, y, { steps: 12 });
  await page.mouse.move(x, y, { steps: 16 });
  await page.waitForTimeout(150); // let dnd-kit settle the slot under the pointer
  await page.mouse.move(x, y + 1, { steps: 2 });
  await page.mouse.up();
}

/** The page itself doesn't scroll sideways, whatever scrolls inside it. */
export async function expectPageNotToScrollSideways(page: Page) {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
}

/** The page doesn't scroll sideways, and every table fits the panel it sits in. */
export async function expectNoHorizontalScroll(page: Page) {
  await expectPageNotToScrollSideways(page);
  const tables = await page.locator("table").evaluateAll((all) =>
    all.map((table) => {
      // The box the table scrolls in when a page is narrow has padding, which isn't room for it.
      const box = table.parentElement!;
      const { paddingLeft, paddingRight } = getComputedStyle(box);
      const room = box.clientWidth - parseFloat(paddingLeft) - parseFloat(paddingRight);
      return table.getBoundingClientRect().width - room;
    }),
  );
  for (const [i, past] of tables.entries()) {
    expect(past, `table ${i + 1} runs ${past}px past its panel`).toBeLessThanOrEqual(0);
  }
}

/** Chooses a record in a RecordPicker (cmdk in a popover), found by its field label. */
export async function pickRecord(scope: Page | Locator, label: string, name: string) {
  const page = "page" in scope ? scope.page() : scope;
  await scope.getByLabel(label, { exact: true }).click();
  const search = page.getByPlaceholder("Search", { exact: true });
  await search.fill(name);
  await page.getByRole("option", { name, exact: true }).click();
}

/** Chooses an option in a Radix select, found by its field label. */
export async function chooseOption(scope: Page | Locator, label: string, option: string) {
  const page = "page" in scope ? scope.page() : scope;
  await scope.getByLabel(label, { exact: true }).click();
  await page.getByRole("option", { name: option, exact: true }).click();
}

type Ref = { id: number; name: string };
type ContactRow = Ref & { status: string; organization: Ref | null };

export async function orgByName(name: string): Promise<Ref> {
  const orgs = await apiGet<Ref[]>("/organizations");
  const org = orgs.find((o) => o.name === name);
  if (!org) throw new Error(`No organization called ${name}`);
  return org;
}

export async function contactByName(name: string): Promise<ContactRow> {
  const contacts = await apiGet<ContactRow[]>("/contacts");
  const contact = contacts.find((c) => c.name === name);
  if (!contact) throw new Error(`No contact called ${name}`);
  return contact;
}

/** The data rows of the table on the page, without the heading row. */
export function tableRows(page: Page): Locator {
  return page.locator("tbody tr");
}

type ModelReply = { content?: string; uses?: [string, object][] };

/** What the browser sent the model: the conversation so far. */
export type SentMessage = { role: string; content?: string | null };

/**
 * Stands in for the model (3.14): answers the browser's `/api/copilot/chat` with each reply in
 * turn, so the tools, the cards and the API stay real. Returns each conversation sent.
 */
export async function scriptedModel(page: Page, replies: ModelReply[]): Promise<SentMessage[][]> {
  const sent: SentMessage[][] = [];
  await page.route("**/api/copilot", (route) => route.fulfill({ json: { available: true } }));
  await page.route("**/api/copilot/chat", (route) => {
    const { messages } = route.request().postDataJSON() as { messages: SentMessage[] };
    sent.push(messages);
    const reply = replies.shift() ?? { content: "Nothing more." };
    return route.fulfill({
      json: {
        role: "assistant",
        content: reply.content ?? null,
        tool_calls: reply.uses?.map(([name, args], i) => ({
          id: `call-${sent.length}-${i}`,
          type: "function",
          function: { name, arguments: JSON.stringify(args) },
        })),
      },
    });
  });
  return sent;
}

/** Opens the Copilot panel from the top bar, and asks it something if told what. */
export async function askCopilot(page: Page, question?: string): Promise<Locator> {
  const panel = page.getByRole("complementary", { name: "Copilot" });
  if (!(await panel.isVisible())) await page.getByRole("button", { name: "Copilot" }).click();
  if (question) {
    const box = panel.getByRole("textbox", { name: "Message" });
    await box.fill(question);
    await box.press("Enter");
  }
  return panel;
}
