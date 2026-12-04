import { screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import type { Deal } from "@/api/types";
import { deal } from "@/test/records";
import { renderApp } from "@/test/render";
import { SortableDealCard } from "./DealCard";

const TODAY = "2026-12-03";

function renderCard(fields: Partial<Deal>) {
  renderApp(<SortableDealCard deal={deal(fields)} today={TODAY} />);
  return screen.getByRole("link");
}

describe("DealCard", () => {
  it("shows the deal's name, organization, value and close date, and links to the deal", () => {
    const card = renderCard({ id: 9, name: "Website rebuild", close_date: "2026-12-20" });
    expect(within(card).getByRole("heading", { name: "Website rebuild" })).toBeInTheDocument();
    expect(card).toHaveTextContent("Northwind Traders");
    expect(card).toHaveTextContent("$48,000");
    expect(within(card).getByText("Dec 20, 2026")).toHaveAttribute("datetime", "2026-12-20");
    expect(within(card).queryByText("Late")).not.toBeInTheDocument();
    expect(card).toHaveAttribute("href", "/deals/9");
  });

  it("says Late on an open deal whose close date has passed, and leaves out this year", () => {
    const card = renderCard({ stage: "proposal", close_date: "2026-11-20" });
    expect(within(card).getByText("Late")).toBeInTheDocument();
    expect(within(card).getByText("Nov 20")).toHaveAttribute("datetime", "2026-11-20");
  });

  it("keeps the year on a late close date from an earlier year", () => {
    const card = renderCard({ stage: "negotiation", close_date: "2025-11-20" });
    expect(within(card).getByText("Late")).toBeInTheDocument();
    expect(within(card).getByText("Nov 20, 2025")).toBeInTheDocument();
  });

  it("doesn't say Late on a won deal with a past close date", () => {
    const card = renderCard({ stage: "won", close_date: "2026-11-20" });
    expect(within(card).queryByText("Late")).not.toBeInTheDocument();
    expect(within(card).getByText("Nov 20, 2026")).toBeInTheDocument();
  });
});
