import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { TimelineEntry } from "@/api/types";
import { Toaster } from "@/components/ui/sonner";
import { mockApi, writes } from "@/test/api";
import { timelineEntry } from "@/test/records";
import { renderApp } from "@/test/render";
import { FollowUps } from "./FollowUps";

const TODAY = "2026-12-03";

const overdueCall = timelineEntry({
  id: 12,
  description: "Send the revised quote",
  follow_up_date: "2026-12-01",
  contact: null,
  deal: { id: 9, name: "Website rebuild" },
});
const dueToday = timelineEntry({
  id: 13,
  kind: "email",
  description: "Check they got the contract",
  follow_up_date: "2026-12-03",
});
const dueTomorrow = timelineEntry({
  id: 14,
  description: "Book the demo",
  follow_up_date: "2026-12-04",
});
const dueNextWeek = timelineEntry({
  id: 15,
  description: "Ask about budget",
  follow_up_date: "2026-12-07",
});

/** Follow-ups numbered from 1, all due on the same day. */
function many(count: number, date: string): TimelineEntry[] {
  return Array.from({ length: count }, (_, i) =>
    timelineEntry({ id: 100 + i, description: `Follow-up ${i + 1}`, follow_up_date: date }),
  );
}

function show(overdue: TimelineEntry[], comingUp: TimelineEntry[]) {
  renderApp(
    <>
      <FollowUps followUps={{ overdue, coming_up: comingUp }} today={TODAY} />
      <Toaster />
    </>,
  );
  return userEvent.setup();
}

const group = (name: "Overdue" | "Coming up") =>
  within(within(screen.getByRole("region", { name: "Follow-ups" })).getByRole("region", { name }));

describe("FollowUps", () => {
  it("shows an overdue follow-up with its record, its date and how late it is", () => {
    show([overdueCall], []);
    const overdue = group("Overdue");
    expect(overdue.getByText("1")).toBeInTheDocument();
    const [item] = overdue.getAllByRole("listitem");
    expect(within(item).getByText("Send the revised quote")).toBeInTheDocument();
    expect(within(item).getByRole("link", { name: "Website rebuild" })).toHaveAttribute(
      "href",
      "/deals/9",
    );
    expect(within(item).getByText("Dec 1")).toBeInTheDocument();
    expect(within(item).getByText("2 days overdue")).toBeInTheDocument();
  });

  it("shows when each follow-up coming up is due: today, tomorrow or its date", () => {
    show([], [dueToday, dueTomorrow, dueNextWeek]);
    const comingUp = group("Coming up");
    expect(comingUp.getByText("3")).toBeInTheDocument();
    const items = comingUp.getAllByRole("listitem");
    expect(within(items[0]).getByText("Today")).toBeInTheDocument();
    expect(within(items[1]).getByText("Tomorrow")).toBeInTheDocument();
    expect(within(items[2]).getByText("Dec 7")).toBeInTheDocument();
    expect(within(items[0]).getByText("Check they got the contract")).toBeInTheDocument();
    expect(within(items[0]).getByRole("link", { name: "Dana Reyes" })).toHaveAttribute(
      "href",
      "/contacts/3",
    );
  });

  it("says when nothing is overdue or coming up", () => {
    show([], []);
    expect(group("Overdue").getByText("Nothing overdue.")).toBeInTheDocument();
    expect(group("Overdue").getByText("0")).toBeInTheDocument();
    expect(group("Coming up").getByText("Nothing due in the next 7 days.")).toBeInTheDocument();
    expect(group("Coming up").getByText("0")).toBeInTheDocument();
  });

  it("shows the first five overdue, then the rest on request", async () => {
    const user = show(many(7, "2026-11-20"), []);
    const overdue = group("Overdue");
    expect(overdue.getByText("7")).toBeInTheDocument();
    expect(overdue.getAllByRole("listitem")).toHaveLength(5);
    await user.click(overdue.getByRole("button", { name: "Show 2 more" }));
    expect(overdue.getAllByRole("listitem")).toHaveLength(7);
    expect(overdue.getByText("Follow-up 7")).toBeInTheDocument();
    await user.click(overdue.getByRole("button", { name: "Show fewer" }));
    expect(overdue.getAllByRole("listitem")).toHaveLength(5);
  });

  it("shows the first four coming up, then the rest on request", async () => {
    const user = show([], many(6, "2026-12-05"));
    const comingUp = group("Coming up");
    expect(comingUp.getAllByRole("listitem")).toHaveLength(4);
    await user.click(comingUp.getByRole("button", { name: "Show 2 more" }));
    expect(comingUp.getAllByRole("listitem")).toHaveLength(6);
  });

  it("shows every follow-up, with no button, when they all fit", () => {
    show(many(5, "2026-11-20"), many(4, "2026-12-05"));
    expect(group("Overdue").getAllByRole("listitem")).toHaveLength(5);
    expect(group("Overdue").queryByRole("button")).not.toBeInTheDocument();
    expect(group("Coming up").getAllByRole("listitem")).toHaveLength(4);
    expect(group("Coming up").queryByRole("button")).not.toBeInTheDocument();
  });

  it("marks a follow-up done", async () => {
    const calls = mockApi({
      "PATCH /activities/12": { ...overdueCall, follow_up_done: true },
    });
    const user = show([overdueCall], []);
    await user.click(screen.getByRole("checkbox", { name: "Mark done: Send the revised quote" }));
    await vi.waitFor(() =>
      expect(writes(calls)).toEqual([
        { method: "PATCH", path: "/activities/12", body: { follow_up_done: true } },
      ]),
    );
  });

  it("says so when marking it done fails, and lets you try again", async () => {
    const calls = mockApi({
      "PATCH /activities/12": () =>
        Response.json({ detail: "Database is locked." }, { status: 500 }),
    });
    const user = show([overdueCall], []);
    const box = screen.getByRole("checkbox", { name: "Mark done: Send the revised quote" });
    await user.click(box);
    expect(
      await screen.findByText("Couldn't update the follow-up. Try again."),
    ).toBeInTheDocument();
    expect(box).not.toBeChecked();
    expect(box).toBeEnabled();
    await user.click(box);
    await vi.waitFor(() => expect(writes(calls)).toHaveLength(2));
  });
});
