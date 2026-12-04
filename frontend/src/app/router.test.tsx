import { QueryClientProvider } from "@tanstack/react-query";
import { render, screen, within } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router";
import { describe, expect, it } from "vitest";
import { queryClient } from "@/api/client";
import { routerFlushSync } from "@/lib/flushSync";
import { mockApi } from "@/test/api";
import { contact, deal, organization } from "@/test/records";
import { routes } from "./router";

/** The app's own routes, at the given address. */
function renderAt(address: string) {
  const router = createMemoryRouter(routes, { initialEntries: [address] });
  render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} flushSync={routerFlushSync} />
    </QueryClientProvider>,
  );
}

const pageTitle = (name: string) => screen.findByRole("heading", { level: 1, name });
const darkModeSwitch = () =>
  within(screen.getByRole("complementary")).getByRole("switch", { name: "Dark mode" });

describe("router", () => {
  it.each([
    ["/", "Dashboard"],
    ["/organizations", "Organizations"],
    ["/contacts", "Contacts"],
    ["/deals", "Deals"],
    ["/pipeline", "Pipeline"],
  ])("shows %s as the %s page, with the Dark mode switch", async (address, title) => {
    mockApi({ "GET /organizations": [], "GET /contacts": [], "GET /deals": [] });
    renderAt(address);
    expect(await pageTitle(title)).toBeInTheDocument();
    expect(darkModeSwitch()).toBeInTheDocument();
  });

  it("opens an organization's page from its address", async () => {
    mockApi({
      "GET /organizations/1": { ...organization(), contacts: [], deals: [] },
      "GET /organizations/1/timeline": [],
    });
    renderAt("/organizations/1");
    expect(await pageTitle("Northwind Traders")).toBeInTheDocument();
  });

  it("opens a contact's page from its address", async () => {
    mockApi({
      "GET /contacts/3": { ...contact(), main_contact_deals: [] },
      "GET /contacts/3/timeline": [],
    });
    renderAt("/contacts/3");
    expect(await pageTitle("Dana Reyes")).toBeInTheDocument();
  });

  it("opens a deal's page from its address", async () => {
    mockApi({ "GET /deals/9": deal(), "GET /deals/9/timeline": [] });
    renderAt("/deals/9");
    expect(await pageTitle("Website rebuild")).toBeInTheDocument();
  });

  it("shows Page not found for any other address, with the sidebar and its switch", async () => {
    mockApi({});
    renderAt("/reports/2026");
    expect(await pageTitle("Page not found")).toBeInTheDocument();
    const sections = screen.getByRole("navigation", { name: "Sections" });
    expect(within(sections).getAllByRole("link")).toHaveLength(5);
    expect(darkModeSwitch()).toBeInTheDocument();
  });
});
