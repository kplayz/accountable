import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Dashboard } from "@/api/types";
import { WonChart } from "./WonChart";

// jsdom does no layout, so the responsive chart would measure 0 by 0 and draw nothing. Give it
// the size it has on screen.
beforeEach(() => {
  vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(400);
  vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(190);
});
afterEach(() => vi.restoreAllMocks());

/** Deals won in each month from January to December 2026, December being this month. */
function months(deals: number[]): Dashboard["months"] {
  return deals.map((count, i) => ({
    month: `2026-${String(i + 1).padStart(2, "0")}`,
    revenue: count * 10_000,
    deals: count,
  }));
}

// The best month, June, won 7 and December 3 so far. The axis counts 0, 2, 4, 6 and 8.
const year = months([1, 0, 1, 1, 0, 7, 1, 0, 1, 1, 0, 3]);

/** The panel, which holds the tooltip, and the chart drawn in it. */
const panel = () => screen.getByRole("region", { name: "Deals won by month" });
const chart = () => screen.getByRole("application", { name: "Deals won by month" });

describe("WonChart", () => {
  it("says this month's bar is lighter, naming the month", () => {
    render(<WonChart months={year} />);
    expect(within(panel()).getByText("December so far is lighter")).toBeInTheDocument();
  });

  it("numbers only the best month and this month", () => {
    render(<WonChart months={year} />);
    expect(within(chart()).getByText("7")).toBeInTheDocument();
    expect(within(chart()).getByText("3")).toBeInTheDocument();
    expect(within(chart()).queryByText("1")).not.toBeInTheDocument();
  });

  it("doesn't number this month before it has won anything", () => {
    render(<WonChart months={months([1, 0, 1, 1, 0, 7, 1, 0, 1, 1, 0, 0])} />);
    expect(within(chart()).getByText("7")).toBeInTheDocument();
    // The only 0 is the axis's.
    expect(within(chart()).getAllByText("0")).toHaveLength(1);
  });

  it("marks each month by its initial", () => {
    render(<WonChart months={year} />);
    expect(within(chart()).getAllByText("J")).toHaveLength(3);
    expect(within(chart()).getByText("D")).toBeInTheDocument();
  });

  it("shows how many deals each month won as the keyboard moves along the chart", async () => {
    const user = userEvent.setup();
    render(<WonChart months={year} />);
    await user.tab();
    expect(chart()).toHaveFocus();
    expect(within(panel()).getByText("Jan 2026")).toBeInTheDocument();
    expect(within(panel()).getByText("1 deal won")).toBeInTheDocument();
    await user.keyboard("{ArrowRight}");
    expect(within(panel()).getByText("Feb 2026")).toBeInTheDocument();
    expect(within(panel()).getByText("0 deals won")).toBeInTheDocument();
  });

  it("calls it this month when there are no months", () => {
    render(<WonChart months={[]} />);
    expect(within(panel()).getByText("This month so far is lighter")).toBeInTheDocument();
  });
});
