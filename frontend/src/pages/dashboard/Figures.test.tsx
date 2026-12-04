import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import type { Dashboard } from "@/api/types";
import { Figures } from "./Figures";

/** The parts of the dashboard the figures read, for a December with a few deals won. */
function dashboard(fields: Partial<Dashboard> = {}): Dashboard {
  return {
    today: "2026-12-03",
    open: { value: 1_250_000, count: 12 },
    expected: 431_250,
    won_this_month: { value: 185_000, count: 1 },
    won_last_month: { value: 310_000, count: 3 },
    win_rate: { won: 30, lost: 15 },
    months: [
      { month: "2026-11", revenue: 310_000, deals: 3 },
      { month: "2026-12", revenue: 185_000, deals: 1 },
    ],
    funnel: [],
    follow_ups: { overdue: [], coming_up: [] },
    recent: [],
    ...fields,
  };
}

const figure = (name: string) => screen.getByRole("region", { name });

describe("Figures", () => {
  it("shows the open pipeline as a short amount, the full amount for screen readers, and its deals", () => {
    render(<Figures data={dashboard()} />);
    const open = figure("Open pipeline");
    expect(within(open).getByText("$1.25M")).toBeInTheDocument();
    expect(within(open).getByText("$1,250,000")).toBeInTheDocument();
    expect(within(open).getByTitle("$1,250,000")).toBeInTheDocument();
    expect(within(open).getByText("12 open deals")).toBeInTheDocument();
  });

  it("shows expected revenue, won this month beside last month, and the win rate", () => {
    render(<Figures data={dashboard()} />);
    const expected = figure("Expected revenue");
    expect(within(expected).getByText("$431,250")).toBeInTheDocument();
    expect(within(expected).getByText("Open deals weighted by probability")).toBeInTheDocument();
    const won = figure("Won this month");
    expect(within(won).getByText("$185,000")).toBeInTheDocument();
    expect(within(won).getByText("1 deal so far. November: $310,000")).toBeInTheDocument();
    const rate = figure("Win rate");
    expect(within(rate).getByText("67%")).toBeInTheDocument();
    expect(within(rate).getByText("30 won and 15 lost in 12 months")).toBeInTheDocument();
  });

  it("counts a single open deal in the singular", () => {
    render(<Figures data={dashboard({ open: { value: 48_000, count: 1 } })} />);
    expect(within(figure("Open pipeline")).getByText("1 open deal")).toBeInTheDocument();
  });

  it("shows a dash for the win rate before any deal has closed", () => {
    render(<Figures data={dashboard({ win_rate: { won: 0, lost: 0 } })} />);
    const rate = figure("Win rate");
    expect(within(rate).getByText("-")).toHaveAttribute("aria-hidden", "true");
    expect(within(rate).getByText("None yet")).toBeInTheDocument();
    expect(within(rate).getByText("No closed deals yet")).toBeInTheDocument();
  });

  it("names last month from today when there are no months to go by", () => {
    render(<Figures data={dashboard({ today: "2027-01-04", months: [] })} />);
    expect(within(figure("Won this month")).getByText(/December: \$310,000$/)).toBeInTheDocument();
  });
});
