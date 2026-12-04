import { describe, expect, it } from "vitest";
import {
  isOpen,
  OPEN_STAGES,
  STAGES,
  STATUSES,
  stageInfo,
  statusInfo,
  usualProbability,
} from "./stages";

describe("stages (R1, R2)", () => {
  it("are in order, with the first four open", () => {
    expect(STAGES.map((s) => s.name)).toEqual([
      "New",
      "Qualified",
      "Proposal",
      "Negotiation",
      "Won",
      "Lost",
    ]);
    expect(OPEN_STAGES).toEqual(["new", "qualified", "proposal", "negotiation"]);
    expect(isOpen("won")).toBe(false);
    expect(isOpen("lost")).toBe(false);
  });

  it("have the usual probabilities", () => {
    expect(STAGES.map((s) => usualProbability(s.key))).toEqual([10, 25, 50, 75, 100, 0]);
  });

  it("have their colors, with the darker Cerulean behind New's white heading", () => {
    expect(stageInfo("new").color).toBe("#118AB2");
    expect(stageInfo("new").headingFill).toBe("#0B6E8F");
    expect(stageInfo("new").headingText).toBe("#FFFFFF");
    expect(stageInfo("negotiation").headingText).toBe("#FFFFFF");
    expect(stageInfo("qualified").color).toBe("#FFC145");
    expect(stageInfo("proposal").color).toBe("#F78C6B");
    expect(stageInfo("won").color).toBe("#06D6A0");
    expect(stageInfo("lost").color).toBe("#9DB0B6");
    for (const stage of STAGES) expect(stage.pill).toMatch(/^bg-\S+ text-\S+$/);
  });
});

describe("statuses", () => {
  it("are lead, qualified and customer, each with its color", () => {
    expect(STATUSES.map((s) => s.key)).toEqual(["lead", "qualified", "customer"]);
    expect(statusInfo("lead").pill).toContain("ceru");
    expect(statusInfo("qualified").pill).toContain("mari");
    expect(statusInfo("customer").pill).toContain("sea");
  });
});
