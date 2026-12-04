import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { Money } from "@/components/Money";
import { RecordLink } from "@/components/RecordLink";
import { currentLocation, renderApp } from "@/test/render";
import { type Column, DataTable } from "./DataTable";

type Row = { id: number; name: string; organization: string; value: number };

const ORGS = ["Harbor Health", "Tallis Manufacturing", "Brightline Logistics"];
const ROWS: Row[] = Array.from({ length: 120 }, (_, i) => ({
  id: i + 1,
  name: `Deal ${String(i + 1).padStart(3, "0")}`,
  organization: ORGS[i % 3],
  value: ((i * 37) % 120) * 1_000,
}));

const COLUMNS: Column<Row>[] = [
  {
    id: "name",
    header: "Name",
    text: (r) => r.name,
    cell: (r) => <RecordLink kind="deal" record={r} />,
  },
  { id: "organization", header: "Organization", text: (r) => r.organization },
  {
    id: "value",
    header: "Value",
    text: (r) => String(r.value),
    sortValue: (r) => r.value,
    cell: (r) => <Money value={r.value} />,
    numeric: true,
  },
];

function setup(rows: Row[] = ROWS) {
  const onEdit = vi.fn();
  const onDelete = vi.fn();
  renderApp(
    <DataTable
      rows={rows}
      columns={COLUMNS}
      initialSort={{ id: "name" }}
      noun="deals"
      rowHref={(r) => `/deals/${r.id}`}
      rowName={(r) => r.name}
      onEdit={onEdit}
      onDelete={onDelete}
    />,
    { route: "/deals" },
  );
  return { onEdit, onDelete, user: userEvent.setup() };
}

const bodyRows = () => within(screen.getByRole("table")).getAllByRole("row").slice(1);
const firstName = () => within(bodyRows()[0]).getAllByRole("cell")[0].textContent;

describe("DataTable", () => {
  it("starts sorted by the given column", () => {
    setup();
    expect(firstName()).toBe("Deal 001");
    expect(screen.getByRole("columnheader", { name: /Name/ })).toHaveAttribute(
      "aria-sort",
      "ascending",
    );
  });

  it("sorts on a heading click, and reverses on a second click", async () => {
    const { user } = setup();
    await user.click(screen.getByRole("button", { name: "Value" }));
    expect(within(bodyRows()[0]).getAllByRole("cell")[2]).toHaveTextContent("$0");
    await user.click(screen.getByRole("button", { name: "Value" }));
    expect(within(bodyRows()[0]).getAllByRole("cell")[2]).toHaveTextContent("$119,000");
    expect(screen.getByRole("columnheader", { name: /Value/ })).toHaveAttribute(
      "aria-sort",
      "descending",
    );

    await user.click(screen.getByRole("button", { name: "Name" }));
    expect(firstName()).toBe("Deal 001");
    await user.click(screen.getByRole("button", { name: "Name" }));
    expect(firstName()).toBe("Deal 120");
  });

  it("shows 50 rows a page, with page controls", async () => {
    const { user } = setup();
    expect(bodyRows()).toHaveLength(50);
    const pages = screen.getByRole("navigation", { name: "Pages" });
    expect(pages).toHaveTextContent("1 to 50 of 120");
    expect(within(pages).getByRole("button", { name: "Previous" })).toBeDisabled();

    await user.click(within(pages).getByRole("button", { name: "Next" }));
    expect(pages).toHaveTextContent("51 to 100 of 120");
    expect(firstName()).toBe("Deal 051");
    await user.click(within(pages).getByRole("button", { name: "Next" }));
    expect(bodyRows()).toHaveLength(20);
    expect(within(pages).getByRole("button", { name: "Next" })).toBeDisabled();

    await user.click(within(pages).getByRole("button", { name: "Previous" }));
    expect(pages).toHaveTextContent("51 to 100 of 120");
    expect(firstName()).toBe("Deal 051");
  });

  it("hides the page controls when everything fits on one page", () => {
    setup(ROWS.slice(0, 50));
    expect(screen.queryByRole("navigation", { name: "Pages" })).not.toBeInTheDocument();
  });

  it("filters as you type, in any column, and goes back to page 1", async () => {
    const { user } = setup();
    await user.click(screen.getByRole("button", { name: "Next" }));
    expect(firstName()).toBe("Deal 051");

    await user.type(screen.getByRole("searchbox", { name: "Search deals" }), "TALLIS");
    expect(bodyRows()).toHaveLength(40);
    expect(firstName()).toBe("Deal 002");
    expect(screen.queryByRole("navigation", { name: "Pages" })).not.toBeInTheDocument();
  });

  it("says so when nothing matches", async () => {
    const { user } = setup();
    await user.type(screen.getByRole("searchbox", { name: "Search deals" }), "acme");
    expect(bodyRows()).toHaveLength(0);
    expect(screen.getByText('No deals match "acme".')).toBeInTheDocument();
  });

  it("opens the record from a row click, and the name is a real link", async () => {
    const { user } = setup();
    expect(screen.getByRole("link", { name: "Deal 001" })).toHaveAttribute("href", "/deals/1");
    await user.click(within(bodyRows()[1]).getByText("Tallis Manufacturing"));
    expect(currentLocation()).toBe("/deals/2");
  });

  it("runs Edit and Delete without opening the record", async () => {
    const { user, onEdit, onDelete } = setup();
    await user.click(screen.getByRole("button", { name: "Edit Deal 003" }));
    expect(onEdit).toHaveBeenCalledWith(ROWS[2]);
    await user.click(screen.getByRole("button", { name: "Delete Deal 003" }));
    expect(onDelete).toHaveBeenCalledWith(ROWS[2]);
    expect(currentLocation()).toBe("/deals");
  });
});
