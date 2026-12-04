import { describe, expect, it } from "vitest";
import {
  bestIndex,
  monthName,
  monthShort,
  monthWithYear,
  previousMonth,
  sharesOfPrevious,
  winRate,
  winRateLine,
  wonThisMonthLine,
} from "./dashboard";

describe("months", () => {
  it("names a month without slipping a day west of UTC", () => {
    expect(monthShort("2026-12")).toBe("Dec");
    expect(monthName("2026-01")).toBe("January");
    expect(monthWithYear("2027-01")).toBe("Jan 2027");
  });

  it("knows the month before, across a new year", () => {
    expect(previousMonth("2027-01")).toBe("2026-12");
    expect(previousMonth("2026-12")).toBe("2026-11");
  });
});

describe("bestIndex", () => {
  it("is the highest month, the latest when months tie", () => {
    expect(bestIndex([5, 9, 3, 9, 1])).toBe(3);
    expect(bestIndex([0, 4, 2])).toBe(1);
  });

  it("is null when nothing was won", () => {
    expect(bestIndex([0, 0, 0])).toBeNull();
    expect(bestIndex([])).toBeNull();
  });
});

describe("win rate", () => {
  it("is won over won and lost, rounded", () => {
    expect(winRate(30, 15)).toBe(67);
    expect(winRate(1, 0)).toBe(100);
    expect(winRateLine(30, 15)).toBe("30 won and 15 lost in 12 months");
  });

  it("says so when no deals have closed", () => {
    expect(winRate(0, 0)).toBeNull();
    expect(winRateLine(0, 0)).toBe("No closed deals yet");
  });
});

describe("funnel shares", () => {
  it("gives each stage's share of the stage before", () => {
    expect(sharesOfPrevious([4_000_000, 3_400_000, 1_700_000, 0, 0])).toEqual([
      null,
      85,
      50,
      0,
      null,
    ]);
  });
});

describe("won this month", () => {
  it("counts this month's deals and shows last month's total", () => {
    expect(wonThisMonthLine(1, "2026-11", 185_000)).toBe("1 deal so far. November: $185,000");
    expect(wonThisMonthLine(3, "2026-11", 0)).toBe("3 deals so far. November: $0");
    expect(wonThisMonthLine(0, "2026-12", 74_000)).toBe("No deals yet. December: $74,000");
  });
});
