import { describe, expect, it } from "vitest";
import { searchRows } from "./search";

const rows = [
  { name: "Website rebuild", org: "Harbor Health", stage: "Proposal" },
  { name: "ERP upgrade", org: "Tallis Manufacturing", stage: "Negotiation" },
  { name: "Volunteer app", org: null, stage: "Won" },
];
const texts = (r: (typeof rows)[number]) => [r.name, r.org, r.stage];

describe("searchRows", () => {
  it("matches any shown column, ignoring case", () => {
    expect(searchRows(rows, "harbor", texts).map((r) => r.name)).toEqual(["Website rebuild"]);
    expect(searchRows(rows, "NEGOT", texts).map((r) => r.name)).toEqual(["ERP upgrade"]);
    expect(searchRows(rows, "  app ", texts).map((r) => r.name)).toEqual(["Volunteer app"]);
  });

  it("keeps every row for an empty search", () => {
    expect(searchRows(rows, "", texts)).toHaveLength(3);
  });

  it("gives no rows when nothing matches", () => {
    expect(searchRows(rows, "acme", texts)).toEqual([]);
  });
});
