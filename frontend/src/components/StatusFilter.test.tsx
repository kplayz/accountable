import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import type { Status } from "@/lib/stages";
import { currentLocation, renderApp } from "@/test/render";
import { StatusFilter } from "./StatusFilter";

const contacts = (["lead", "lead", "lead", "qualified", "qualified", "customer"] as Status[]).map(
  (status) => ({ status }),
);

describe("StatusFilter", () => {
  it("shows the count on each choice", () => {
    renderApp(<StatusFilter contacts={contacts} />, { route: "/contacts" });
    expect(screen.getByRole("button", { name: "All 6" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("button", { name: "Leads 3" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Qualified 2" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Customers 1" })).toBeInTheDocument();
  });

  it("keeps the choice in ?status=", async () => {
    const user = userEvent.setup();
    renderApp(<StatusFilter contacts={contacts} />, { route: "/contacts" });
    await user.click(screen.getByRole("button", { name: "Customers 1" }));
    expect(currentLocation()).toBe("/contacts?status=customer");
    expect(screen.getByRole("button", { name: "Customers 1" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    await user.click(screen.getByRole("button", { name: "All 6" }));
    expect(currentLocation()).toBe("/contacts");
  });

  it("reads the choice from the address", () => {
    renderApp(<StatusFilter contacts={contacts} />, { route: "/contacts?status=qualified" });
    expect(screen.getByRole("button", { name: "Qualified 2" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(screen.getByRole("button", { name: "All 6" })).toHaveAttribute("aria-pressed", "false");
  });

  it("treats an unknown status as All", () => {
    renderApp(<StatusFilter contacts={contacts} />, { route: "/contacts?status=vip" });
    expect(screen.getByRole("button", { name: "All 6" })).toHaveAttribute("aria-pressed", "true");
  });
});
