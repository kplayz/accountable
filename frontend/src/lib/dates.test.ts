import { afterEach, describe, expect, it, vi } from "vitest";
import {
  dueLabel,
  followUpState,
  formatDay,
  formatDayOf,
  formatLongDay,
  formatTime,
  formatWhen,
  inBoardWindow,
  isLate,
  overdueLabel,
  parseDay,
} from "./dates";

const TODAY = "2026-12-03";

describe("the test time zone", () => {
  it("is west of UTC, so a date that slips by a day shows up", () => {
    expect(new Date(2026, 11, 3).getTimezoneOffset()).toBeGreaterThan(0);
  });
});

describe("formats", () => {
  it("shows dates as Dec 3, 2026 and times as 2:15 PM", () => {
    expect(formatDay("2026-12-03")).toBe("Dec 3, 2026");
    expect(formatTime("2026-12-03T22:15:00Z")).toBe("2:15 PM"); // Los Angeles is UTC-8 in December
    expect(formatLongDay("2026-12-03")).toBe("Thursday, December 3");
  });

  it("shows the local date of a timestamp", () => {
    expect(formatDayOf("2026-12-03T17:00:00Z")).toBe("Dec 3, 2026");
    expect(formatDayOf("2026-12-04T06:30:00Z")).toBe("Dec 3, 2026"); // 10:30 PM in Los Angeles
  });

  it("says Today, Yesterday or the date for timeline entries", () => {
    expect(formatWhen("2026-12-03T19:40:00Z", TODAY)).toBe("Today, 11:40 AM");
    expect(formatWhen("2026-12-03T00:05:00Z", TODAY)).toBe("Yesterday, 4:05 PM");
    expect(formatWhen("2026-12-01T23:10:00Z", TODAY)).toBe("Dec 1, 3:10 PM");
    expect(formatWhen("2025-11-30T23:10:00Z", TODAY)).toBe("Nov 30, 2025, 3:10 PM");
  });

  it("labels follow-up dates", () => {
    expect(dueLabel("2026-12-03", TODAY)).toBe("Today");
    expect(dueLabel("2026-12-04", TODAY)).toBe("Tomorrow");
    expect(dueLabel("2026-12-07", TODAY)).toBe("Dec 7");
    expect(overdueLabel("2026-12-02", TODAY)).toBe("1 day overdue");
    expect(overdueLabel("2026-11-26", TODAY)).toBe("7 days overdue");
  });
});

describe("parseDay", () => {
  it("doesn't slip a day west of UTC", () => {
    const day = parseDay("2026-12-03");
    expect(day.getFullYear()).toBe(2026);
    expect(day.getMonth()).toBe(11);
    expect(day.getDate()).toBe(3);
    expect(new Date("2026-12-03").getDate()).toBe(2); // the trap parseDay avoids
  });
});

describe("isLate (R7)", () => {
  it("is late when open and the close date was yesterday", () => {
    expect(isLate({ stage: "proposal", close_date: "2026-12-02" }, TODAY)).toBe(true);
  });
  it("isn't late on the close date itself", () => {
    expect(isLate({ stage: "proposal", close_date: "2026-12-03" }, TODAY)).toBe(false);
  });
  it("is never late once won or lost", () => {
    expect(isLate({ stage: "won", close_date: "2026-01-01" }, TODAY)).toBe(false);
    expect(isLate({ stage: "lost", close_date: "2026-01-01" }, TODAY)).toBe(false);
  });
});

describe("inBoardWindow (R8)", () => {
  it("shows 30 days ago but not 31", () => {
    expect(inBoardWindow("2026-11-03", TODAY)).toBe(true);
    expect(inBoardWindow("2026-11-02", TODAY)).toBe(false);
  });
  it("shows future dates", () => {
    expect(inBoardWindow("2027-03-01", TODAY)).toBe(true);
  });
});

describe("followUpState (R22)", () => {
  const due = (follow_up_date: string, follow_up_done = false) =>
    followUpState({ follow_up_date, follow_up_done }, TODAY);
  it("is overdue from yesterday back", () => {
    expect(due("2026-12-02")).toBe("overdue");
  });
  it("is coming up from today to 7 days after", () => {
    expect(due("2026-12-03")).toBe("coming_up");
    expect(due("2026-12-10")).toBe("coming_up");
  });
  it("is neither at 8 days, when done, or without a date", () => {
    expect(due("2026-12-11")).toBe(null);
    expect(due("2026-12-01", true)).toBe(null);
    expect(followUpState({ follow_up_date: null, follow_up_done: false }, TODAY)).toBe(null);
  });
});

describe("today (R24)", () => {
  afterEach(() => vi.useRealTimers());

  it("is the day it's given, even when the browser's date is a day later", () => {
    vi.setSystemTime(new Date(2026, 11, 4, 10, 0));
    expect(isLate({ stage: "proposal", close_date: "2026-12-03" }, TODAY)).toBe(false);
    expect(inBoardWindow("2026-11-03", TODAY)).toBe(true);
    expect(followUpState({ follow_up_date: "2026-12-03", follow_up_done: false }, TODAY)).toBe(
      "coming_up",
    );
    expect(dueLabel("2026-12-03", TODAY)).toBe("Today");
    expect(overdueLabel("2026-12-02", TODAY)).toBe("1 day overdue");
    expect(formatWhen("2026-12-03T19:40:00Z", TODAY)).toBe("Today, 11:40 AM");
  });
});
