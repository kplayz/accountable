import { describe, expect, it } from "vitest";
import type { Deal } from "@/api/types";
import type { Stage } from "@/lib/stages";
import { deal as sampleDeal } from "@/test/records";
import {
  applyMove,
  beforeIdAfterDrop,
  boardColumns,
  boardTotals,
  columnDeals,
  columnTotals,
  expectedRevenue,
  placeCard,
  sameOrder,
  stageOf,
} from "./board";

const TODAY = "2026-12-03";
let nextId = 1;

function deal(stage: Stage, position: number, fields: Partial<Deal> = {}): Deal {
  const id = nextId++;
  return sampleDeal({
    id,
    name: `Deal ${id}`,
    organization: { id: 1, name: "Harbor Health" },
    main_contact: null,
    stage,
    value: 10_000,
    probability: { new: 10, qualified: 25, proposal: 50, negotiation: 75, won: 100, lost: 0 }[
      stage
    ],
    close_date: "2027-01-15",
    position,
    furthest_stage: stage,
    ...fields,
  });
}

const names = (deals: Deal[]) => deals.map((d) => d.name);

describe("columnDeals", () => {
  it("filters by stage and sorts by position", () => {
    const a = deal("proposal", 2, { name: "A" });
    const b = deal("proposal", 0, { name: "B" });
    const c = deal("negotiation", 1, { name: "C" });
    expect(names(columnDeals([a, b, c], "proposal", TODAY))).toEqual(["B", "A"]);
  });

  it("shows Won and Lost for the last 30 days only (R8)", () => {
    const recent = deal("won", 0, { name: "Recent", close_date: "2026-11-03" });
    const old = deal("won", 1, { name: "Old", close_date: "2026-11-02" });
    const future = deal("lost", 0, { name: "Future", close_date: "2027-01-01" });
    expect(names(columnDeals([recent, old], "won", TODAY))).toEqual(["Recent"]);
    expect(names(columnDeals([future], "lost", TODAY))).toEqual(["Future"]);
  });
});

describe("figures", () => {
  it("rounds expected revenue once, on the total", () => {
    const one = deal("qualified", 0, { value: 1_001 });
    const two = deal("qualified", 1, { value: 1_001 });
    expect(expectedRevenue([one, two])).toBe(501); // 250.25 + 250.25, not 250 + 250
  });

  it("totals every open deal above the board", () => {
    const deals = [
      deal("new", 0, { value: 20_000 }),
      deal("negotiation", 0, { value: 40_000 }),
      deal("won", 0, { value: 99_000, close_date: TODAY }),
    ];
    expect(boardTotals(deals)).toEqual({ count: 2, value: 60_000, expected: 2_000 + 30_000 });
  });

  it("counts only the cards Won and Lost show", () => {
    const deals = [
      deal("won", 0, { value: 74_000, close_date: "2026-12-02" }),
      deal("won", 1, { value: 50_000, close_date: "2026-06-01" }),
    ];
    expect(columnTotals(deals, "won", TODAY)).toEqual({
      count: 1,
      value: 74_000,
      expected: 74_000,
    });
  });
});

describe("applyMove", () => {
  function board() {
    return [
      deal("proposal", 0, { name: "P1", probability: 60 }),
      deal("proposal", 1, { name: "P2" }),
      deal("negotiation", 0, { name: "N1" }),
      deal("negotiation", 1, { name: "N2" }),
    ];
  }
  const byName = (deals: Deal[], name: string) => deals.find((d) => d.name === name)!;

  it("moves across columns, changing the stage and probability", () => {
    const deals = board();
    const moved = applyMove(deals, byName(deals, "P1").id, "negotiation", byName(deals, "N2").id);
    expect(names(columnDeals(moved, "negotiation", TODAY))).toEqual(["N1", "P1", "N2"]);
    expect(byName(moved, "P1").probability).toBe(75);
    expect(names(columnDeals(moved, "proposal", TODAY))).toEqual(["P2"]);
  });

  it("moves within a column, changing only the place", () => {
    const deals = board();
    const moved = applyMove(deals, byName(deals, "P2").id, "proposal", byName(deals, "P1").id);
    expect(names(columnDeals(moved, "proposal", TODAY))).toEqual(["P2", "P1"]);
    expect(byName(moved, "P1").probability).toBe(60);
  });

  it("moves to the bottom when there's no card after it", () => {
    const deals = board();
    const moved = applyMove(deals, byName(deals, "P1").id, "negotiation", null);
    expect(names(columnDeals(moved, "negotiation", TODAY))).toEqual(["N1", "N2", "P1"]);
  });

  it("goes below hidden old cards at the bottom, and above them before a shown card", () => {
    const recent = deal("won", 0, { name: "Recent", close_date: "2026-12-01" });
    const hidden = deal("won", 1, { name: "Hidden", close_date: "2026-05-01" });
    const moving = deal("negotiation", 0, { name: "Moving" });
    const all = [recent, hidden, moving];

    const atBottom = applyMove(all, moving.id, "won", null);
    const wonOrder = (deals: Deal[]) =>
      deals
        .filter((d) => d.stage === "won")
        .sort((a, b) => a.position - b.position)
        .map((d) => d.name);
    expect(wonOrder(atBottom)).toEqual(["Recent", "Hidden", "Moving"]);

    const atTop = applyMove(all, moving.id, "won", recent.id);
    expect(wonOrder(atTop)).toEqual(["Moving", "Recent", "Hidden"]);
    expect(atTop.find((d) => d.name === "Moving")!.probability).toBe(100);
  });
});

describe("beforeIdAfterDrop", () => {
  it("is the next card, or null at the bottom", () => {
    expect(beforeIdAfterDrop([7, 3, 9], 7)).toBe(3);
    expect(beforeIdAfterDrop([7, 3, 9], 3)).toBe(9);
    expect(beforeIdAfterDrop([7, 3, 9], 9)).toBe(null);
    expect(beforeIdAfterDrop([9], 9)).toBe(null);
  });
});

describe("board columns while dragging", () => {
  const empty = { new: [], qualified: [], proposal: [], negotiation: [], won: [], lost: [] };

  it("lists the ids each column shows, in order, leaving out hidden Won cards", () => {
    const a = deal("new", 1);
    const b = deal("new", 0);
    const recent = deal("won", 0, { close_date: "2026-11-20" });
    const old = deal("won", 1, { close_date: "2026-01-20" });
    const columns = boardColumns([a, b, recent, old], TODAY);
    expect(columns.new).toEqual([b.id, a.id]);
    expect(columns.won).toEqual([recent.id]);
    expect(columns.lost).toEqual([]);
    expect(stageOf(columns, a.id)).toBe("new");
    expect(stageOf(columns, old.id)).toBeUndefined();
  });

  it("places a card in another column, or at a new place in its own", () => {
    const columns = { ...empty, new: [1, 2, 3], qualified: [4, 5] };
    expect(placeCard(columns, 2, "qualified", 1)).toMatchObject({
      new: [1, 3],
      qualified: [4, 2, 5],
    });
    expect(placeCard(columns, 1, "new", 2)).toMatchObject({ new: [2, 3, 1] });
    expect(placeCard(columns, 3, "lost", 9)).toMatchObject({ new: [1, 2], lost: [3] });
    expect(columns.new).toEqual([1, 2, 3]);
  });

  it("knows when the order hasn't changed", () => {
    expect(sameOrder([1, 2], [1, 2])).toBe(true);
    expect(sameOrder([1, 2], [2, 1])).toBe(false);
    expect(sameOrder([1], [1, 2])).toBe(false);
  });
});
