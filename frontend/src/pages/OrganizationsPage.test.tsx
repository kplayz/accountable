import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import type { Organization } from "@/api/types";
import { mockApi, writes } from "@/test/api";
import { organization } from "@/test/records";
import { currentLocation, renderApp } from "@/test/render";
import { OrganizationsPage } from "./OrganizationsPage";

const ORGANIZATIONS: Organization[] = [
  organization({
    id: 1,
    name: "Northwind Traders",
    website: "https://northwind.example",
    contact_count: 9,
    open_deal_count: 2,
  }),
  organization({
    id: 2,
    name: "Harbor Health",
    website: null,
    industry: null,
    contact_count: 12,
    open_deal_count: 0,
  }),
  organization({
    id: 3,
    name: "Brightline Logistics",
    website: "https://brightline.example/",
    industry: "Logistics",
    contact_count: 3,
    open_deal_count: 1,
  }),
];

function setup() {
  renderApp(<OrganizationsPage />, { route: "/organizations" });
  return userEvent.setup();
}

const loaded = () => screen.findByRole("table");
const bodyRows = () => within(screen.getByRole("table")).getAllByRole("row").slice(1);
const column = (index: number) =>
  bodyRows().map((row) => within(row).getAllByRole("cell")[index].textContent);
const names = () => column(0);

describe("OrganizationsPage", () => {
  it("lists organizations by name, with industry, website and their counts", async () => {
    mockApi({ "GET /organizations": ORGANIZATIONS });
    setup();
    await loaded();
    expect(
      screen
        .getAllByRole("columnheader")
        .slice(0, 5)
        .map((header) => header.textContent),
    ).toEqual(["Name", "Industry", "Website", "Contacts", "Open deals"]);
    expect(names()).toEqual(["Brightline Logistics", "Harbor Health", "Northwind Traders"]);
    expect(
      bodyRows().map((row) =>
        within(row)
          .getAllByRole("cell")
          .slice(0, 5)
          .map((cell) => cell.textContent),
      ),
    ).toEqual([
      ["Brightline Logistics", "Logistics", "brightline.example", "3", "1"],
      ["Harbor Health", "", "", "12", "0"],
      ["Northwind Traders", "Retail", "northwind.example", "9", "2"],
    ]);
  });

  it("shows websites without https:// and opens them in a new tab", async () => {
    mockApi({ "GET /organizations": ORGANIZATIONS });
    setup();
    await loaded();
    const website = screen.getByRole("link", { name: "northwind.example" });
    expect(website).toHaveAttribute("href", "https://northwind.example");
    expect(website).toHaveAttribute("target", "_blank");
  });

  it("links each organization to its page, and a row click opens it", async () => {
    mockApi({ "GET /organizations": ORGANIZATIONS });
    const user = setup();
    await loaded();
    expect(screen.getByRole("link", { name: "Northwind Traders" })).toHaveAttribute(
      "href",
      "/organizations/1",
    );
    await user.click(screen.getByText("12"));
    expect(currentLocation()).toBe("/organizations/2");
  });

  it("sorts by any heading, the counts as numbers", async () => {
    mockApi({ "GET /organizations": ORGANIZATIONS });
    const user = setup();
    await loaded();
    await user.click(screen.getByRole("button", { name: "Industry" }));
    expect(column(1)).toEqual(["", "Logistics", "Retail"]);
    await user.click(screen.getByRole("button", { name: "Contacts" }));
    expect(column(3)).toEqual(["3", "9", "12"]);
    await user.click(screen.getByRole("button", { name: "Contacts" }));
    expect(column(3)).toEqual(["12", "9", "3"]);
    await user.click(screen.getByRole("button", { name: "Open deals" }));
    expect(column(4)).toEqual(["0", "1", "2"]);
  });

  it("searches every column shown, the website included", async () => {
    mockApi({ "GET /organizations": ORGANIZATIONS });
    const user = setup();
    await loaded();
    const search = screen.getByRole("searchbox", { name: "Search organizations" });
    await user.type(search, "retail");
    expect(names()).toEqual(["Northwind Traders"]);
    await user.clear(search);
    await user.type(search, "brightline.example");
    expect(names()).toEqual(["Brightline Logistics"]);
    await user.clear(search);
    await user.type(search, "acme");
    expect(screen.getByText('No organizations match "acme".')).toBeInTheDocument();
  });

  it("opens the organization dialog from Add organization", async () => {
    mockApi({ "GET /organizations": ORGANIZATIONS });
    const user = setup();
    await loaded();
    await user.click(screen.getByRole("button", { name: "Add organization" }));
    const dialog = await screen.findByRole("dialog", { name: "Add organization" });
    expect(within(dialog).getByLabelText("Name")).toHaveValue("");
    await user.click(within(dialog).getByRole("button", { name: "Cancel" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  });

  it("opens an organization's details from Edit", async () => {
    mockApi({ "GET /organizations": ORGANIZATIONS });
    const user = setup();
    await loaded();
    await user.click(screen.getByRole("button", { name: "Edit Harbor Health" }));
    const dialog = await screen.findByRole("dialog", { name: "Edit organization" });
    expect(within(dialog).getByLabelText("Name")).toHaveValue("Harbor Health");
    await user.click(within(dialog).getByRole("button", { name: "Cancel" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(currentLocation()).toBe("/organizations");
  });

  it("asks before deleting, and the list reloads without the organization", async () => {
    let organizations = ORGANIZATIONS;
    const calls = mockApi({
      "GET /organizations": () => organizations,
      "GET /organizations/2/delete-impact": { deals: 0, activities: 0, contacts_kept: 12 },
      "DELETE /organizations/2": () => {
        organizations = organizations.filter((o) => o.id !== 2);
      },
    });
    const user = setup();
    await loaded();
    await user.click(screen.getByRole("button", { name: "Delete Harbor Health" }));
    const dialog = await screen.findByRole("alertdialog", { name: "Delete organization" });
    await within(dialog).findByText(/^Delete Harbor Health\? Its 12 contacts are kept/);
    await user.click(within(dialog).getByRole("button", { name: "Delete organization" }));

    await waitFor(() => expect(names()).toEqual(["Brightline Logistics", "Northwind Traders"]));
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    expect(writes(calls)).toEqual([
      { method: "DELETE", path: "/organizations/2", body: undefined },
    ]);
  });

  it("keeps the organization when the delete is cancelled", async () => {
    const calls = mockApi({
      "GET /organizations": ORGANIZATIONS,
      "GET /organizations/2/delete-impact": { deals: 0, activities: 0, contacts_kept: 0 },
    });
    const user = setup();
    await loaded();
    await user.click(screen.getByRole("button", { name: "Delete Harbor Health" }));
    const dialog = await screen.findByRole("alertdialog", { name: "Delete organization" });
    await user.click(within(dialog).getByRole("button", { name: "Cancel" }));
    await waitFor(() => expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument());
    expect(names()).toContain("Harbor Health");
    expect(writes(calls)).toEqual([]);
  });

  it("says so when there are no organizations yet", async () => {
    mockApi({ "GET /organizations": [] });
    setup();
    expect(await screen.findByText("No organizations yet.")).toBeInTheDocument();
  });

  it("says so when the organizations can't load, and tries again", async () => {
    let failures = 2; // the first try and the automatic retry
    mockApi({
      "GET /organizations": () =>
        failures-- > 0 ? Response.json({ detail: "Server error" }, { status: 500 }) : ORGANIZATIONS,
    });
    const user = setup();
    const alert = await screen.findByRole("alert", {}, { timeout: 4000 });
    expect(alert).toHaveTextContent("Couldn't load organizations. Try again.");
    await user.click(within(alert).getByRole("button", { name: "Try again" }));
    expect(await screen.findByRole("link", { name: "Harbor Health" })).toBeInTheDocument();
  });
});
