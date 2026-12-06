import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { Contact } from "@/api/types";
import { Toaster } from "@/components/ui/sonner";
import { mockApi, writes } from "@/test/api";
import { contact, deal, organization } from "@/test/records";
import { renderApp } from "@/test/render";
import { ContactDialog } from "./ContactDialog";

const northwind = organization({ id: 1, name: "Northwind Traders" });
const harbor = organization({ id: 2, name: "Harbor Health" });
const dana = contact({ id: 3, name: "Dana Reyes", organization: { id: 1, name: northwind.name } });

/** Dana is main contact on two deals at Northwind. */
const danaDetail = {
  ...dana,
  main_contact_deals: [
    deal({ id: 9, organization: { id: 1, name: northwind.name } }),
    deal({ id: 10, name: "IT support retainer", organization: { id: 1, name: northwind.name } }),
  ],
};

function setup(props: {
  contact?: Contact;
  defaults?: Parameters<typeof ContactDialog>[0]["defaults"];
}) {
  const onOpenChange = vi.fn();
  renderApp(
    <>
      <ContactDialog open onOpenChange={onOpenChange} {...props} />
      <Toaster />
    </>,
  );
  // No pause between keystrokes. user-event waits a setTimeout(0) after each one by default, and
  // on Windows that takes a 15ms timer tick, so typing a long name took most of a second (Q11).
  // Every key event is still sent, in order.
  return { onOpenChange, user: userEvent.setup({ delay: null }) };
}

const organizationPicker = () => screen.getByRole("combobox", { name: "Organization" });
const statusSelect = () => screen.getByRole("combobox", { name: "Status" });

describe("ContactDialog", () => {
  it("starts on the name field, as a lead with no organization", async () => {
    mockApi({ "GET /organizations": [northwind, harbor] });
    setup({});
    const dialog = screen.getByRole("dialog", { name: "Add contact" });
    expect(dialog).toHaveAccessibleDescription("Leave the organization empty for a freelancer.");
    await vi.waitFor(() => expect(screen.getByLabelText("Name")).toHaveFocus());
    expect(organizationPicker()).toHaveTextContent("No organization");
    expect(statusSelect()).toHaveTextContent("Lead");
  });

  it("adds a contact at the organization and status it was opened with", async () => {
    const calls = mockApi({
      "GET /organizations": [northwind, harbor],
      "POST /contacts": (body: unknown) => ({ ...danaDetail, ...(body as object) }),
    });
    const { user, onOpenChange } = setup({ defaults: { organizationId: 1, status: "qualified" } });
    await vi.waitFor(() => expect(organizationPicker()).toHaveTextContent("Northwind Traders"));
    expect(statusSelect()).toHaveTextContent("Qualified");
    await user.type(screen.getByLabelText("Name"), " Dana Reyes ");
    await user.type(screen.getByLabelText("Email"), "dana@northwind.example");
    await user.click(screen.getByRole("button", { name: "Add contact" }));
    expect(await screen.findByText("Added Dana Reyes")).toBeInTheDocument();
    expect(onOpenChange).toHaveBeenCalledWith(false);
    expect(writes(calls)).toEqual([
      {
        method: "POST",
        path: "/contacts",
        body: {
          name: "Dana Reyes",
          email: "dana@northwind.example",
          phone: null,
          job_title: null,
          organization_id: 1,
          status: "qualified",
        },
      },
    ]);
  });

  it("adds a freelancer with no organization", async () => {
    const calls = mockApi({
      "GET /organizations": [northwind, harbor],
      "POST /contacts": (body: unknown) => ({ ...dana, ...(body as object) }),
    });
    const { user, onOpenChange } = setup({ defaults: { organizationId: null } });
    await user.type(screen.getByLabelText("Name"), "Sam Ortiz");
    await user.type(screen.getByLabelText("Phone"), "555-0199");
    await user.type(screen.getByLabelText("Job title"), "Designer");
    await user.click(screen.getByRole("button", { name: "Add contact" }));
    await vi.waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false));
    expect(writes(calls)[0].body).toEqual({
      name: "Sam Ortiz",
      email: null,
      phone: "555-0199",
      job_title: "Designer",
      organization_id: null,
      status: "lead",
    });
  });

  it("needs a name and an email that looks like one", async () => {
    const calls = mockApi({ "GET /organizations": [] });
    const { user } = setup({});
    await user.type(screen.getByLabelText("Email"), "dana");
    await user.click(screen.getByRole("button", { name: "Add contact" }));
    expect(await screen.findByText("Enter a name.")).toBeInTheDocument();
    expect(screen.getByLabelText("Email")).toHaveAccessibleDescription(
      "Enter an email address like dana@example.com.",
    );
    expect(writes(calls)).toEqual([]);
  });

  it("chooses the organization from a searchable list", async () => {
    const calls = mockApi({
      "GET /organizations": [northwind, harbor],
      "POST /contacts": (body: unknown) => ({ ...dana, ...(body as object) }),
    });
    const { user } = setup({});
    await user.type(screen.getByLabelText("Name"), "Dana Reyes");
    await user.click(organizationPicker());
    await user.type(screen.getByPlaceholderText("Search"), "harb");
    expect(screen.queryByRole("option", { name: "Northwind Traders" })).not.toBeInTheDocument();
    await user.click(screen.getByRole("option", { name: "Harbor Health" }));
    expect(organizationPicker()).toHaveTextContent("Harbor Health");
    await user.click(screen.getByRole("button", { name: "Add contact" }));
    await vi.waitFor(() => expect(writes(calls)).toHaveLength(1));
    expect(writes(calls)[0].body).toMatchObject({ organization_id: 2 });
  });

  it("fills in the contact and sends only what changed", async () => {
    const calls = mockApi({
      "GET /organizations": [northwind, harbor],
      "GET /contacts/3": danaDetail,
      "PATCH /contacts/3": (body: unknown) => ({ ...danaDetail, ...(body as object) }),
    });
    const { user, onOpenChange } = setup({ contact: dana });
    const dialog = screen.getByRole("dialog", { name: "Edit contact" });
    expect(dialog).toHaveAccessibleDescription("Change the details for Dana Reyes.");
    expect(screen.getByLabelText("Name")).toHaveValue("Dana Reyes");
    expect(screen.getByLabelText("Email")).toHaveValue("dana@northwind.example");
    expect(screen.getByLabelText("Phone")).toHaveValue("555-0100");
    expect(screen.getByLabelText("Job title")).toHaveValue("Head of Operations");
    await vi.waitFor(() => expect(organizationPicker()).toHaveTextContent("Northwind Traders"));
    await user.click(statusSelect());
    await user.click(await screen.findByRole("option", { name: "Customer" }));
    expect(statusSelect()).toHaveTextContent("Customer");
    await user.click(screen.getByRole("button", { name: "Save contact" }));
    expect(await screen.findByText("Saved Dana Reyes")).toBeInTheDocument();
    expect(onOpenChange).toHaveBeenCalledWith(false);
    expect(writes(calls)).toEqual([
      { method: "PATCH", path: "/contacts/3", body: { status: "customer" } },
    ]);
  });

  it("warns before a move takes the contact off their deals (R12)", async () => {
    const calls = mockApi({
      "GET /organizations": [northwind, harbor],
      "GET /contacts/3": danaDetail,
      "PATCH /contacts/3": (body: unknown) => ({ ...danaDetail, ...(body as object) }),
    });
    const { user, onOpenChange } = setup({ contact: dana });
    await screen.findByRole("combobox", { name: "Organization" });
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
    await user.click(organizationPicker());
    await user.click(await screen.findByRole("option", { name: "Harbor Health" }));
    expect(await screen.findByRole("status")).toHaveTextContent(
      "Dana Reyes will be removed as main contact from 2 deals at Northwind Traders.",
    );
    await user.click(screen.getByRole("button", { name: "Save contact" }));
    await vi.waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false));
    expect(writes(calls)).toEqual([
      { method: "PATCH", path: "/contacts/3", body: { organization_id: 2 } },
    ]);
  });

  it("warns when the contact is left with no organization, and not once moved back", async () => {
    mockApi({
      "GET /organizations": [northwind, harbor],
      "GET /contacts/3": danaDetail,
    });
    const { user } = setup({ contact: dana });
    await screen.findByRole("combobox", { name: "Organization" });
    await user.click(organizationPicker());
    await user.click(await screen.findByRole("option", { name: "No organization" }));
    expect(organizationPicker()).toHaveTextContent("No organization");
    expect(await screen.findByRole("status")).toHaveTextContent(
      "Dana Reyes will be removed as main contact from 2 deals at Northwind Traders.",
    );
    await user.click(organizationPicker());
    await user.click(await screen.findByRole("option", { name: "Northwind Traders" }));
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
  });

  it("closes without saving when nothing changed", async () => {
    const calls = mockApi({ "GET /organizations": [northwind], "GET /contacts/3": danaDetail });
    const { user, onOpenChange } = setup({
      contact: contact({ email: null, phone: null, job_title: null, organization: null }),
    });
    expect(screen.getByLabelText("Email")).toHaveValue("");
    await user.click(screen.getByRole("button", { name: "Save contact" }));
    expect(onOpenChange).toHaveBeenCalledWith(false);
    expect(writes(calls)).toEqual([]);
  });

  it("closes on Cancel without saving", async () => {
    const calls = mockApi({ "GET /organizations": [] });
    const { user, onOpenChange } = setup({});
    await user.type(screen.getByLabelText("Name"), "Dana Reyes");
    await user.click(screen.getByRole("button", { name: "Cancel" }));
    expect(onOpenChange).toHaveBeenCalledWith(false);
    expect(writes(calls)).toEqual([]);
  });

  it("says what failed when the save fails", async () => {
    mockApi({
      "GET /organizations": [],
      "POST /contacts": Response.json({ detail: "Server error" }, { status: 500 }),
    });
    const { user, onOpenChange } = setup({});
    await user.type(screen.getByLabelText("Name"), "Dana Reyes");
    await user.click(screen.getByRole("button", { name: "Add contact" }));
    expect(await screen.findByText("Couldn't save the contact. Try again.")).toBeInTheDocument();
    expect(onOpenChange).not.toHaveBeenCalled();
  });
});
