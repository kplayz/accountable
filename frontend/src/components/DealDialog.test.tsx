import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { Deal } from "@/api/types";
import { Toaster } from "@/components/ui/sonner";
import { mockApi, writes } from "@/test/api";
import { contact, deal, organization } from "@/test/records";
import { renderApp } from "@/test/render";
import { DealDialog } from "./DealDialog";

const northwind = { id: 1, name: "Northwind Traders" };
const harbor = { id: 2, name: "Harbor Health" };
const organizations = [organization(northwind), organization(harbor)];
const contacts = [
  contact({ id: 3, name: "Dana Reyes", organization: northwind }),
  contact({ id: 4, name: "Lee Park", organization: northwind }),
  contact({ id: 5, name: "Ava Chen", organization: harbor }),
  contact({ id: 6, name: "Sam Ortiz", organization: null }),
];
const rebuild = deal({
  id: 9,
  name: "Website rebuild",
  organization: northwind,
  main_contact: { id: 3, name: "Dana Reyes" },
  stage: "proposal",
  value: 48_000,
  probability: 50,
  close_date: "2026-12-20",
});

function setup(props: { deal?: Deal; defaults?: Parameters<typeof DealDialog>[0]["defaults"] }) {
  const onOpenChange = vi.fn();
  renderApp(
    <>
      <DealDialog open onOpenChange={onOpenChange} {...props} />
      <Toaster />
    </>,
  );
  // No pause between keystrokes. user-event waits a setTimeout(0) after each one by default, and
  // on Windows that takes a 15ms timer tick, so typing a long name took most of a second (Q11).
  // Every key event is still sent, in order.
  return { onOpenChange, user: userEvent.setup({ delay: null }) };
}

const picker = (name: string) => screen.getByRole("combobox", { name });
const probability = () => screen.getByLabelText("Probability of close (%)");

async function choose(user: ReturnType<typeof userEvent.setup>, field: string, option: string) {
  await user.click(picker(field));
  await user.click(await screen.findByRole("option", { name: option }));
}

describe("DealDialog", () => {
  it("starts on the name field, at New with its probability", async () => {
    mockApi({ "GET /organizations": organizations, "GET /contacts": contacts });
    setup({});
    const dialog = screen.getByRole("dialog", { name: "Add deal" });
    expect(dialog).toHaveAccessibleDescription(
      "A new deal goes to the top of its stage on the board.",
    );
    await vi.waitFor(() => expect(screen.getByLabelText("Name")).toHaveFocus());
    expect(picker("Organization")).toHaveTextContent("Choose an organization");
    expect(picker("Main contact")).toBeDisabled();
    expect(screen.getByText("Choose the organization first.")).toBeInTheDocument();
    expect(picker("Stage")).toHaveTextContent("New");
    expect(probability()).toHaveValue("10");
  });

  it("adds a deal at the organization and stage it was opened with", async () => {
    const calls = mockApi({
      "GET /organizations": organizations,
      "GET /contacts": contacts,
      "POST /deals": (body: unknown) => ({ ...rebuild, ...(body as object) }),
    });
    const { user, onOpenChange } = setup({ defaults: { organizationId: 1, stage: "qualified" } });
    await vi.waitFor(() => expect(picker("Organization")).toHaveTextContent("Northwind Traders"));
    expect(picker("Stage")).toHaveTextContent("Qualified");
    expect(probability()).toHaveValue("25");
    await user.type(screen.getByLabelText("Name"), " Data platform migration ");
    await user.type(screen.getByLabelText("Value in US dollars"), "$50,000");
    await user.type(screen.getByLabelText("Close date"), "2027-01-15");
    await choose(user, "Main contact", "Dana Reyes");
    expect(picker("Main contact")).toHaveTextContent("Dana Reyes");
    await user.click(screen.getByRole("button", { name: "Add deal" }));
    expect(await screen.findByText("Added Data platform migration")).toBeInTheDocument();
    expect(onOpenChange).toHaveBeenCalledWith(false);
    expect(writes(calls)).toEqual([
      {
        method: "POST",
        path: "/deals",
        body: {
          name: "Data platform migration",
          organization_id: 1,
          main_contact_id: 3,
          stage: "qualified",
          value: 50_000,
          probability: 25,
          close_date: "2027-01-15",
        },
      },
    ]);
  });

  it("lists only people at the chosen organization as main contact (R11)", async () => {
    mockApi({ "GET /organizations": organizations, "GET /contacts": contacts });
    const { user } = setup({ defaults: { organizationId: 1 } });
    await vi.waitFor(() => expect(picker("Organization")).toHaveTextContent("Northwind Traders"));
    expect(picker("Main contact")).toBeEnabled();
    expect(screen.queryByText("Choose the organization first.")).not.toBeInTheDocument();
    await user.click(picker("Main contact"));
    const list = await screen.findByRole("dialog", { name: "Search contacts" });
    await vi.waitFor(() =>
      expect(
        within(list)
          .getAllByRole("option")
          .map((o) => o.textContent),
      ).toEqual(["No main contact", "Dana Reyes", "Lee Park"]),
    );
    await user.type(within(list).getByPlaceholderText("Search"), "ava");
    expect(within(list).getByText("No contacts at this organization.")).toBeInTheDocument();
  });

  it("needs a name, an organization, a value and a close date", async () => {
    const calls = mockApi({ "GET /organizations": organizations, "GET /contacts": contacts });
    const { user, onOpenChange } = setup({});
    await user.click(screen.getByRole("button", { name: "Add deal" }));
    expect(await screen.findByText("Enter a name.")).toBeInTheDocument();
    expect(picker("Organization")).toBeInvalid();
    expect(picker("Organization")).toHaveAccessibleDescription("Choose an organization.");
    expect(screen.getByLabelText("Value in US dollars")).toHaveAccessibleDescription(
      "Enter a whole dollar amount from $0 to $100,000,000.",
    );
    expect(screen.getByLabelText("Close date")).toHaveAccessibleDescription("Enter a close date.");
    expect(writes(calls)).toEqual([]);
    expect(onOpenChange).not.toHaveBeenCalled();
  });

  it("fills in the probability when a stage is chosen, and keeps a hand-set one (R3)", async () => {
    const calls = mockApi({
      "GET /organizations": organizations,
      "GET /contacts": contacts,
      "POST /deals": (body: unknown) => ({ ...rebuild, ...(body as object) }),
    });
    const { user } = setup({ defaults: { organizationId: 2 } });
    await choose(user, "Stage", "Negotiation");
    expect(picker("Stage")).toHaveTextContent("Negotiation");
    expect(probability()).toHaveValue("75");
    await user.clear(probability());
    await user.type(probability(), "120");
    await user.type(screen.getByLabelText("Name"), "Retainer");
    await user.type(screen.getByLabelText("Value in US dollars"), "12000");
    await user.type(screen.getByLabelText("Close date"), "2027-01-15");
    await user.click(screen.getByRole("button", { name: "Add deal" }));
    expect(probability()).toHaveAccessibleDescription("Enter a whole percent from 0 to 100.");
    await user.clear(probability());
    await user.type(probability(), "80%");
    await user.click(screen.getByRole("button", { name: "Add deal" }));
    await vi.waitFor(() => expect(writes(calls)).toHaveLength(1));
    expect(writes(calls)[0].body).toMatchObject({
      organization_id: 2,
      main_contact_id: null,
      stage: "negotiation",
      value: 12_000,
      probability: 80,
    });
  });

  it("fills in the deal and sends only what changed", async () => {
    const calls = mockApi({
      "GET /organizations": organizations,
      "GET /contacts": contacts,
      "PATCH /deals/9": (body: unknown) => ({ ...rebuild, ...(body as object) }),
    });
    const { user, onOpenChange } = setup({ deal: rebuild });
    const dialog = screen.getByRole("dialog", { name: "Edit deal" });
    expect(dialog).toHaveAccessibleDescription("Change the details for Website rebuild.");
    expect(screen.getByLabelText("Name")).toHaveValue("Website rebuild");
    await vi.waitFor(() => expect(picker("Main contact")).toHaveTextContent("Dana Reyes"));
    expect(picker("Organization")).toHaveTextContent("Northwind Traders");
    expect(picker("Stage")).toHaveTextContent("Proposal");
    expect(screen.getByLabelText("Value in US dollars")).toHaveValue("48000");
    expect(probability()).toHaveValue("50");
    expect(screen.getByLabelText("Close date")).toHaveValue("2026-12-20");
    await user.clear(screen.getByLabelText("Value in US dollars"));
    await user.type(screen.getByLabelText("Value in US dollars"), "52,500");
    await user.click(screen.getByRole("button", { name: "Save deal" }));
    expect(await screen.findByText("Saved Website rebuild")).toBeInTheDocument();
    expect(onOpenChange).toHaveBeenCalledWith(false);
    expect(writes(calls)).toEqual([{ method: "PATCH", path: "/deals/9", body: { value: 52_500 } }]);
  });

  it("clears the main contact when the organization changes (R11)", async () => {
    const calls = mockApi({
      "GET /organizations": organizations,
      "GET /contacts": contacts,
      "PATCH /deals/9": (body: unknown) => ({ ...rebuild, ...(body as object) }),
    });
    const { user, onOpenChange } = setup({ deal: rebuild });
    await vi.waitFor(() => expect(picker("Main contact")).toHaveTextContent("Dana Reyes"));
    await choose(user, "Organization", "Northwind Traders");
    expect(picker("Main contact")).toHaveTextContent("Dana Reyes");
    await choose(user, "Organization", "Harbor Health");
    expect(picker("Main contact")).toHaveTextContent("No main contact");
    await user.click(screen.getByRole("button", { name: "Save deal" }));
    await vi.waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false));
    expect(writes(calls)).toEqual([
      { method: "PATCH", path: "/deals/9", body: { organization_id: 2, main_contact_id: null } },
    ]);
  });

  it("sends the probability with a stage change, even when it's the same number", async () => {
    const calls = mockApi({
      "GET /organizations": organizations,
      "GET /contacts": contacts,
      "PATCH /deals/9": (body: unknown) => ({ ...rebuild, ...(body as object) }),
    });
    const { user, onOpenChange } = setup({ deal: { ...rebuild, probability: 75 } });
    await choose(user, "Stage", "Negotiation");
    expect(probability()).toHaveValue("75");
    await user.click(screen.getByRole("button", { name: "Save deal" }));
    await vi.waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false));
    expect(writes(calls)).toEqual([
      { method: "PATCH", path: "/deals/9", body: { stage: "negotiation", probability: 75 } },
    ]);
  });

  it("closes without saving when nothing changed", async () => {
    const calls = mockApi({ "GET /organizations": organizations, "GET /contacts": contacts });
    const { user, onOpenChange } = setup({ deal: { ...rebuild, main_contact: null } });
    await vi.waitFor(() => expect(picker("Organization")).toHaveTextContent("Northwind Traders"));
    expect(picker("Main contact")).toHaveTextContent("No main contact");
    await user.click(screen.getByRole("button", { name: "Save deal" }));
    expect(onOpenChange).toHaveBeenCalledWith(false);
    expect(writes(calls)).toEqual([]);
  });

  it("closes on Cancel without saving", async () => {
    const calls = mockApi({ "GET /organizations": organizations, "GET /contacts": contacts });
    const { user, onOpenChange } = setup({ deal: rebuild });
    await user.type(screen.getByLabelText("Name"), " phase 2");
    await user.click(screen.getByRole("button", { name: "Cancel" }));
    expect(onOpenChange).toHaveBeenCalledWith(false);
    expect(writes(calls)).toEqual([]);
  });

  it("shows the server's message on the field it's about and stays open", async () => {
    mockApi({
      "GET /organizations": organizations,
      "GET /contacts": contacts,
      "PATCH /deals/9": Response.json(
        { detail: [{ loc: ["body", "close_date"], msg: "Enter a real date." }] },
        { status: 422 },
      ),
    });
    const { user, onOpenChange } = setup({ deal: rebuild });
    await user.clear(screen.getByLabelText("Close date"));
    await user.type(screen.getByLabelText("Close date"), "2027-02-01");
    await user.click(screen.getByRole("button", { name: "Save deal" }));
    expect(await screen.findByText("Enter a real date.")).toBeInTheDocument();
    expect(screen.getByLabelText("Close date")).toBeInvalid();
    expect(onOpenChange).not.toHaveBeenCalled();
  });

  it("says what failed when the save fails", async () => {
    mockApi({
      "GET /organizations": organizations,
      "GET /contacts": contacts,
      "PATCH /deals/9": Response.json({ detail: "Server error" }, { status: 500 }),
    });
    const { user, onOpenChange } = setup({ deal: rebuild });
    await user.type(screen.getByLabelText("Name"), " phase 2");
    await user.click(screen.getByRole("button", { name: "Save deal" }));
    expect(await screen.findByText("Couldn't save the deal. Try again.")).toBeInTheDocument();
    expect(onOpenChange).not.toHaveBeenCalled();
  });
});
