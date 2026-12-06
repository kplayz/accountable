import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Route, Routes } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { OrganizationDetail } from "@/api/types";
import { Toaster } from "@/components/ui/sonner";
import { mockApi, writes } from "@/test/api";
import { contact, deal, organization, SAM, timelineEntry } from "@/test/records";
import { currentLocation, renderApp } from "@/test/render";
import { OrganizationPage } from "./OrganizationPage";

function renderOrganizationPage(route = "/organizations/1") {
  renderApp(
    <>
      <Routes>
        <Route path="organizations/:id" element={<OrganizationPage />} />
        <Route path="organizations" element={<p>All organizations</p>} />
      </Routes>
      <Toaster />
    </>,
    { route },
  );
  return userEvent.setup();
}

function northwind(fields: Partial<OrganizationDetail> = {}): OrganizationDetail {
  return {
    ...organization({
      website: "https://northwind.example",
      notes: "Prefers email.\nQuarterly review in March.",
    }),
    contacts: [],
    deals: [],
    ...fields,
  };
}

const panel = (name: string) => screen.getByRole("region", { name });

/** The details panel as label and value pairs. */
const details = () =>
  Object.fromEntries(
    within(panel("Details"))
      .getAllByRole("term")
      .map((term) => [term.textContent, term.nextElementSibling?.textContent]),
  );

const itemsIn = (name: string) => within(panel(name)).getAllByRole("listitem");

// The browser's date is a day later than /api/me's today, Dec 3, so these tests show the page
// counts from the backend's today (R24).
beforeEach(() => {
  vi.setSystemTime(new Date("2026-12-04T10:00:00"));
});

afterEach(() => {
  vi.useRealTimers();
});

describe("OrganizationPage", () => {
  it("shows the organization's details, contacts, deals and timeline", async () => {
    mockApi({
      "GET /organizations/1": northwind({
        contacts: [
          contact(),
          contact({ id: 5, name: "Ari Patel", job_title: null, status: "lead" }),
        ],
        deals: [
          deal(),
          deal({
            id: 11,
            name: "Support retainer",
            stage: "won",
            value: 30_000,
            close_date: "2026-10-15",
          }),
        ],
      }),
      "GET /organizations/1/timeline": [
        timelineEntry({
          id: 2,
          kind: "note",
          description: "Sent the proposal",
          contact: null,
          deal: { id: 9, name: "Website rebuild" },
        }),
        timelineEntry({ id: 1, kind: "call", description: "Talked through the scope" }),
      ],
    });
    renderOrganizationPage();

    expect(
      await screen.findByRole("heading", { level: 1, name: "Northwind Traders" }),
    ).toBeInTheDocument();
    expect(details()).toEqual({
      Website: "northwind.example",
      Industry: "Retail",
      Notes: "Prefers email.\nQuarterly review in March.",
    });
    const website = within(panel("Details")).getByRole("link", { name: "northwind.example" });
    expect(website).toHaveAttribute("href", "https://northwind.example");
    expect(website).toHaveAttribute("target", "_blank");

    expect(within(panel("Contacts")).getByText("2 contacts")).toBeInTheDocument();
    const [ari, dana] = itemsIn("Contacts");
    expect(ari).toHaveTextContent(/Ari Patel.*Lead/);
    expect(dana).toHaveTextContent(/Dana Reyes.*Head of Operations.*Qualified/);
    expect(within(dana).getByRole("link", { name: "Dana Reyes" })).toHaveAttribute(
      "href",
      "/contacts/3",
    );

    expect(within(panel("Deals")).getByText("2 deals, 1 open")).toBeInTheDocument();
    const [retainer, rebuild] = itemsIn("Deals");
    expect(retainer).toHaveTextContent(/Support retainer.*Won.*\$30,000.*Oct 15, 2026/);
    expect(rebuild).toHaveTextContent(/Website rebuild.*Proposal.*\$48,000.*Dec 20, 2026/);

    const timeline = panel("Timeline");
    expect(await within(timeline).findByText("Sent the proposal")).toBeInTheDocument();
    expect(within(timeline).getByRole("link", { name: "Website rebuild" })).toBeInTheDocument();
    expect(within(timeline).getByRole("link", { name: "Dana Reyes" })).toBeInTheDocument();
    expect(
      within(timeline).queryByRole("button", { name: /^(Edit|Delete)/ }),
    ).not.toBeInTheDocument();
  });

  it("says who added the organization and who last changed it, and who logged each entry (R25)", async () => {
    mockApi({
      "GET /organizations/1": northwind({ updated_at: "2026-12-02T18:00:00Z", updated_by: SAM }),
      "GET /organizations/1/timeline": [timelineEntry({ id: 1, created_by: SAM })],
    });
    renderOrganizationPage();

    const details = within(await screen.findByRole("region", { name: "Details" }));
    expect(details.getByText("Added by Priya Shah on Dec 1, 2026")).toBeInTheDocument();
    expect(details.getByText("Last changed by Sam Okafor on Dec 2, 2026")).toBeInTheDocument();
    expect(await within(panel("Timeline")).findByText(/Sam Okafor/)).toBeInTheDocument();
  });

  it("says only when it was added for an organization from before sign-in", async () => {
    mockApi({
      "GET /organizations/1": northwind({ created_by: null, updated_by: null }),
      "GET /organizations/1/timeline": [],
    });
    renderOrganizationPage();
    const details = within(await screen.findByRole("region", { name: "Details" }));
    expect(details.getByText("Added on Dec 1, 2026")).toBeInTheDocument();
    expect(details.queryByText(/Added by|Last changed/)).not.toBeInTheDocument();
  });

  it("doesn't label a deal late on its close date by /api/me's today", async () => {
    mockApi({
      "GET /organizations/1": northwind({ deals: [deal({ close_date: "2026-12-03" })] }),
      "GET /organizations/1/timeline": [],
    });
    renderOrganizationPage();
    await screen.findByRole("region", { name: "Deals" });
    const [rebuild] = itemsIn("Deals");
    expect(rebuild).toHaveTextContent(/Website rebuild.*Dec 3, 2026/);
    expect(within(rebuild).queryByText("Late")).not.toBeInTheDocument();
  });

  it("shows an organization with nothing added yet", async () => {
    mockApi({
      "GET /organizations/2": northwind({
        id: 2,
        name: "Brightline Logistics",
        website: null,
        industry: null,
        notes: null,
      }),
      "GET /organizations/2/timeline": [],
    });
    renderOrganizationPage("/organizations/2");

    expect(
      await screen.findByRole("heading", { level: 1, name: "Brightline Logistics" }),
    ).toBeInTheDocument();
    expect(details()).toEqual({ Website: "None", Industry: "None", Notes: "None" });
    expect(within(panel("Contacts")).getByText("0 contacts")).toBeInTheDocument();
    expect(within(panel("Contacts")).getByText("No contacts here yet.")).toBeInTheDocument();
    expect(within(panel("Deals")).getByText("0 deals, 0 open")).toBeInTheDocument();
    expect(within(panel("Deals")).getByText("No deals here yet.")).toBeInTheDocument();
    expect(await within(panel("Timeline")).findByText("Nothing logged yet.")).toBeInTheDocument();
  });

  it("counts one contact and one deal in the singular", async () => {
    mockApi({
      "GET /organizations/1": northwind({ contacts: [contact()], deals: [deal()] }),
      "GET /organizations/1/timeline": [],
    });
    renderOrganizationPage();
    expect(await screen.findByText("1 contact")).toBeInTheDocument();
    expect(screen.getByText("1 deal, 1 open")).toBeInTheDocument();
  });

  it("starts Add contact and Add deal at this organization", async () => {
    mockApi({
      "GET /organizations/1": northwind(),
      "GET /organizations/1/timeline": [],
      "GET /organizations": [organization(), organization({ id: 2, name: "Brightline Logistics" })],
      "GET /contacts": [contact()],
    });
    const user = renderOrganizationPage();

    await user.click(await screen.findByRole("button", { name: "Add contact" }));
    const addContact = screen.getByRole("dialog", { name: "Add contact" });
    expect(within(addContact).getByRole("combobox", { name: "Organization" })).toHaveTextContent(
      "Northwind Traders",
    );
    await user.click(within(addContact).getByRole("button", { name: "Cancel" }));

    await user.click(screen.getByRole("button", { name: "Add deal" }));
    const addDeal = screen.getByRole("dialog", { name: "Add deal" });
    expect(within(addDeal).getByRole("combobox", { name: "Organization" })).toHaveTextContent(
      "Northwind Traders",
    );
  });

  it("saves an edit and shows the change", async () => {
    let saved = northwind();
    const calls = mockApi({
      "GET /organizations/1": () => saved,
      "GET /organizations/1/timeline": [],
      "GET /organizations": [organization()],
      "PATCH /organizations/1": (body: unknown) => (saved = { ...saved, ...(body as object) }),
    });
    const user = renderOrganizationPage();

    await user.click(await screen.findByRole("button", { name: "Edit organization" }));
    const dialog = screen.getByRole("dialog", { name: "Edit organization" });
    const industry = within(dialog).getByLabelText("Industry");
    await user.clear(industry);
    await user.type(industry, "Wholesale");
    await user.click(within(dialog).getByRole("button", { name: "Save organization" }));

    expect(await screen.findByText("Saved Northwind Traders")).toBeInTheDocument();
    expect(writes(calls)).toEqual([
      { method: "PATCH", path: "/organizations/1", body: { industry: "Wholesale" } },
    ]);
    await vi.waitFor(() => expect(details().Industry).toBe("Wholesale"));
  });

  it("deletes the organization after asking, then goes back to the organizations list", async () => {
    const calls = mockApi({
      "GET /organizations/1": northwind(),
      "GET /organizations/1/timeline": [],
      "GET /organizations/1/delete-impact": { deals: 2, activities: 7, contacts_kept: 3 },
      "DELETE /organizations/1": undefined,
    });
    const user = renderOrganizationPage();

    await user.click(await screen.findByRole("button", { name: "Delete organization" }));
    const dialog = screen.getByRole("alertdialog");
    expect(
      await within(dialog).findByText(
        "Delete Northwind Traders? This also deletes its 2 deals and the 7 activities on them. " +
          "Its 3 contacts are kept, with no organization. This can't be undone.",
      ),
    ).toBeInTheDocument();
    await user.click(within(dialog).getByRole("button", { name: "Delete organization" }));

    expect(await screen.findByText("All organizations")).toBeInTheDocument();
    expect(currentLocation()).toBe("/organizations");
    expect(await screen.findByText("Deleted Northwind Traders")).toBeInTheDocument();
    expect(writes(calls)).toEqual([
      { method: "DELETE", path: "/organizations/1", body: undefined },
    ]);
  });

  it("says when the organization doesn't exist", async () => {
    mockApi({});
    renderOrganizationPage();
    expect(
      await screen.findByText("This organization doesn't exist any more.", {}, { timeout: 3000 }),
    ).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Edit organization" })).not.toBeInTheDocument();
  });

  it("shows Page not found when the address isn't an organization", () => {
    const calls = mockApi({});
    renderOrganizationPage("/organizations/-1");
    expect(screen.getByRole("heading", { level: 1, name: "Page not found" })).toBeInTheDocument();
    expect(calls).toEqual([]);
  });
});
