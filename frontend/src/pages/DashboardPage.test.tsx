import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Dashboard } from "@/api/types";
import { mockApi, writes } from "@/test/api";
import { timelineEntry } from "@/test/records";
import { renderApp } from "@/test/render";
import { DashboardPage } from "./DashboardPage";

// /api/me says today is Thursday, December 3, 2026, and the browser's date is a day later, so these
// tests show the page counts from the backend's today (R24). Only the date is faked, so timers run.
beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(2026, 11, 4, 10, 0));
});
afterEach(() => vi.useRealTimers());

const followUp = timelineEntry({
  id: 12,
  description: "Send the revised quote",
  follow_up_date: "2026-12-01",
});

function dashboard(fields: Partial<Dashboard> = {}): Dashboard {
  return {
    today: "2026-12-03",
    open: { value: 1_250_000, count: 12 },
    expected: 431_250,
    won_this_month: { value: 185_000, count: 1 },
    won_last_month: { value: 310_000, count: 3 },
    win_rate: { won: 30, lost: 15 },
    months: Array.from({ length: 12 }, (_, i) => ({
      month: `2026-${String(i + 1).padStart(2, "0")}`,
      revenue: i * 10_000,
      deals: i % 4,
    })),
    funnel: [
      { stage: "new", value: 400_000, count: 40 },
      { stage: "qualified", value: 300_000, count: 30 },
      { stage: "proposal", value: 150_000, count: 12 },
      { stage: "negotiation", value: 90_000, count: 6 },
      { stage: "won", value: 50_000, count: 1 },
    ],
    follow_ups: { overdue: [followUp], coming_up: [] },
    recent: [timelineEntry({ id: 40, description: "Talked through the scope" })],
    ...fields,
  };
}

const region = (name: string) => screen.getByRole("region", { name });

describe("DashboardPage", () => {
  it("shows today's date under the title", async () => {
    mockApi({ "GET /dashboard": dashboard() });
    renderApp(<DashboardPage />);
    expect(screen.getByRole("heading", { level: 1, name: "Dashboard" })).toBeInTheDocument();
    expect(await screen.findByText("Thursday, December 3")).toBeInTheDocument();
    await screen.findByRole("region", { name: "Open pipeline" });
  });

  it("shows the figures, the charts, the funnel, follow-ups and recent activity from one request, beside /api/me", async () => {
    const calls = mockApi({ "GET /dashboard": dashboard() });
    renderApp(<DashboardPage />);
    expect(await screen.findByRole("region", { name: "Open pipeline" })).toBeInTheDocument();
    for (const name of ["Expected revenue", "Won this month", "Win rate"]) {
      expect(region(name)).toBeInTheDocument();
    }
    expect(within(region("Revenue won by month")).getByText("$660,000")).toBeInTheDocument();
    expect(region("Deals won by month")).toBeInTheDocument();
    expect(region("Value reaching each stage")).toBeInTheDocument();
    expect(within(region("Follow-ups")).getByText("Send the revised quote")).toBeInTheDocument();
    expect(
      within(region("Recent activity")).getByText("Talked through the scope"),
    ).toBeInTheDocument();
    expect(calls.map((call) => `${call.method} ${call.path}`).sort()).toEqual([
      "GET /dashboard",
      "GET /me",
    ]);
  });

  it("counts follow-ups as overdue or due from /api/me's today, not the browser's date", async () => {
    const dueToday = timelineEntry({
      id: 13,
      description: "Call back",
      follow_up_date: "2026-12-03",
    });
    mockApi({
      "GET /dashboard": dashboard({ follow_ups: { overdue: [followUp], coming_up: [dueToday] } }),
    });
    renderApp(<DashboardPage />);
    const overdue = within(await screen.findByRole("region", { name: "Overdue" }));
    expect(overdue.getByText("2 days overdue")).toBeInTheDocument();
    const comingUp = within(screen.getByRole("region", { name: "Coming up" }));
    expect(comingUp.getByText("Today")).toBeInTheDocument();
  });

  it("says when the dashboard couldn't load, and loads it on Try again", async () => {
    let failures = 2; // The first try and the one automatic retry.
    mockApi({
      "GET /dashboard": () =>
        failures-- > 0 ? Response.json({ detail: "Server error." }, { status: 500 }) : dashboard(),
    });
    const user = userEvent.setup();
    renderApp(<DashboardPage />);
    const alert = await screen.findByRole("alert", {}, { timeout: 4000 });
    expect(alert).toHaveTextContent("Couldn't load the dashboard. Try again.");
    await user.click(within(alert).getByRole("button", { name: "Try again" }));
    expect(await screen.findByRole("region", { name: "Open pipeline" })).toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("takes a follow-up off the list once it's marked done", async () => {
    let done = false;
    const calls = mockApi({
      "GET /dashboard": () =>
        dashboard({ follow_ups: { overdue: done ? [] : [followUp], coming_up: [] } }),
      "PATCH /activities/12": () => {
        done = true;
        return { ...followUp, follow_up_done: true };
      },
    });
    const user = userEvent.setup();
    renderApp(<DashboardPage />);
    await user.click(
      await screen.findByRole("checkbox", { name: "Mark done: Send the revised quote" }),
    );
    expect(await screen.findByText("Nothing overdue.")).toBeInTheDocument();
    expect(writes(calls)).toEqual([
      { method: "PATCH", path: "/activities/12", body: { follow_up_done: true } },
    ]);
  });
});
