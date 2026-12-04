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

  it("have their colors as tokens, so they follow dark mode", () => {
    expect(STAGES.map((s) => s.color)).toEqual([
      "var(--color-ceru)",
      "var(--color-mari)",
      "var(--color-coral)",
      "var(--color-negotiation)",
      "var(--color-sea)",
      "var(--color-lost)",
    ]);
    for (const stage of STAGES) {
      expect(stage.headingFill).toMatch(/^var\(--color-[\w-]+\)$/);
      expect(stage.headingText).toMatch(/^var\(--color-[\w-]+\)$/);
      expect(stage.pill).toMatch(/^bg-\S+ text-\S+$/);
    }
  });

  it("put white text on the darker Cerulean behind New's heading", () => {
    expect(stageInfo("new").headingFill).toBe("var(--color-new-heading)");
    expect(stageInfo("new").headingText).toBe("var(--color-white)");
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
