import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { me, mockApi } from "@/test/api";
import { deal } from "@/test/records";
import { renderApp } from "@/test/render";
import { PipelinePage } from "./PipelinePage";

// Today is Dec 3, 2026 in these tests, as /api/me gives it.
const deals = [
  deal({ id: 1, name: "Fleet tracking", stage: "new", probability: 10, value: 20_000 }),
  deal({ id: 3, name: "Data migration", stage: "qualified", probability: 25, value: 30_000 }),
  deal({ id: 5, name: "ERP upgrade", stage: "negotiation", probability: 75, value: 90_000 }),
  deal({
    id: 6,
    name: "Brand refresh",
    stage: "won",
    probability: 100,
    value: 25_000,
    close_date: "2026-11-20",
  }),
  deal({
    id: 8,
    name: "Kiosk pilot",
    stage: "lost",
    probability: 0,
    value: 15_000,
    close_date: "2026-11-25",
  }),
];

// The browser's date is a day later, so these tests show the board counts from the backend's
// today (R24).
beforeEach(() => vi.setSystemTime(new Date(2026, 11, 4, 10, 0)));
afterEach(() => vi.useRealTimers());

function openPage(routes: Record<string, unknown> = {}) {
  mockApi({ "GET /deals": deals, "GET /organizations": [], "GET /contacts": [], ...routes });
  const user = userEvent.setup();
  renderApp(<PipelinePage />, { route: "/pipeline" });
  return { user };
}

/** A figure above the board, such as "Expected revenue". */
function figure(label: string) {
  return screen.getByText(label, { selector: "dt" }).nextElementSibling?.textContent;
}

describe("PipelinePage", () => {
  it("says the deals are loading until they come", async () => {
    openPage();
    expect(screen.getByText("Loading deals")).toBeInTheDocument();
    expect(await screen.findByRole("region", { name: "New column" })).toBeInTheDocument();
    expect(screen.queryByText("Loading deals")).not.toBeInTheDocument();
  });

  it("says when the deals couldn't load, and Try again loads them", async () => {
    let attempts = 0;
    const { user } = openPage({
      // The first load and its one automatic retry fail.
      "GET /deals": () =>
        ++attempts <= 2 ? Response.json({ detail: "Database is locked" }, { status: 500 }) : deals,
    });
    const alert = await screen.findByRole("alert", {}, { timeout: 3000 });
    expect(alert).toHaveTextContent("Couldn't load deals. Try again.");
    await user.click(within(alert).getByRole("button", { name: "Try again" }));
    expect(await screen.findByRole("region", { name: "New column" })).toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("draws the board only once it has today, and says so when /api/me fails", async () => {
    let reachable = false;
    const { user } = openPage({
      "GET /me": () =>
        reachable ? me : Response.json({ detail: "Server error" }, { status: 500 }),
    });
    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("Couldn't load deals. Try again.");
    expect(screen.queryByRole("region", { name: "New column" })).not.toBeInTheDocument();

    reachable = true;
    await user.click(within(alert).getByRole("button", { name: "Try again" }));
    expect(await screen.findByRole("region", { name: "New column" })).toBeInTheDocument();
  });

  it("shows Won and Lost deals that closed in the 30 days before /api/me's today (R8)", async () => {
    openPage({
      "GET /deals": [
        deal({ id: 6, name: "Brand refresh", stage: "won", close_date: "2026-11-03" }),
        deal({ id: 7, name: "Office move", stage: "won", close_date: "2026-11-02" }),
      ],
    });
    const won = within(await screen.findByRole("region", { name: "Won column" }));
    expect(won.getByText("Brand refresh")).toBeInTheDocument();
    expect(won.queryByText("Office move")).not.toBeInTheDocument();
  });

  it("doesn't label a card late on its close date by /api/me's today (R7)", async () => {
    openPage({ "GET /deals": [deal({ id: 1, name: "Fleet tracking", close_date: "2026-12-03" })] });
    const proposal = within(await screen.findByRole("region", { name: "Proposal column" }));
    expect(proposal.getByText("Fleet tracking")).toBeInTheDocument();
    expect(proposal.queryByText("Late")).not.toBeInTheDocument();
  });

  it("shows the total value, expected revenue and number of the open deals above the board", async () => {
    openPage();
    await screen.findByRole("region", { name: "New column" });
    // Won and Lost deals don't count, even those still on the board.
    expect(figure("Open pipeline")).toBe("$140,000");
    expect(figure("Expected revenue")).toBe("$77,000");
    expect(figure("Open deals")).toBe("3");
  });

  it("starts a deal at New from the Add deal above the board", async () => {
    const { user } = openPage();
    await screen.findByRole("region", { name: "New column" });
    await user.click(screen.getByRole("button", { name: "Add deal" }));
    const dialog = screen.getByRole("dialog", { name: "Add deal" });
    expect(within(dialog).getByLabelText("Stage")).toHaveTextContent("New");
    expect(within(dialog).getByLabelText("Probability of close (%)")).toHaveValue("10");
  });

  it("starts a deal at a column's stage from that column's Add deal", async () => {
    const { user } = openPage();
    await user.click(await screen.findByRole("button", { name: "Add deal in Qualified" }));
    const dialog = screen.getByRole("dialog", { name: "Add deal" });
    expect(within(dialog).getByLabelText("Stage")).toHaveTextContent("Qualified");
    expect(within(dialog).getByLabelText("Probability of close (%)")).toHaveValue("25");

    await user.click(within(dialog).getByRole("button", { name: "Cancel" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Add deal in Won" }));
    expect(within(screen.getByRole("dialog")).getByLabelText("Stage")).toHaveTextContent("Won");
  });
});
