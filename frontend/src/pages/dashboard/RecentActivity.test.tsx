import { screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { SAM, timelineEntry } from "@/test/records";
import { renderApp } from "@/test/render";
import { RecentActivity } from "./RecentActivity";

const TODAY = "2026-12-03";

// Newest first, as the API sends them. Times are UTC; the tests run in Los Angeles.
const entries = [
  timelineEntry({
    id: 31,
    kind: "stage_change",
    description: "Moved from Proposal to Negotiation",
    occurred_at: "2026-12-03T22:15:00Z",
    contact: null,
    deal: { id: 9, name: "Website rebuild" },
    from_stage: "proposal",
    to_stage: "negotiation",
    created_by: SAM,
  }),
  timelineEntry({
    id: 30,
    kind: "became_customer",
    description: "Became a customer when Website rebuild was won.",
    occurred_at: "2026-12-02T17:05:00Z",
  }),
  timelineEntry({
    id: 29,
    kind: "note",
    description: "Prefers email to calls",
    occurred_at: "2026-11-20T23:00:00Z",
  }),
  timelineEntry({
    id: 28,
    kind: "email",
    description: "Sent last year's renewal",
    occurred_at: "2025-12-10T20:30:00Z",
  }),
];

const list = () =>
  within(screen.getByRole("region", { name: "Recent activity" })).getAllByRole("listitem");

describe("RecentActivity", () => {
  it("lists the entries in the order given, automatic ones included", () => {
    renderApp(<RecentActivity entries={entries} today={TODAY} />);
    const items = list();
    expect(items).toHaveLength(4);
    expect(within(items[0]).getByText("Moved from Proposal to Negotiation")).toBeInTheDocument();
    expect(
      within(items[1]).getByText("Became a customer when Website rebuild was won."),
    ).toBeInTheDocument();
    expect(within(items[2]).getByText("Prefers email to calls")).toBeInTheDocument();
    expect(within(items[3]).getByText("Sent last year's renewal")).toBeInTheDocument();
  });

  it("links each entry to the deal or contact it's on", () => {
    renderApp(<RecentActivity entries={entries} today={TODAY} />);
    const [onDeal, onContact] = list();
    expect(within(onDeal).getByRole("link", { name: "Website rebuild" })).toHaveAttribute(
      "href",
      "/deals/9",
    );
    expect(within(onContact).getByRole("link", { name: "Dana Reyes" })).toHaveAttribute(
      "href",
      "/contacts/3",
    );
  });

  it("says when each entry happened, in local time", () => {
    renderApp(<RecentActivity entries={entries} today={TODAY} />);
    const items = list();
    expect(within(items[0]).getByText("Today, 2:15 PM")).toBeInTheDocument();
    expect(within(items[1]).getByText("Yesterday, 9:05 AM")).toBeInTheDocument();
    expect(within(items[2]).getByText("Nov 20, 3:00 PM")).toBeInTheDocument();
    expect(within(items[3]).getByText("Dec 10, 2025, 12:30 PM")).toBeInTheDocument();
  });

  it("says who added each entry, after its time (R25)", () => {
    renderApp(<RecentActivity entries={entries} today={TODAY} />);
    const items = list();
    expect(items[0]).toHaveTextContent("Today, 2:15 PM · Sam Okafor");
    expect(items[2]).toHaveTextContent("Nov 20, 3:00 PM · Priya Shah");
  });

  it("says when nothing has been logged", () => {
    renderApp(<RecentActivity entries={[]} today={TODAY} />);
    expect(screen.getByText("Nothing logged yet.")).toBeInTheDocument();
    expect(screen.queryByRole("listitem")).not.toBeInTheDocument();
  });
});
