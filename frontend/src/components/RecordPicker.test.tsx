import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, it } from "vitest";
import { renderApp } from "@/test/render";
import { RecordPicker } from "./RecordPicker";

const options = [
  { id: 1, name: "Northwind Traders" },
  { id: 2, name: "Harbor Health" },
  { id: 3, name: "Harbor Freight Co" },
];

/** A labelled picker that keeps its choice, as a form would. */
function Picker({
  start = null,
  clearLabel,
  disabled,
}: {
  start?: number | null;
  clearLabel?: string;
  disabled?: boolean;
}) {
  const [value, setValue] = useState<number | null>(start);
  return (
    <>
      <label htmlFor="org">Organization</label>
      <RecordPicker
        id="org"
        value={value}
        onChange={setValue}
        options={options}
        placeholder="Choose an organization"
        searchLabel="Search organizations"
        emptyText="No organizations match."
        clearLabel={clearLabel}
        disabled={disabled}
      />
      <output>{value === null ? "none" : `chose ${value}`}</output>
    </>
  );
}

const trigger = () => screen.getByRole("combobox", { name: "Organization" });

describe("RecordPicker", () => {
  it("shows the placeholder until something is chosen", () => {
    renderApp(<Picker />);
    expect(trigger()).toHaveTextContent("Choose an organization");
    expect(trigger()).toHaveAttribute("aria-expanded", "false");
  });

  it("shows the chosen record's name", () => {
    renderApp(<Picker start={2} />);
    expect(trigger()).toHaveTextContent("Harbor Health");
  });

  it("says it's open and points to the list it opened", async () => {
    const user = userEvent.setup();
    renderApp(<Picker />);
    await user.click(trigger());
    const popup = screen.getByRole("dialog", { name: "Search organizations" });
    expect(trigger()).toHaveAttribute("aria-expanded", "true");
    expect(trigger()).toHaveAttribute("aria-controls", popup.id);
    expect(within(popup).getAllByRole("option")).toHaveLength(3);
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(trigger()).toHaveAttribute("aria-expanded", "false");
    expect(trigger()).not.toHaveAttribute("aria-controls");
  });

  it("narrows the list by name and picks one", async () => {
    const user = userEvent.setup();
    renderApp(<Picker />);
    await user.click(trigger());
    await user.type(screen.getByPlaceholderText("Search"), "harbor");
    const popup = screen.getByRole("dialog", { name: "Search organizations" });
    expect(
      within(popup)
        .getAllByRole("option")
        .map((o) => o.textContent),
    ).toEqual(["Harbor Health", "Harbor Freight Co"]);
    await user.click(screen.getByRole("option", { name: "Harbor Freight Co" }));
    expect(screen.getByText("chose 3")).toBeInTheDocument();
    expect(trigger()).toHaveTextContent("Harbor Freight Co");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(trigger()).toHaveAttribute("aria-expanded", "false");
  });

  it("says so when nothing matches", async () => {
    const user = userEvent.setup();
    renderApp(<Picker />);
    await user.click(trigger());
    await user.type(screen.getByPlaceholderText("Search"), "acme");
    expect(screen.getByText("No organizations match.")).toBeInTheDocument();
    expect(screen.queryByRole("option")).not.toBeInTheDocument();
  });

  it("works from the keyboard", async () => {
    const user = userEvent.setup();
    renderApp(<Picker />);
    trigger().focus();
    await user.keyboard("{Enter}");
    expect(screen.getByPlaceholderText("Search")).toHaveFocus();
    await user.keyboard("north{Enter}");
    expect(screen.getByText("chose 1")).toBeInTheDocument();
  });

  it("offers a choice of none when it has one", async () => {
    const user = userEvent.setup();
    renderApp(<Picker start={1} clearLabel="No organization" />);
    await user.click(trigger());
    await user.click(screen.getByRole("option", { name: "No organization" }));
    expect(screen.getByText("none")).toBeInTheDocument();
    expect(trigger()).toHaveTextContent("Choose an organization");
    await user.click(trigger());
    expect(screen.getByRole("option", { name: "No organization" })).toBeInTheDocument();
  });

  it("doesn't open while it's disabled", async () => {
    const user = userEvent.setup();
    renderApp(<Picker disabled />);
    expect(trigger()).toBeDisabled();
    await user.click(trigger());
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });
});
