import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import type { Dashboard } from "@/api/types";
import { Funnel } from "./Funnel";

// Nothing reached Negotiation, so Won has no share of the stage before it.
const funnel: Dashboard["funnel"] = [
  { stage: "new", value: 400_000, count: 40 },
  { stage: "qualified", value: 300_000, count: 30 },
  { stage: "proposal", value: 150_000, count: 12 },
  { stage: "negotiation", value: 0, count: 0 },
  { stage: "won", value: 50_000, count: 1 },
];

/** One stage's line beside the funnel. */
function stage(name: string) {
  const list = screen.getByRole("list", { name: "Value reaching each stage" });
  const item = within(list)
    .getAllByRole("listitem")
    .find((li) => within(li).queryByText(name) !== null);
  if (!item) throw new Error(`No line for ${name}`);
  return within(item);
}

describe("Funnel", () => {
  it("lists the stages from New to Won", () => {
    render(<Funnel funnel={funnel} />);
    const list = screen.getByRole("list", { name: "Value reaching each stage" });
    const items = within(list).getAllByRole("listitem");
    const names = ["New", "Qualified", "Proposal", "Negotiation", "Won"];
    expect(items).toHaveLength(names.length);
    items.forEach((item, i) => expect(within(item).getByText(names[i])).toBeInTheDocument());
  });

  it("shows each stage's value and number of deals", () => {
    render(<Funnel funnel={funnel} />);
    expect(stage("New").getByText("$400k")).toBeInTheDocument();
    expect(stage("New").getByText("$400,000")).toBeInTheDocument();
    expect(stage("New").getByText("40 deals")).toBeInTheDocument();
    expect(stage("Won").getByText("$50,000")).toBeInTheDocument();
    expect(stage("Won").getByText("1 deal")).toBeInTheDocument();
  });

  it("shows the share carried on from the stage before, and explains it", () => {
    render(<Funnel funnel={funnel} />);
    expect(stage("New").queryByText(/%$/)).not.toBeInTheDocument();
    expect(stage("Qualified").getByText("75%")).toHaveAttribute("title", "75% of the value at New");
    expect(stage("Proposal").getByText("50%")).toBeInTheDocument();
    expect(stage("Negotiation").getByText("0%")).toBeInTheDocument();
    expect(stage("Won").queryByText(/%$/)).not.toBeInTheDocument();
    expect(
      screen.getByText("Percentages show how much of the value at the stage before got this far."),
    ).toBeInTheDocument();
  });

  it("shows a stage's full value and deals when the pointer is on its band", async () => {
    const user = userEvent.setup();
    const { container } = render(<Funnel funnel={funnel} />);
    // The drawing is hidden from screen readers, which get the list beside it, so a band has no
    // role or name to find it by. They're drawn in order from New.
    const bands = container.querySelectorAll("polygon");
    expect(bands).toHaveLength(5);
    await user.hover(bands[1]);
    expect(screen.getByText("$300,000 in 30 deals")).toBeInTheDocument();
    await user.hover(bands[4]);
    expect(screen.getByText("$50,000 in 1 deal")).toBeInTheDocument();
  });
});
