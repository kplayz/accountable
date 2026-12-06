import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Route, Routes } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ContactDetail, TimelineEntry } from "@/api/types";
import { Toaster } from "@/components/ui/sonner";
import { mockApi, writes } from "@/test/api";
import { contact, deal, organization, SAM, timelineEntry } from "@/test/records";
import { currentLocation, renderApp } from "@/test/render";
import { ContactPage } from "./ContactPage";

function renderContactPage(route = "/contacts/3") {
  renderApp(
    <>
      <Routes>
        <Route path="contacts/:id" element={<ContactPage />} />
        <Route path="contacts" element={<p>All contacts</p>} />
      </Routes>
      <Toaster />
    </>,
    { route },
  );
  return userEvent.setup();
}

function dana(fields: Partial<ContactDetail> = {}): ContactDetail {
  return { ...contact(), main_contact_deals: [], ...fields };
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

describe("ContactPage", () => {
  it("shows the contact's details, the deals where they're main contact and their timeline", async () => {
    mockApi({
      "GET /contacts/3": dana({
        main_contact_deals: [
          deal({ id: 9, name: "Website rebuild", stage: "proposal", close_date: "2026-12-20" }),
          deal({
            id: 11,
            name: "Brand refresh",
            stage: "new",
            value: 9_500,
            close_date: "2026-12-20",
          }),
          deal({
            id: 10,
            name: "Data platform migration",
            stage: "negotiation",
            value: 120_000,
            close_date: "2026-11-20",
          }),
        ],
      }),
      "GET /contacts/3/timeline": [
        timelineEntry({
          id: 1,
          kind: "email",
          description: "Sent the proposal",
          contact: null,
          deal: { id: 9, name: "Website rebuild" },
        }),
        timelineEntry({ id: 2, kind: "call", description: "Talked through the scope" }),
      ],
    });
    const user = renderContactPage();

    expect(
      await screen.findByRole("heading", { level: 1, name: "Dana Reyes" }),
    ).toBeInTheDocument();
    expect(screen.getByText("Qualified")).toBeInTheDocument();
    expect(details()).toEqual({
      Organization: "Northwind Traders",
      "Job title": "Head of Operations",
      Email: "dana@northwind.example",
      Phone: "555-0100",
    });
    expect(
      within(panel("Details")).getByRole("link", { name: "Northwind Traders" }),
    ).toHaveAttribute("href", "/organizations/1");
    expect(
      within(panel("Details")).getByRole("link", { name: "dana@northwind.example" }),
    ).toHaveAttribute("href", "mailto:dana@northwind.example");

    // Soonest close date first, then by name; the late one says so.
    const [migration, refresh, rebuild] = within(panel("Deals")).getAllByRole("listitem");
    expect(migration).toHaveTextContent(
      /Data platform migration.*Negotiation.*Late.*\$120,000.*Nov 20, 2026/,
    );
    expect(refresh).toHaveTextContent(/Brand refresh.*New.*\$9,500.*Dec 20, 2026/);
    expect(rebuild).toHaveTextContent(/Website rebuild.*Proposal.*\$48,000.*Dec 20, 2026/);
    expect(within(rebuild).queryByText("Late")).not.toBeInTheDocument();

    const timeline = panel("Timeline");
    expect(await within(timeline).findByText("Sent the proposal")).toBeInTheDocument();
    expect(within(timeline).getByText("Talked through the scope")).toBeInTheDocument();
    expect(within(timeline).getByRole("link", { name: "Website rebuild" })).toBeInTheDocument();

    await user.click(within(panel("Deals")).getByRole("link", { name: "Website rebuild" }));
    expect(currentLocation()).toBe("/deals/9");
  });

  it("says who added the contact and who last changed it, and who logged each entry (R25)", async () => {
    mockApi({
      "GET /contacts/3": dana({ updated_at: "2026-12-02T18:00:00Z", updated_by: SAM }),
      "GET /contacts/3/timeline": [timelineEntry({ id: 1, created_by: SAM })],
    });
    renderContactPage();

    const details = within(await screen.findByRole("region", { name: "Details" }));
    expect(details.getByText("Added by Priya Shah on Dec 1, 2026")).toBeInTheDocument();
    expect(details.getByText("Last changed by Sam Okafor on Dec 2, 2026")).toBeInTheDocument();
    expect(await within(panel("Timeline")).findByText(/Sam Okafor/)).toBeInTheDocument();
  });

  it("doesn't label a deal late on its close date by /api/me's today", async () => {
    mockApi({
      "GET /contacts/3": dana({ main_contact_deals: [deal({ close_date: "2026-12-03" })] }),
      "GET /contacts/3/timeline": [],
    });
    renderContactPage();
    const [rebuild] = await within(
      await screen.findByRole("region", { name: "Deals" }),
    ).findAllByRole("listitem");
    expect(rebuild).toHaveTextContent(/Website rebuild.*Dec 3, 2026/);
    expect(within(rebuild).queryByText("Late")).not.toBeInTheDocument();
  });

  it("shows a freelancer with no details or deals yet", async () => {
    mockApi({
      "GET /contacts/4": dana({
        id: 4,
        name: "Sam Ortiz",
        organization: null,
        email: null,
        phone: null,
        job_title: null,
        status: "lead",
      }),
      "GET /contacts/4/timeline": [],
    });
    renderContactPage("/contacts/4");

    expect(await screen.findByRole("heading", { level: 1, name: "Sam Ortiz" })).toBeInTheDocument();
    expect(screen.getByText("Lead")).toBeInTheDocument();
    expect(details()).toEqual({
      Organization: "No organization",
      "Job title": "None",
      Email: "None",
      Phone: "None",
    });
    expect(
      within(panel("Deals")).getByText("Not the main contact on any deal."),
    ).toBeInTheDocument();
    expect(await within(panel("Timeline")).findByText("Nothing logged yet.")).toBeInTheDocument();
  });

  it("saves an edit and shows the change", async () => {
    let saved = dana();
    const calls = mockApi({
      "GET /contacts/3": () => saved,
      "GET /contacts/3/timeline": [],
      "GET /organizations": [organization()],
      "PATCH /contacts/3": (body: unknown) => (saved = { ...saved, ...(body as object) }),
    });
    const user = renderContactPage();

    await user.click(await screen.findByRole("button", { name: "Edit contact" }));
    const dialog = screen.getByRole("dialog", { name: "Edit contact" });
    const jobTitle = within(dialog).getByLabelText("Job title");
    await user.clear(jobTitle);
    await user.type(jobTitle, "Chief Operating Officer");
    await user.click(within(dialog).getByRole("button", { name: "Save contact" }));

    expect(await screen.findByText("Saved Dana Reyes")).toBeInTheDocument();
    expect(writes(calls)).toEqual([
      { method: "PATCH", path: "/contacts/3", body: { job_title: "Chief Operating Officer" } },
    ]);
    await vi.waitFor(() => expect(details()["Job title"]).toBe("Chief Operating Officer"));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("logs an activity on the contact", async () => {
    let timeline: TimelineEntry[] = [];
    const calls = mockApi({
      "GET /contacts/3": dana(),
      "GET /contacts/3/timeline": () => timeline,
      "POST /activities": () => {
        timeline = [timelineEntry({ id: 20, kind: "note", description: "Asked about renewal" })];
        return timeline[0];
      },
    });
    const user = renderContactPage();

    await user.click(await screen.findByRole("button", { name: "Log activity" }));
    const dialog = screen.getByRole("dialog", { name: "Log activity" });
    await user.type(within(dialog).getByLabelText("Description"), "Asked about renewal");
    await user.click(within(dialog).getByRole("button", { name: "Log activity" }));

    expect(await screen.findByText("Logged the note")).toBeInTheDocument();
    expect(writes(calls)).toEqual([
      {
        method: "POST",
        path: "/activities",
        body: expect.objectContaining({
          description: "Asked about renewal",
          contact_id: 3,
          deal_id: null,
        }),
      },
    ]);
    expect(await within(panel("Timeline")).findByText("Asked about renewal")).toBeInTheDocument();
  });

  it("deletes the contact after asking, then goes back to the contacts list", async () => {
    const calls = mockApi({
      "GET /contacts/3": dana(),
      "GET /contacts/3/timeline": [],
      "GET /contacts/3/delete-impact": { activities: 9, deals_kept: 2 },
      "DELETE /contacts/3": undefined,
    });
    const user = renderContactPage();

    await user.click(await screen.findByRole("button", { name: "Delete contact" }));
    const dialog = screen.getByRole("alertdialog");
    expect(
      await within(dialog).findByText(
        "Delete Dana Reyes? The 9 activities logged on this contact are deleted. " +
          "The 2 deals where they're main contact are kept, with no main contact. " +
          "This can't be undone.",
      ),
    ).toBeInTheDocument();
    await user.click(within(dialog).getByRole("button", { name: "Delete contact" }));

    expect(await screen.findByText("All contacts")).toBeInTheDocument();
    expect(currentLocation()).toBe("/contacts");
    expect(await screen.findByText("Deleted Dana Reyes")).toBeInTheDocument();
    expect(writes(calls)).toEqual([{ method: "DELETE", path: "/contacts/3", body: undefined }]);
  });

  it("says so when the contact can't load, and loads it on Try again", async () => {
    let reachable = false;
    mockApi({
      "GET /contacts/3": () => (reachable ? dana() : failure()),
      "GET /contacts/3/timeline": [],
    });
    const user = renderContactPage();

    expect(screen.getByText("Loading contact")).toBeInTheDocument();
    const alert = await screen.findByRole("alert", {}, { timeout: 3000 });
    expect(alert).toHaveTextContent("Couldn't load contact. Try again.");

    reachable = true;
    await user.click(within(alert).getByRole("button", { name: "Try again" }));
    expect(
      await screen.findByRole("heading", { level: 1, name: "Dana Reyes" }),
    ).toBeInTheDocument();
  });

  it("says when the contact doesn't exist", async () => {
    mockApi({});
    renderContactPage();
    expect(
      await screen.findByText("This contact doesn't exist any more.", {}, { timeout: 3000 }),
    ).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Edit contact" })).not.toBeInTheDocument();
  });

  it("shows Page not found when the address isn't a contact", () => {
    const calls = mockApi({});
    renderContactPage("/contacts/someone");
    expect(screen.getByRole("heading", { level: 1, name: "Page not found" })).toBeInTheDocument();
    expect(calls).toEqual([]);
  });
});
