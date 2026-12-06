import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Route, Routes } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Deal, TimelineEntry } from "@/api/types";
import { Toaster } from "@/components/ui/sonner";
import { me, mockApi, writes } from "@/test/api";
import { contact, deal, organization, SAM, timelineEntry } from "@/test/records";
import { currentLocation, renderApp } from "@/test/render";
import { DealPage } from "./DealPage";

function renderDealPage(route = "/deals/9") {
  renderApp(
    <>
      <Routes>
        <Route path="deals/:id" element={<DealPage />} />
        <Route path="deals" element={<p>All deals</p>} />
      </Routes>
      <Toaster />
    </>,
    { route },
  );
  return userEvent.setup();
}

const panel = (name: string) => screen.getByRole("region", { name });

/** The details panel as label and value pairs. */
const details = () =>
  Object.fromEntries(
    within(panel("Details"))
      .getAllByRole("term")
      .map((term) => [term.textContent, term.nextElementSibling?.textContent]),
  );

const failure = () => Response.json({ detail: "Server error" }, { status: 500 });

// The browser's date is a day later than /api/me's today, Dec 3, so these tests show the page
// counts from the backend's today (R24).
beforeEach(() => {
  vi.setSystemTime(new Date("2026-12-04T10:00:00"));
});

afterEach(() => {
  vi.useRealTimers();
});

describe("DealPage", () => {
  it("shows the deal's details, with its expected revenue, and its timeline", async () => {
    mockApi({
      "GET /deals/9": deal(),
      "GET /deals/9/timeline": [
        timelineEntry({
          id: 2,
          kind: "stage_change",
          description: "Moved from Qualified to Proposal",
          contact: null,
          deal: { id: 9, name: "Website rebuild" },
          from_stage: "qualified",
          to_stage: "proposal",
        }),
        timelineEntry({
          id: 1,
          kind: "call",
          description: "Talked through the scope",
          contact: null,
          deal: { id: 9, name: "Website rebuild" },
        }),
      ],
    });
    const user = renderDealPage();

    expect(
      await screen.findByRole("heading", { level: 1, name: "Website rebuild" }),
    ).toBeInTheDocument();
    expect(screen.queryByText("Late")).not.toBeInTheDocument();
    expect(details()).toEqual({
      Organization: "Northwind Traders",
      "Main contact": "Dana Reyes",
      Stage: "Proposal",
      Value: "$48,000",
      Probability: "50%",
      "Expected revenue": "$24,000",
      "Close date": "Dec 20, 2026",
    });

    const timeline = panel("Timeline");
    expect(
      await within(timeline).findByText("Moved from Qualified to Proposal"),
    ).toBeInTheDocument();
    expect(within(timeline).getByText("Talked through the scope")).toBeInTheDocument();
    // Every entry is on this deal, so none names it.
    expect(within(timeline).queryByRole("link")).not.toBeInTheDocument();

    await user.click(within(panel("Details")).getByRole("link", { name: "Dana Reyes" }));
    expect(currentLocation()).toBe("/contacts/3");
  });

  it("says who added the deal and who last changed it, and who logged each entry (R25)", async () => {
    mockApi({
      "GET /deals/9": deal({ updated_at: "2026-12-02T18:00:00Z", updated_by: SAM }),
      "GET /deals/9/timeline": [timelineEntry({ id: 1, kind: "call", created_by: SAM })],
    });
    renderDealPage();

    const details = within(await screen.findByRole("region", { name: "Details" }));
    expect(details.getByText("Added by Priya Shah on Dec 1, 2026")).toBeInTheDocument();
    expect(details.getByText("Last changed by Sam Okafor on Dec 2, 2026")).toBeInTheDocument();
    expect(await within(panel("Timeline")).findByText(/Sam Okafor/)).toBeInTheDocument();
  });

  it("isn't late on its close date by /api/me's today, though the browser's date is a day later", async () => {
    mockApi({ "GET /deals/9": deal({ close_date: "2026-12-03" }), "GET /deals/9/timeline": [] });
    renderDealPage();
    expect(await screen.findByRole("heading", { level: 1 })).toBeInTheDocument();
    expect(screen.queryByText("Late")).not.toBeInTheDocument();
  });

  it("labels a deal late once /api/me's today is past its close date", async () => {
    mockApi({
      "GET /me": { ...me, today: "2026-12-04" },
      "GET /deals/9": deal({ close_date: "2026-12-03" }),
      "GET /deals/9/timeline": [],
    });
    renderDealPage();
    expect(await screen.findByText("Late")).toBeInTheDocument();
  });

  it("labels a late deal and says when it has no main contact", async () => {
    mockApi({
      "GET /deals/9": deal({ stage: "negotiation", close_date: "2026-11-20", main_contact: null }),
      "GET /deals/9/timeline": [],
    });
    renderDealPage();

    expect(await screen.findByText("Late")).toBeInTheDocument();
    expect(details()).toMatchObject({
      "Main contact": "No main contact",
      Stage: "Negotiation",
      "Close date": "Nov 20, 2026",
    });
  });

  it("saves an edit and shows the change", async () => {
    let saved: Deal = deal();
    const calls = mockApi({
      "GET /deals/9": () => saved,
      "GET /deals/9/timeline": [],
      "GET /organizations": [organization()],
      "GET /contacts": [contact()],
      "PATCH /deals/9": (body: unknown) => (saved = { ...saved, ...(body as object) }),
    });
    const user = renderDealPage();

    await user.click(await screen.findByRole("button", { name: "Edit deal" }));
    const dialog = screen.getByRole("dialog", { name: "Edit deal" });
    const name = within(dialog).getByLabelText("Name");
    await user.clear(name);
    await user.type(name, "Website relaunch");
    await user.click(within(dialog).getByRole("button", { name: "Save deal" }));

    expect(await screen.findByText("Saved Website relaunch")).toBeInTheDocument();
    expect(writes(calls)).toEqual([
      { method: "PATCH", path: "/deals/9", body: { name: "Website relaunch" } },
    ]);
    expect(
      await screen.findByRole("heading", { level: 1, name: "Website relaunch" }),
    ).toBeInTheDocument();
  });

  it("logs an activity on the deal", async () => {
    let timeline: TimelineEntry[] = [];
    const calls = mockApi({
      "GET /deals/9": deal(),
      "GET /deals/9/timeline": () => timeline,
      "POST /activities": () => {
        timeline = [
          timelineEntry({ id: 20, kind: "note", description: "Sent the contract", contact: null }),
        ];
        return timeline[0];
      },
    });
    const user = renderDealPage();

    await user.click(await screen.findByRole("button", { name: "Log activity" }));
    const dialog = screen.getByRole("dialog", { name: "Log activity" });
    await user.type(within(dialog).getByLabelText("Description"), "Sent the contract");
    await user.click(within(dialog).getByRole("button", { name: "Log activity" }));

    expect(await screen.findByText("Logged the note")).toBeInTheDocument();
    expect(writes(calls)).toEqual([
      {
        method: "POST",
        path: "/activities",
        body: expect.objectContaining({
          description: "Sent the contract",
          contact_id: null,
          deal_id: 9,
        }),
      },
    ]);
    expect(await within(panel("Timeline")).findByText("Sent the contract")).toBeInTheDocument();
  });

  it("deletes the deal after asking, then goes back to the deals list", async () => {
    const calls = mockApi({
      "GET /deals/9": deal(),
      "GET /deals/9/timeline": [],
      "GET /deals/9/delete-impact": { activities: 5 },
      "DELETE /deals/9": undefined,
    });
    const user = renderDealPage();

    await user.click(await screen.findByRole("button", { name: "Delete deal" }));
    const dialog = screen.getByRole("alertdialog");
    expect(
      await within(dialog).findByText(
        "Delete Website rebuild? The 5 activities logged on this deal are deleted. " +
          "This can't be undone.",
      ),
    ).toBeInTheDocument();
    await user.click(within(dialog).getByRole("button", { name: "Delete deal" }));

    expect(await screen.findByText("All deals")).toBeInTheDocument();
    expect(currentLocation()).toBe("/deals");
    expect(await screen.findByText("Deleted Website rebuild")).toBeInTheDocument();
    expect(writes(calls)).toEqual([{ method: "DELETE", path: "/deals/9", body: undefined }]);
  });

  it("says so when the timeline can't load, and loads it on Try again", async () => {
    let reachable = false;
    mockApi({
      "GET /deals/9": deal(),
      "GET /deals/9/timeline": () => (reachable ? [] : failure()),
    });
    const user = renderDealPage();

    const alert = await within(await screen.findByRole("region", { name: "Timeline" })).findByRole(
      "alert",
      {},
      { timeout: 3000 },
    );
    expect(alert).toHaveTextContent("Couldn't load the timeline. Try again.");
    expect(details().Value).toBe("$48,000");

    reachable = true;
    await user.click(within(alert).getByRole("button", { name: "Try again" }));
    expect(await within(panel("Timeline")).findByText("Nothing logged yet.")).toBeInTheDocument();
  });

  it("says when the deal doesn't exist", async () => {
    mockApi({});
    renderDealPage();
    expect(
      await screen.findByText("This deal doesn't exist any more.", {}, { timeout: 3000 }),
    ).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Edit deal" })).not.toBeInTheDocument();
  });

  it("shows Page not found when the address isn't a deal", () => {
    const calls = mockApi({});
    renderDealPage("/deals/9.5");
    expect(screen.getByRole("heading", { level: 1, name: "Page not found" })).toBeInTheDocument();
    expect(calls).toEqual([]);
  });
});
