import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Dashboard } from "@/api/types";
import { RevenueChart } from "./RevenueChart";

// jsdom does no layout, so the responsive chart would measure 0 by 0 and draw nothing. Give it
// the size it has on screen.
beforeEach(() => {
  vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(800);
  vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(260);
});
afterEach(() => vi.restoreAllMocks());

/** Revenue won in each month from January to December 2026, December being this month. */
function months(revenue: number[]): Dashboard["months"] {
  return revenue.map((value, i) => ({
    month: `2026-${String(i + 1).padStart(2, "0")}`,
    revenue: value,
    deals: value > 0 ? 1 : 0,
  }));
}

const year = months([
  0, 1_000, 2_000, 3_000, 4_000, 90_000, 6_000, 7_000, 8_000, 9_000, 10_000, 11_000,
]);

/** The panel, which holds the tooltip, and the chart drawn in it. */
const panel = () => screen.getByRole("region", { name: "Revenue won by month" });
const chart = () => screen.getByRole("application", { name: "Revenue won by month" });

describe("RevenueChart", () => {
  it("shows the total won over the 12 months", () => {
    render(<RevenueChart months={year} />);
    expect(within(panel()).getByText("$151,000")).toBeInTheDocument();
    expect(within(panel()).getByText("won in 12 months")).toBeInTheDocument();
  });

  it("labels only the best month and this month, in short amounts", () => {
    render(<RevenueChart months={year} />);
    expect(within(chart()).getByText("Best month")).toBeInTheDocument();
    expect(within(chart()).getByText("$90k")).toBeInTheDocument();
    expect(within(chart()).getByText("So far")).toBeInTheDocument();
    expect(within(chart()).getByText("$11k")).toBeInTheDocument();
    expect(within(chart()).queryByText("$10k")).not.toBeInTheDocument();
  });

  it("marks the months and the money axis in short amounts", () => {
    render(<RevenueChart months={year} />);
    expect(within(chart()).getByText("Jan")).toBeInTheDocument();
    expect(within(chart()).getByText("Dec")).toBeInTheDocument();
    expect(within(chart()).getByText("$50k")).toBeInTheDocument();
    expect(within(chart()).getByText("$100k")).toBeInTheDocument();
  });

  it("has no best month when nothing was won", () => {
    render(<RevenueChart months={months(Array(12).fill(0))} />);
    expect(within(chart()).queryByText("Best month")).not.toBeInTheDocument();
    expect(within(chart()).getByText("So far")).toBeInTheDocument();
  });

  it("calls this month 'So far' even when it's the best month", () => {
    render(<RevenueChart months={months([...Array(11).fill(1_000), 37_000])} />);
    expect(within(chart()).queryByText("Best month")).not.toBeInTheDocument();
    expect(within(chart()).getByText("So far")).toBeInTheDocument();
    expect(within(chart()).getByText("$37k")).toBeInTheDocument();
  });

  it("shows each month's full amount as the keyboard moves along the chart", async () => {
    const user = userEvent.setup();
    render(<RevenueChart months={year} />);
    await user.tab();
    expect(chart()).toHaveFocus();
    expect(within(panel()).getByText("Jan 2026")).toBeInTheDocument();
    expect(within(panel()).getByText("$0 won")).toBeInTheDocument();
    await user.keyboard("{ArrowRight}");
    expect(within(panel()).getByText("Feb 2026")).toBeInTheDocument();
    expect(within(panel()).getByText("$1,000 won")).toBeInTheDocument();
  });
});
