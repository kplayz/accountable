import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { currentLocation, renderApp } from "@/test/render";
import { Sidebar } from "./Sidebar";

const sections = () => screen.getByRole("navigation", { name: "Sections" });
const section = (name: string) => within(sections()).getByRole("link", { name });
const currentSections = () =>
  within(sections())
    .getAllByRole("link")
    .filter((link) => link.getAttribute("aria-current") === "page")
    .map((link) => link.textContent);

describe("Sidebar", () => {
  it("links to the five sections", () => {
    renderApp(<Sidebar />);
    expect(
      within(sections())
        .getAllByRole("link")
        .map((link) => [link.textContent, link.getAttribute("href")]),
    ).toEqual([
      ["Dashboard", "/"],
      ["Organizations", "/organizations"],
      ["Contacts", "/contacts"],
      ["Deals", "/deals"],
      ["Pipeline", "/pipeline"],
    ]);
  });

  it("marks only the Dashboard as current on the dashboard", () => {
    renderApp(<Sidebar />, { route: "/" });
    expect(currentSections()).toEqual(["Dashboard"]);
  });

  it("keeps a section current on its records' pages", () => {
    renderApp(<Sidebar />, { route: "/contacts/3" });
    expect(currentSections()).toEqual(["Contacts"]);
  });

  it("marks nothing current at an unknown address", () => {
    renderApp(<Sidebar />, { route: "/reports" });
    expect(currentSections()).toEqual([]);
  });

  it("has the Dark mode switch, off by default", () => {
    renderApp(<Sidebar />, { route: "/contacts" });
    const sidebar = screen.getByRole("complementary");
    expect(within(sidebar).getByRole("switch", { name: "Dark mode" })).not.toBeChecked();
  });

  it("goes to a section when its link is clicked", async () => {
    const user = userEvent.setup();
    renderApp(<Sidebar />, { route: "/" });
    await user.click(section("Pipeline"));
    expect(currentLocation()).toBe("/pipeline");
    expect(currentSections()).toEqual(["Pipeline"]);
  });
});
