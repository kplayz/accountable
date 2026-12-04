import { cleanup, fireEvent, screen, waitFor, within } from "@testing-library/react";
import userEvent, { type UserEvent } from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Deal } from "@/api/types";
import { Toaster } from "@/components/ui/sonner";
import { PipelinePage } from "@/pages/PipelinePage";
import { mockApi, writes } from "@/test/api";
import { deal } from "@/test/records";
import { currentLocation, renderApp } from "@/test/render";

// Today is Dec 3, 2026 in these tests.
const deals = [
  deal({
    id: 1,
    name: "Fleet tracking",
    stage: "new",
    probability: 10,
    value: 20_000,
    close_date: "2026-12-20",
    position: 0,
  }),
  deal({
    id: 2,
    name: "Payroll audit",
    stage: "new",
    probability: 10,
    value: 10_000,
    close_date: "2026-12-28",
    position: 1,
  }),
  deal({
    id: 3,
    name: "Data migration",
    stage: "qualified",
    probability: 25,
    value: 30_000,
    close_date: "2027-01-15",
    position: 0,
  }),
  deal({
    id: 5,
    name: "ERP upgrade",
    stage: "negotiation",
    probability: 75,
    value: 90_000,
    close_date: "2026-10-02",
    position: 0,
  }),
  deal({
    id: 6,
    name: "Brand refresh",
    stage: "won",
    probability: 100,
    value: 25_000,
    close_date: "2026-11-20",
    position: 0,
  }),
  // Closed more than 30 days ago, so they're off the board.
  deal({
    id: 7,
    name: "Office move",
    stage: "won",
    probability: 100,
    value: 60_000,
    close_date: "2026-09-01",
    position: 1,
  }),
  deal({
    id: 8,
    name: "Kiosk pilot",
    stage: "lost",
    probability: 0,
    value: 15_000,
    close_date: "2026-08-01",
    position: 0,
  }),
];

/** The deals with some of them changed, as the API has them after a move. */
function dealsWith(changes: Record<number, Partial<Deal>>): Deal[] {
  return deals.map((d) => ({ ...d, ...changes[d.id] }));
}

const fleetToQualified = dealsWith({
  1: { stage: "qualified", probability: 25, position: 0 },
  3: { position: 1 },
});

/**
 * jsdom lays nothing out, and dnd-kit works out where a card can go from where the columns and
 * cards are. This lays out a simple board: columns 200px apart, cards 80px apart, and the lifted
 * card wherever dnd-kit put it.
 */
function boardLayout(this: Element): DOMRect {
  const parent = this.parentElement;
  if (parent?.style.position === "fixed" && parent.style.top) {
    const { left, top, width, height } = parent.style;
    return box(parseFloat(left), parseFloat(top), parseFloat(width), parseFloat(height));
  }
  const column = this.closest("section[aria-label$=' column']");
  if (!column?.parentElement) return box(0, 0, 0, 0);
  const left = [...column.parentElement.children].indexOf(column) * 200;
  if (this === column) return box(left, 0, 180, 1000);
  if (this.matches("a[href^='/deals/']") && parent) {
    return box(left + 5, 120 + [...parent.children].indexOf(this) * 80, 170, 70);
  }
  return box(0, 0, 0, 0);
}

function box(left: number, top: number, width: number, height: number): DOMRect {
  const [right, bottom] = [left + width, top + height];
  return { left, top, width, height, right, bottom, x: left, y: top, toJSON: () => ({}) };
}

beforeEach(() => {
  vi.setSystemTime(new Date(2026, 11, 3, 10, 0));
  vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(boardLayout);
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
});

/**
 * The board ignores clicks for a moment after a drop, because a mouse drag ends with one. A person
 * takes longer than that to click in the dialog that follows, but a test has to wait for it.
 */
function momentAfterDrop() {
  return new Promise((resolve) => setTimeout(resolve, 100));
}

/**
 * Opens the board on `deals`. Once anything is saved, the API sends `saved` instead, as the
 * backend would after the move.
 */
async function openBoard({
  routes = {},
  saved = deals,
}: { routes?: Record<string, unknown>; saved?: Deal[] } = {}) {
  const calls = mockApi({
    "GET /deals": () => (writes(calls).length > 0 ? saved : deals),
    ...routes,
  });
  const user = userEvent.setup();
  renderApp(
    <>
      <PipelinePage />
      <Toaster />
    </>,
    { route: "/pipeline" },
  );
  await screen.findByRole("region", { name: "New column" });
  return { calls, user };
}

const card = (name: string) => screen.getByRole("link", { name: new RegExp(`^${name}`) });
const column = (stage: string) => screen.getByRole("region", { name: `${stage} column` });

/** The names on a column's cards, top to bottom. */
function namesIn(stage: string) {
  return within(column(stage))
    .queryAllByRole("heading", { level: 3 })
    .map((h) => h.textContent);
}

/** A figure above the board, such as "Expected revenue". */
function figure(label: string) {
  return screen.getByText(label, { selector: "dt" }).nextElementSibling?.textContent;
}

/** Everything the board says to a screen reader from now on, oldest first. */
function listenToAnnouncements(): () => string[] {
  const region = document.querySelector("[aria-live='assertive']")!;
  const said: string[] = [];
  new MutationObserver((records) => {
    for (const r of records) if (r.oldValue) said.push(r.oldValue);
  }).observe(region, { subtree: true, characterData: true, characterDataOldValue: true });
  return () => [...said, region.textContent ?? ""];
}

/** Space picks the card up. dnd-kit starts listening for the next keys after a zero timeout. */
async function pickUp(user: UserEvent, name: string) {
  card(name).focus();
  await user.keyboard(" ");
  await new Promise((resolve) => setTimeout(resolve));
}

/** Holds back the reply to a move until it's released, to see the board before the save is done. */
function holdMoves() {
  const reply = globalThis.fetch;
  let release = () => {};
  const held = new Promise<void>((resolve) => (release = resolve));
  vi.stubGlobal("fetch", async (input: RequestInfo | URL, init?: RequestInit) => {
    if (String(input).endsWith("/move")) await held;
    return reply(input, init);
  });
  return release;
}

describe("Board", () => {
  it("shows a column for each stage, with the number of deals and their total value", async () => {
    await openBoard();
    const headings = screen.getAllByRole("heading", { level: 2 }).map((h) => h.textContent);
    expect(headings).toEqual([
      "New2 deals",
      "Qualified1 deal",
      "Proposal0 deals",
      "Negotiation1 deal",
      "Won1 deal",
      "Lost0 deals",
    ]);
    expect(namesIn("New")).toEqual(["Fleet tracking", "Payroll audit"]);
    expect(column("New")).toHaveTextContent("$30,000Expected $3,000");
    expect(column("Negotiation")).toHaveTextContent("$90,000Expected $67,500");
  });

  it("shows in Won and Lost only the deals closed in the last 30 days, with figures for those", async () => {
    await openBoard();
    expect(namesIn("Won")).toEqual(["Brand refresh"]);
    expect(column("Won")).toHaveTextContent("$25,000Last 30 days");
    expect(namesIn("Lost")).toEqual([]);
    expect(column("Lost")).toHaveTextContent("$0Last 30 days");
  });

  it("opens a deal's page when its card is clicked", async () => {
    const { user } = await openBoard();
    await user.click(card("Fleet tracking"));
    expect(currentLocation()).toBe("/deals/1");
  });

  it("opens a deal's page on Enter, which doesn't pick the card up", async () => {
    const { user } = await openBoard();
    card("Payroll audit").focus();
    await user.keyboard("{Enter}");
    expect(currentLocation()).toBe("/deals/2");
  });

  describe("by keyboard", () => {
    it("moves a card to another column with Space, an arrow key and Space, and saves where it went", async () => {
      const { calls, user } = await openBoard({
        routes: { "POST /deals/1/move": fleetToQualified[0] },
        saved: fleetToQualified,
      });
      await pickUp(user, "Fleet tracking");
      await user.keyboard("{ArrowRight}");
      expect(namesIn("Qualified")).toEqual(["Fleet tracking", "Data migration"]);
      await user.keyboard(" ");

      expect(writes(calls)).toEqual([
        { method: "POST", path: "/deals/1/move", body: { stage: "qualified", before_id: 3 } },
      ]);
      expect(namesIn("New")).toEqual(["Payroll audit"]);
      expect(namesIn("Qualified")).toEqual(["Fleet tracking", "Data migration"]);
      expect(currentLocation()).toBe("/pipeline");
    });

    it("tells a screen reader which card was picked up, where it is as it moves and where it lands", async () => {
      const { user } = await openBoard({
        routes: { "POST /deals/1/move": fleetToQualified[0] },
        saved: fleetToQualified,
      });
      const heard = listenToAnnouncements();
      await pickUp(user, "Fleet tracking");
      await user.keyboard("{ArrowRight}");
      await user.keyboard(" ");
      expect(heard()[0]).toBe("Picked up Fleet tracking, New, place 1 of 2.");
      expect(heard()).toContain("Fleet tracking is over Qualified, place 1 of 2.");
      expect(heard().at(-1)).toBe("Fleet tracking was dropped in Qualified, place 1 of 2.");
    });

    it("updates every figure as soon as the card is dropped, before the save comes back", async () => {
      const { calls, user } = await openBoard({
        routes: { "POST /deals/1/move": fleetToQualified[0] },
        saved: fleetToQualified,
      });
      const release = holdMoves();
      expect(figure("Expected revenue")).toBe("$78,000");

      await pickUp(user, "Fleet tracking");
      await user.keyboard("{ArrowRight}");
      await user.keyboard(" ");

      // Fleet tracking now counts at Qualified's 25% instead of New's 10%.
      await waitFor(() => expect(figure("Expected revenue")).toBe("$81,000"));
      expect(figure("Open pipeline")).toBe("$150,000");
      expect(figure("Open deals")).toBe("4");
      expect(within(column("Qualified")).getByRole("heading", { level: 2 })).toHaveTextContent(
        "Qualified2 deals",
      );
      expect(column("Qualified")).toHaveTextContent("$50,000Expected $12,500");
      expect(column("New")).toHaveTextContent("$10,000Expected $1,000");
      expect(writes(calls)).toEqual([]);

      release();
      await waitFor(() => expect(writes(calls)).toHaveLength(1));
    });

    it("moves a card down its own column, and saves it below the card it passed", async () => {
      const { calls, user } = await openBoard({
        routes: { "POST /deals/1/move": deals[0] },
        saved: dealsWith({ 1: { position: 1 }, 2: { position: 0 } }),
      });
      await pickUp(user, "Fleet tracking");
      await user.keyboard("{ArrowDown}");
      await user.keyboard(" ");
      expect(writes(calls)).toEqual([
        { method: "POST", path: "/deals/1/move", body: { stage: "new", before_id: null } },
      ]);
      expect(namesIn("New")).toEqual(["Payroll audit", "Fleet tracking"]);
    });

    it("saves nothing when a card is dropped where it was picked up", async () => {
      const { calls, user } = await openBoard();
      const heard = listenToAnnouncements();
      await pickUp(user, "Fleet tracking");
      await user.keyboard(" ");
      expect(heard().at(-1)).toBe("Fleet tracking was dropped in New, place 1 of 2.");
      expect(namesIn("New")).toEqual(["Fleet tracking", "Payroll audit"]);
      expect(writes(calls)).toEqual([]);
    });

    it("puts a held card back on Escape", async () => {
      const { calls, user } = await openBoard();
      const heard = listenToAnnouncements();
      await pickUp(user, "Fleet tracking");
      await user.keyboard("{ArrowRight}");
      expect(namesIn("Qualified")).toEqual(["Fleet tracking", "Data migration"]);
      await user.keyboard("{Escape}");
      expect(heard().at(-1)).toBe("Moving Fleet tracking was cancelled. It's back where it was.");
      expect(namesIn("New")).toEqual(["Fleet tracking", "Payroll audit"]);
      expect(namesIn("Qualified")).toEqual(["Data migration"]);
      expect(writes(calls)).toEqual([]);
    });

    it("puts the card back and says so when the move can't be saved", async () => {
      const { calls, user } = await openBoard({
        routes: {
          "POST /deals/1/move": Response.json({ detail: "Database is locked" }, { status: 500 }),
        },
      });
      await pickUp(user, "Fleet tracking");
      await user.keyboard("{ArrowRight}");
      await user.keyboard(" ");
      expect(await screen.findByText("Couldn't move the deal. Try again.")).toBeInTheDocument();
      expect(namesIn("New")).toEqual(["Fleet tracking", "Payroll audit"]);
      expect(namesIn("Qualified")).toEqual(["Data migration"]);
      expect(writes(calls)).toHaveLength(1);
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    });

    it("asks about the close date after a drop in Won, and Set to saves today's date", async () => {
      const erpWon = dealsWith({ 5: { stage: "won", probability: 100 }, 6: { position: 1 } });
      const { calls, user } = await openBoard({
        routes: {
          "POST /deals/5/move": erpWon[3],
          "PATCH /deals/5": { ...erpWon[3], close_date: "2026-12-03" },
        },
        saved: erpWon,
      });
      await pickUp(user, "ERP upgrade");
      await user.keyboard("{ArrowRight}");
      await user.keyboard(" ");

      const dialog = await screen.findByRole("dialog", { name: "Set the close date to today?" });
      expect(dialog).toHaveTextContent("This deal is now Won. Its close date is Oct 2, 2026.");
      expect(dialog).toHaveTextContent("Keeping Oct 2, 2026 takes the deal off the board");
      expect(within(dialog).getByRole("button", { name: "Keep Oct 2, 2026" })).toBeInTheDocument();
      await momentAfterDrop();
      await user.click(within(dialog).getByRole("button", { name: "Set to Dec 3, 2026" }));

      expect(writes(calls)).toEqual([
        { method: "POST", path: "/deals/5/move", body: { stage: "won", before_id: 6 } },
        { method: "PATCH", path: "/deals/5", body: { close_date: "2026-12-03" } },
      ]);
      await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    });

    it("drops a card in an empty column, and asks about the close date when it goes from Won to Lost", async () => {
      const brandLost = dealsWith({ 6: { stage: "lost", probability: 0, position: 1 } });
      const { calls, user } = await openBoard({
        routes: { "POST /deals/6/move": brandLost[4] },
        saved: brandLost,
      });
      const heard = listenToAnnouncements();
      await pickUp(user, "Brand refresh");
      await user.keyboard("{ArrowRight}");
      expect(heard()).toContain("Brand refresh is over the bottom of Lost.");
      await user.keyboard(" ");

      const dialog = await screen.findByRole("dialog", { name: "Set the close date to today?" });
      await momentAfterDrop();
      await user.click(within(dialog).getByRole("button", { name: "Keep Nov 20, 2026" }));
      await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
      expect(namesIn("Lost")).toEqual(["Brand refresh"]);
      expect(namesIn("Won")).toEqual([]);
      expect(writes(calls)).toEqual([
        { method: "POST", path: "/deals/6/move", body: { stage: "lost", before_id: null } },
      ]);
    });
  });

  describe("by mouse", () => {
    // user-event can't drag a card to another column in jsdom: the card moves into the other
    // column's list during the drag, and user-event's text selection loses track of it.
    const press = (name: string) =>
      fireEvent.pointerDown(card(name), { isPrimary: true, button: 0, clientX: 90, clientY: 155 });
    const moveTo = (clientX: number, clientY: number) =>
      fireEvent.pointerMove(document, { isPrimary: true, clientX, clientY });
    const release = (clientX: number, clientY: number) =>
      fireEvent.pointerUp(document, { isPrimary: true, clientX, clientY });

    it("treats a press that moves less than 5px as a click that opens the deal", async () => {
      const { calls } = await openBoard();
      press("Fleet tracking");
      moveTo(93, 155);
      release(93, 155);
      fireEvent.click(card("Fleet tracking"));
      expect(currentLocation()).toBe("/deals/1");
      expect(writes(calls)).toEqual([]);
    });

    it("drags a card below the last one in another column, and the release doesn't open it", async () => {
      const fleetLastInQualified = dealsWith({
        1: { stage: "qualified", probability: 25, position: 1 },
      });
      const { calls } = await openBoard({
        routes: { "POST /deals/1/move": fleetLastInQualified[0] },
        saved: fleetLastInQualified,
      });
      press("Fleet tracking");
      moveTo(90, 165);
      moveTo(290, 300);
      expect(namesIn("Qualified")).toEqual(["Data migration", "Fleet tracking"]);
      release(290, 300);
      // A browser ends a drag with a click on whatever is under the pointer.
      fireEvent.click(card("Fleet tracking"));

      expect(currentLocation()).toBe("/pipeline");
      await waitFor(() =>
        expect(writes(calls)).toEqual([
          { method: "POST", path: "/deals/1/move", body: { stage: "qualified", before_id: null } },
        ]),
      );
    });

    it("keeps a dragged card where it is while the pointer is over the gap between two columns", async () => {
      const { calls } = await openBoard({
        routes: { "POST /deals/1/move": fleetToQualified[0] },
        saved: fleetToQualified,
      });
      press("Fleet tracking");
      moveTo(90, 165);
      moveTo(190, 140);
      expect(namesIn("New")).toEqual(["Fleet tracking", "Payroll audit"]);
      // Into Qualified, and straight back over the gap before the next frame is drawn.
      moveTo(290, 140);
      moveTo(190, 140);
      expect(namesIn("Qualified")).toEqual(["Fleet tracking", "Data migration"]);
      release(190, 140);
      await waitFor(() =>
        expect(writes(calls)).toEqual([
          { method: "POST", path: "/deals/1/move", body: { stage: "qualified", before_id: 3 } },
        ]),
      );
    });

    it("still swallows the release's click when a second drag starts straight after the first", async () => {
      await openBoard({ routes: { "POST /deals/1/move": deals[0] } });
      press("Fleet tracking");
      moveTo(90, 165);
      moveTo(90, 240);
      release(90, 240);
      press("Fleet tracking");
      moveTo(90, 165);
      // Longer than the first drop holds clicks back for.
      await momentAfterDrop();
      release(90, 165);
      fireEvent.click(card("Fleet tracking"));
      expect(currentLocation()).toBe("/pipeline");
    });

    it("still swallows the release's click on a board opened again straight after a drop", async () => {
      await openBoard({ routes: { "POST /deals/1/move": deals[0] } });
      press("Fleet tracking");
      moveTo(90, 165);
      moveTo(90, 240);
      release(90, 240);
      cleanup();
      await openBoard({ routes: { "POST /deals/1/move": deals[0] } });
      press("Fleet tracking");
      moveTo(90, 165);
      // Longer than the first board's drop held clicks back for.
      await momentAfterDrop();
      release(90, 165);
      fireEvent.click(card("Fleet tracking"));
      expect(currentLocation()).toBe("/pipeline");
    });
  });
});
