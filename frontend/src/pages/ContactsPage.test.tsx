import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import type { Contact } from "@/api/types";
import { mockApi, writes } from "@/test/api";
import { contact } from "@/test/records";
import { currentLocation, renderApp } from "@/test/render";
import { ContactsPage } from "./ContactsPage";

const PEOPLE: Contact[] = [
  contact({
    id: 1,
    name: "Priya Shah",
    email: "priya@harbor.example",
    phone: "555-0101",
    job_title: "CFO",
    organization: { id: 2, name: "Harbor Health" },
    status: "customer",
  }),
  contact({
    id: 2,
    name: "Ben Ortiz",
    email: null,
    phone: null,
    job_title: null,
    organization: null,
    status: "lead",
  }),
  contact({ id: 3, name: "Dana Reyes" }),
  contact({
    id: 4,
    name: "Ama Owusu",
    email: "ama@tallis.example",
    job_title: "Plant Manager",
    organization: { id: 5, name: "Tallis Manufacturing" },
    status: "lead",
  }),
];

function setup(route = "/contacts") {
  renderApp(<ContactsPage />, { route });
  return userEvent.setup();
}

const loaded = () => screen.findByRole("table");
const bodyRows = () => within(screen.getByRole("table")).getAllByRole("row").slice(1);
const column = (index: number) =>
  bodyRows().map((row) => within(row).getAllByRole("cell")[index].textContent);
const names = () => column(0);
const rowOf = (name: string) => bodyRows().find((row) => within(row).queryByText(name))!;

describe("ContactsPage", () => {
  it("lists contacts by name, with organization, job title, email, phone and status", async () => {
    mockApi({ "GET /contacts": PEOPLE });
    setup();
    await loaded();
    expect(
      screen
        .getAllByRole("columnheader")
        .slice(0, 6)
        .map((header) => header.textContent),
    ).toEqual(["Name", "Organization", "Job title", "Email", "Phone", "Status"]);
    expect(names()).toEqual(["Ama Owusu", "Ben Ortiz", "Dana Reyes", "Priya Shah"]);
    expect(
      within(rowOf("Dana Reyes"))
        .getAllByRole("cell")
        .slice(0, 6)
        .map((cell) => cell.textContent),
    ).toEqual([
      "Dana Reyes",
      "Northwind Traders",
      "Head of Operations",
      "dana@northwind.example",
      "555-0100",
      "Qualified",
    ]);
    expect(within(rowOf("Ben Ortiz")).getByText("No organization")).toBeInTheDocument();
  });

  it("links each contact and organization to its page, and a row click opens the contact", async () => {
    mockApi({ "GET /contacts": PEOPLE });
    const user = setup();
    await loaded();
    expect(screen.getByRole("link", { name: "Dana Reyes" })).toHaveAttribute("href", "/contacts/3");
    expect(screen.getByRole("link", { name: "Harbor Health" })).toHaveAttribute(
      "href",
      "/organizations/2",
    );
    await user.click(screen.getByText("CFO"));
    expect(currentLocation()).toBe("/contacts/1");
  });

  it("filters by status, with a count on each choice, and keeps the choice in the address", async () => {
    mockApi({ "GET /contacts": PEOPLE });
    const user = setup();
    await loaded();
    const filter = screen.getByRole("group", { name: "Filter by status" });
    expect(
      within(filter)
        .getAllByRole("button")
        .map((b) => b.textContent),
    ).toEqual(["All 4", "Leads 2", "Qualified 1", "Customers 1"]);
    await user.click(within(filter).getByRole("button", { name: "Leads 2" }));
    expect(names()).toEqual(["Ama Owusu", "Ben Ortiz"]);
    expect(currentLocation()).toBe("/contacts?status=lead");
  });

  it("starts with the status filter in the address", async () => {
    mockApi({ "GET /contacts": PEOPLE });
    setup("/contacts?status=customer");
    await loaded();
    expect(names()).toEqual(["Priya Shah"]);
  });

  it("searches every column as you type, and says when nothing matches", async () => {
    mockApi({ "GET /contacts": PEOPLE });
    const user = setup();
    await loaded();
    const search = screen.getByRole("searchbox", { name: "Search contacts" });
    await user.type(search, "harbor");
    expect(names()).toEqual(["Priya Shah"]);
    await user.clear(search);
    await user.type(search, "head of");
    expect(names()).toEqual(["Dana Reyes"]);
    await user.clear(search);
    await user.type(search, "zebra");
    expect(bodyRows()).toEqual([]);
    expect(screen.getByText('No contacts match "zebra".')).toBeInTheDocument();
  });

  it("sorts by status in funnel order, not by the alphabet", async () => {
    mockApi({ "GET /contacts": PEOPLE });
    const user = setup();
    await loaded();
    await user.click(screen.getByRole("button", { name: "Status" }));
    expect(column(5)).toEqual(["Lead", "Lead", "Qualified", "Customer"]);
    await user.click(screen.getByRole("button", { name: "Status" }));
    expect(column(5)).toEqual(["Customer", "Qualified", "Lead", "Lead"]);
  });

  it("shows 50 a page, and a status with fewer shows from its first page", async () => {
    const many = Array.from({ length: 60 }, (_, i) =>
      contact({
        id: i + 1,
        name: `Contact ${String(i + 1).padStart(2, "0")}`,
        status: i < 55 ? "lead" : "customer",
      }),
    );
    mockApi({ "GET /contacts": many });
    const user = setup();
    await loaded();
    const pages = screen.getByRole("navigation", { name: "Pages" });
    expect(pages).toHaveTextContent("1 to 50 of 60");
    await user.click(within(pages).getByRole("button", { name: "Next" }));
    expect(pages).toHaveTextContent("51 to 60 of 60");

    await user.click(screen.getByRole("button", { name: "Customers 5" }));
    expect(names()).toEqual(["Contact 56", "Contact 57", "Contact 58", "Contact 59", "Contact 60"]);
    expect(screen.queryByRole("navigation", { name: "Pages" })).not.toBeInTheDocument();
  });

  it("starts a new contact with the status the filter is showing", async () => {
    mockApi({ "GET /contacts": PEOPLE, "GET /organizations": [] });
    const user = setup();
    await loaded();

    await user.click(screen.getByRole("button", { name: "Add contact" }));
    let dialog = await screen.findByRole("dialog", { name: "Add contact" });
    expect(within(dialog).getByRole("combobox", { name: "Status" })).toHaveTextContent("Lead");
    await user.click(within(dialog).getByRole("button", { name: "Cancel" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());

    await user.click(screen.getByRole("button", { name: "Customers 1" }));
    await user.click(screen.getByRole("button", { name: "Add contact" }));
    dialog = await screen.findByRole("dialog", { name: "Add contact" });
    expect(within(dialog).getByRole("combobox", { name: "Status" })).toHaveTextContent("Customer");
  });

  it("opens a contact's details from Edit", async () => {
    mockApi({
      "GET /contacts": PEOPLE,
      "GET /contacts/3": { ...PEOPLE[2], main_contact_deals: [] },
      "GET /organizations": [],
    });
    const user = setup();
    await loaded();
    await user.click(screen.getByRole("button", { name: "Edit Dana Reyes" }));
    const dialog = await screen.findByRole("dialog", { name: "Edit contact" });
    expect(within(dialog).getByLabelText("Name")).toHaveValue("Dana Reyes");
    await user.click(within(dialog).getByRole("button", { name: "Cancel" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(currentLocation()).toBe("/contacts");
  });

  it("asks before deleting, and the list reloads without the contact", async () => {
    let contacts = PEOPLE;
    const calls = mockApi({
      "GET /contacts": () => contacts,
      "GET /contacts/3/delete-impact": { activities: 2, deals_kept: 0 },
      "DELETE /contacts/3": () => {
        contacts = contacts.filter((c) => c.id !== 3);
      },
    });
    const user = setup();
    await loaded();
    await user.click(screen.getByRole("button", { name: "Delete Dana Reyes" }));
    const dialog = await screen.findByRole("alertdialog", { name: "Delete contact" });
    await within(dialog).findByText(/^Delete Dana Reyes\? The 2 activities/);
    await user.click(within(dialog).getByRole("button", { name: "Delete contact" }));

    await waitFor(() => expect(names()).toEqual(["Ama Owusu", "Ben Ortiz", "Priya Shah"]));
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    expect(writes(calls)).toEqual([{ method: "DELETE", path: "/contacts/3", body: undefined }]);
  });

  it("keeps the contact when the delete is cancelled", async () => {
    const calls = mockApi({
      "GET /contacts": PEOPLE,
      "GET /contacts/3/delete-impact": { activities: 0, deals_kept: 0 },
    });
    const user = setup();
    await loaded();
    await user.click(screen.getByRole("button", { name: "Delete Dana Reyes" }));
    const dialog = await screen.findByRole("alertdialog", { name: "Delete contact" });
    await user.click(within(dialog).getByRole("button", { name: "Cancel" }));
    await waitFor(() => expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument());
    expect(names()).toContain("Dana Reyes");
    expect(writes(calls)).toEqual([]);
  });

  it("says so when there are no contacts yet", async () => {
    mockApi({ "GET /contacts": [] });
    setup();
    expect(await screen.findByText("No contacts yet.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "All 0" })).toBeInTheDocument();
  });

  it("says so when the contacts can't load, and tries again", async () => {
    let failures = 2; // the first try and the automatic retry
    mockApi({
      "GET /contacts": () =>
        failures-- > 0 ? Response.json({ detail: "Server error" }, { status: 500 }) : PEOPLE,
    });
    const user = setup();
    const alert = await screen.findByRole("alert", {}, { timeout: 4000 });
    expect(alert).toHaveTextContent("Couldn't load contacts. Try again.");
    await user.click(within(alert).getByRole("button", { name: "Try again" }));
    expect(await screen.findByRole("link", { name: "Dana Reyes" })).toBeInTheDocument();
  });
});
