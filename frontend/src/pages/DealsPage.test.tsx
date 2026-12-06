import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { queryClient } from "@/api/client";
import type { Deal } from "@/api/types";
import { me, mockApi, writes } from "@/test/api";
import { deal } from "@/test/records";
import { currentLocation, renderApp } from "@/test/render";
import { DealsPage } from "./DealsPage";

// Close dates far in the past or future, so which deals are late doesn't depend on today.
const DEALS: Deal[] = [
  deal({
    id: 1,
    name: "Website rebuild",
    stage: "proposal",
    value: 48_000,
    probability: 50,
    close_date: "2099-03-01",
  }),
  deal({
    id: 2,
    name: "Clinic scheduling",
    organization: { id: 2, name: "Harbor Health" },
    main_contact: null,
    stage: "new",
    value: 9_500,
    probability: 10,
    close_date: "2099-01-15",
  }),
  deal({
    id: 3,
    name: "Warehouse audit",
    organization: { id: 5, name: "Tallis Manufacturing" },
    main_contact: { id: 7, name: "Ama Owusu" },
    stage: "negotiation",
    value: 120_000,
    probability: 75,
    close_date: "2020-06-30",
  }),
  deal({
    id: 4,
    name: "Fleet tracking",
    organization: { id: 6, name: "Brightline Logistics" },
    main_contact: { id: 8, name: "Sam Lee" },
    stage: "won",
    value: 30_000,
    probability: 100,
    close_date: "2020-05-01",
  }),
];

function setup() {
  renderApp(<DealsPage />, { route: "/deals" });
  return userEvent.setup();
}

const loaded = () => screen.findByRole("table");
const bodyRows = () => within(screen.getByRole("table")).getAllByRole("row").slice(1);
const column = (index: number) =>
  bodyRows().map((row) => within(row).getAllByRole("cell")[index].textContent);
const names = () => column(0);
const rowOf = (name: string) => bodyRows().find((row) => within(row).queryByText(name))!;

afterEach(() => vi.useRealTimers());

describe("DealsPage", () => {
  it("lists deals with their columns, the soonest close date first", async () => {
    mockApi({ "GET /deals": DEALS });
    setup();
    await loaded();
    expect(
      screen
        .getAllByRole("columnheader")
        .slice(0, 7)
        .map((header) => header.textContent),
    ).toEqual([
      "Name",
      "Organization",
      "Main contact",
      "Stage",
      "Value",
      "Probability",
      "Close date",
    ]);
    expect(screen.getByRole("columnheader", { name: /Close date/ })).toHaveAttribute(
      "aria-sort",
      "ascending",
    );
    expect(names()).toEqual([
      "Fleet tracking",
      "Warehouse audit",
      "Clinic scheduling",
      "Website rebuild",
    ]);
    expect(
      within(rowOf("Website rebuild"))
        .getAllByRole("cell")
        .slice(0, 7)
        .map((cell) => cell.textContent),
    ).toEqual([
      "Website rebuild",
      "Northwind Traders",
      "Dana Reyes",
      "Proposal",
      "$48,000",
      "50%",
      "Mar 1, 2099",
    ]);
  });

  it("labels an open deal past its close date as late, but not a closed one", async () => {
    mockApi({ "GET /deals": DEALS });
    setup();
    await loaded();
    expect(within(rowOf("Warehouse audit")).getByText("Late")).toBeInTheDocument();
    expect(within(rowOf("Fleet tracking")).queryByText("Late")).not.toBeInTheDocument();
    expect(within(rowOf("Website rebuild")).queryByText("Late")).not.toBeInTheDocument();
  });

  it("counts late from /api/me's today, not the browser's date (R24)", async () => {
    vi.setSystemTime(new Date(2026, 11, 4, 10, 0));
    const dueToday = deal({ id: 5, name: "Kiosk pilot", close_date: "2026-12-03" });
    mockApi({ "GET /deals": [dueToday] });
    setup();
    await loaded();
    expect(within(rowOf("Kiosk pilot")).queryByText("Late")).not.toBeInTheDocument();

    mockApi({ "GET /me": { ...me, today: "2026-12-04" }, "GET /deals": [dueToday] });
    await queryClient.refetchQueries({ queryKey: ["me"] });
    expect(await within(rowOf("Kiosk pilot")).findByText("Late")).toBeInTheDocument();
  });

  it("links each deal, organization and main contact to its page", async () => {
    mockApi({ "GET /deals": DEALS });
    const user = setup();
    await loaded();
    expect(screen.getByRole("link", { name: "Clinic scheduling" })).toHaveAttribute(
      "href",
      "/deals/2",
    );
    expect(screen.getByRole("link", { name: "Harbor Health" })).toHaveAttribute(
      "href",
      "/organizations/2",
    );
    expect(screen.getByRole("link", { name: "Ama Owusu" })).toHaveAttribute("href", "/contacts/7");
    expect(within(rowOf("Clinic scheduling")).getAllByRole("link")).toHaveLength(2);

    await user.click(screen.getByText("$9,500"));
    expect(currentLocation()).toBe("/deals/2");
  });

  it("sorts stages in pipeline order, and value and probability as numbers", async () => {
    mockApi({ "GET /deals": DEALS });
    const user = setup();
    await loaded();
    await user.click(screen.getByRole("button", { name: "Stage" }));
    expect(column(3)).toEqual(["New", "Proposal", "Negotiation", "Won"]);
    await user.click(screen.getByRole("button", { name: "Value" }));
    expect(column(4)).toEqual(["$9,500", "$30,000", "$48,000", "$120,000"]);
    await user.click(screen.getByRole("button", { name: "Probability" }));
    expect(column(5)).toEqual(["10%", "50%", "75%", "100%"]);
    await user.click(screen.getByRole("button", { name: "Probability" }));
    expect(column(5)).toEqual(["100%", "75%", "50%", "10%"]);
  });

  it("searches every column shown, the stage included", async () => {
    mockApi({ "GET /deals": DEALS });
    const user = setup();
    await loaded();
    const search = screen.getByRole("searchbox", { name: "Search deals" });
    await user.type(search, "negotiation");
    expect(names()).toEqual(["Warehouse audit"]);
    await user.clear(search);
    await user.type(search, "sam lee");
    expect(names()).toEqual(["Fleet tracking"]);
    await user.clear(search);
    await user.type(search, "acme");
    expect(screen.getByText('No deals match "acme".')).toBeInTheDocument();
  });

  it("opens the deal dialog from Add deal", async () => {
    mockApi({ "GET /deals": DEALS, "GET /organizations": [], "GET /contacts": [] });
    const user = setup();
    await loaded();
    await user.click(screen.getByRole("button", { name: "Add deal" }));
    const dialog = await screen.findByRole("dialog", { name: "Add deal" });
    expect(within(dialog).getByLabelText("Name")).toHaveValue("");
    await user.click(within(dialog).getByRole("button", { name: "Cancel" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  });

  it("opens a deal's details from Edit", async () => {
    mockApi({ "GET /deals": DEALS, "GET /organizations": [], "GET /contacts": [] });
    const user = setup();
    await loaded();
    await user.click(screen.getByRole("button", { name: "Edit Website rebuild" }));
    const dialog = await screen.findByRole("dialog", { name: "Edit deal" });
    expect(within(dialog).getByLabelText("Name")).toHaveValue("Website rebuild");
    await user.click(within(dialog).getByRole("button", { name: "Cancel" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(currentLocation()).toBe("/deals");
  });

  it("asks before deleting, and the list reloads without the deal", async () => {
    let deals = DEALS;
    const calls = mockApi({
      "GET /deals": () => deals,
      "GET /deals/3/delete-impact": { activities: 4 },
      "DELETE /deals/3": () => {
        deals = deals.filter((d) => d.id !== 3);
      },
    });
    const user = setup();
    await loaded();
    await user.click(screen.getByRole("button", { name: "Delete Warehouse audit" }));
    const dialog = await screen.findByRole("alertdialog", { name: "Delete deal" });
    await within(dialog).findByText(/^Delete Warehouse audit\? The 4 activities/);
    await user.click(within(dialog).getByRole("button", { name: "Delete deal" }));

    await waitFor(() =>
      expect(names()).toEqual(["Fleet tracking", "Clinic scheduling", "Website rebuild"]),
    );
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    expect(writes(calls)).toEqual([{ method: "DELETE", path: "/deals/3", body: undefined }]);
  });

  it("keeps the deal when the delete is cancelled", async () => {
    const calls = mockApi({ "GET /deals": DEALS, "GET /deals/3/delete-impact": { activities: 0 } });
    const user = setup();
    await loaded();
    await user.click(screen.getByRole("button", { name: "Delete Warehouse audit" }));
    const dialog = await screen.findByRole("alertdialog", { name: "Delete deal" });
    await user.click(within(dialog).getByRole("button", { name: "Cancel" }));
    await waitFor(() => expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument());
    expect(names()).toContain("Warehouse audit");
    expect(writes(calls)).toEqual([]);
  });

  it("says so when there are no deals yet", async () => {
    mockApi({ "GET /deals": [] });
    setup();
    expect(await screen.findByText("No deals yet.")).toBeInTheDocument();
  });

  it("says so when the deals can't load, and tries again", async () => {
    let failures = 2; // the first try and the automatic retry
    mockApi({
      "GET /deals": () =>
        failures-- > 0 ? Response.json({ detail: "Server error" }, { status: 500 }) : DEALS,
    });
    const user = setup();
    const alert = await screen.findByRole("alert", {}, { timeout: 4000 });
    expect(alert).toHaveTextContent("Couldn't load deals. Try again.");
    await user.click(within(alert).getByRole("button", { name: "Try again" }));
    expect(await screen.findByRole("link", { name: "Website rebuild" })).toBeInTheDocument();
  });
});
