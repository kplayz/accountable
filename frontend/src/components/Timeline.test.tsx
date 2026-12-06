import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ComponentProps } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { TimelineEntry } from "@/api/types";
import { Toaster } from "@/components/ui/sonner";
import { mockApi, writes } from "@/test/api";
import { SAM, timelineEntry } from "@/test/records";
import { currentLocation, renderApp } from "@/test/render";
import { Timeline } from "./Timeline";

const TODAY = "2026-12-03";

function renderTimeline(
  entries: TimelineEntry[],
  context: ComponentProps<typeof Timeline>["context"] = "contact",
) {
  renderApp(
    <>
      <Timeline entries={entries} context={context} today={TODAY} />
      <Toaster />
    </>,
  );
  return userEvent.setup();
}

const entryItems = () =>
  within(screen.getByRole("list", { name: "Timeline" })).getAllByRole("listitem");

const entryItem = (description: string) =>
  entryItems().find((item) => within(item).queryByText(description) !== null)!;

/** The shapes the entry's icon draws, so two icons can be told apart. */
const iconDrawing = (item: HTMLElement) => item.querySelector("svg")?.innerHTML;

const onDeal = { contact: null, deal: { id: 9, name: "Website rebuild" } };

afterEach(() => {
  vi.useRealTimers();
});

describe("Timeline", () => {
  it("says so when nothing is logged", () => {
    renderTimeline([]);
    expect(screen.getByText("Nothing logged yet.")).toBeInTheDocument();
  });

  it("gives each kind of entry its own icon", () => {
    renderTimeline([
      timelineEntry({ id: 1, kind: "note", description: "Sent over the brief" }),
      timelineEntry({ id: 2, kind: "call", description: "Talked through the scope" }),
      timelineEntry({ id: 3, kind: "email", description: "Sent the rate card" }),
      timelineEntry({
        id: 4,
        kind: "stage_change",
        description: "Moved from Qualified to Proposal",
        from_stage: "qualified",
        to_stage: "proposal",
        ...onDeal,
      }),
      timelineEntry({
        id: 5,
        kind: "became_customer",
        description: "Became a customer when Website rebuild was won.",
      }),
      timelineEntry({ id: 6, kind: "call", description: "Booked the kickoff" }),
    ]);
    const [note, call, email, move, customer, secondCall] = entryItems().map(iconDrawing);
    expect(new Set([note, call, email, move, customer]).size).toBe(5);
    expect(secondCall).toBe(call);
    expect(call).toBeTruthy();
  });

  it("shows when each entry happened, in local time", () => {
    renderTimeline([
      timelineEntry({ id: 1, description: "This morning", occurred_at: "2026-12-03T17:30:00Z" }),
      timelineEntry({ id: 2, description: "Earlier", occurred_at: "2026-12-01T22:15:00Z" }),
    ]);
    expect(within(entryItem("This morning")).getByText("Today, 9:30 AM")).toBeInTheDocument();
    expect(within(entryItem("Earlier")).getByText("Dec 1, 2:15 PM")).toBeInTheDocument();
  });

  it("says who added each entry after its time (R25)", () => {
    renderTimeline([
      timelineEntry({ id: 1, description: "Logged by Priya", occurred_at: "2026-12-03T17:30:00Z" }),
      timelineEntry({
        id: 2,
        kind: "stage_change",
        description: "Moved from Qualified to Proposal",
        occurred_at: "2026-12-01T22:15:00Z",
        from_stage: "qualified",
        to_stage: "proposal",
        created_by: SAM,
        ...onDeal,
      }),
      timelineEntry({
        id: 3,
        description: "Logged by Jordan",
        created_by: {
          id: "00000000-0000-4000-8000-000000000004",
          name: "jordan@accountable.example",
        },
      }),
      timelineEntry({ id: 4, description: "From before sign-in", created_by: null }),
    ]);
    expect(entryItem("Logged by Priya")).toHaveTextContent("Today, 9:30 AM · Priya Shah");
    expect(entryItem("Moved from Qualified to Proposal")).toHaveTextContent(
      "Dec 1, 2:15 PM · Sam Okafor",
    );
    expect(entryItem("Logged by Jordan")).toHaveTextContent(
      "Dec 1, 2:15 PM · jordan@accountable.example",
    );
    expect(entryItem("From before sign-in")).toHaveTextContent(/Dec 1, 2:15 PM$/);
  });

  it("counts days from the today it's given, even when the browser's date is a day later (R24)", () => {
    vi.setSystemTime(new Date(2026, 11, 4, 10, 0));
    renderTimeline([
      timelineEntry({
        id: 1,
        description: "Call back",
        occurred_at: "2026-12-03T17:30:00Z",
        follow_up_date: "2026-12-03",
      }),
      timelineEntry({ id: 2, description: "Send the proposal", follow_up_date: "2026-12-02" }),
    ]);
    const callBack = within(entryItem("Call back"));
    expect(callBack.getByText("Today, 9:30 AM")).toBeInTheDocument();
    expect(callBack.getByText("Follow up today")).toBeInTheDocument();
    expect(
      within(entryItem("Send the proposal")).getByText("Follow up by Dec 2, 2026, 1 day overdue"),
    ).toBeInTheDocument();
  });

  it("says when each follow-up is due, or that it's done", () => {
    renderTimeline([
      timelineEntry({ id: 1, description: "Send the proposal", follow_up_date: "2026-12-01" }),
      timelineEntry({ id: 2, description: "Call back", follow_up_date: "2026-12-03" }),
      timelineEntry({ id: 3, description: "Check the contract", follow_up_date: "2026-12-04" }),
      timelineEntry({ id: 4, description: "Plan the kickoff", follow_up_date: "2026-12-10" }),
      timelineEntry({
        id: 5,
        description: "Share the notes",
        follow_up_date: "2026-11-28",
        follow_up_done: true,
      }),
      timelineEntry({ id: 6, description: "Nothing to follow up" }),
    ]);
    expect(
      within(entryItem("Send the proposal")).getByText("Follow up by Dec 1, 2026, 2 days overdue"),
    ).toBeInTheDocument();
    expect(within(entryItem("Call back")).getByText("Follow up today")).toBeInTheDocument();
    expect(
      within(entryItem("Check the contract")).getByText("Follow up tomorrow"),
    ).toBeInTheDocument();
    expect(
      within(entryItem("Plan the kickoff")).getByText("Follow up on Dec 10, 2026"),
    ).toBeInTheDocument();
    expect(
      within(entryItem("Share the notes")).getByText("Follow-up on Nov 28, 2026 done"),
    ).toBeInTheDocument();

    expect(
      screen.getByRole("checkbox", { name: "Mark done: Send the proposal" }),
    ).not.toBeChecked();
    expect(screen.getByRole("checkbox", { name: "Mark not done: Share the notes" })).toBeChecked();
    expect(
      within(entryItem("Nothing to follow up")).queryByRole("checkbox"),
    ).not.toBeInTheDocument();
  });

  it("marks a follow-up done, and not done again", async () => {
    const calls = mockApi({
      "PATCH /activities/1": (body: unknown) => timelineEntry({ id: 1, ...(body as object) }),
      "PATCH /activities/2": (body: unknown) => timelineEntry({ id: 2, ...(body as object) }),
    });
    const user = renderTimeline([
      timelineEntry({ id: 1, description: "Send the proposal", follow_up_date: "2026-12-01" }),
      timelineEntry({
        id: 2,
        description: "Share the notes",
        follow_up_date: "2026-11-28",
        follow_up_done: true,
      }),
    ]);
    await user.click(screen.getByRole("checkbox", { name: "Mark done: Send the proposal" }));
    await user.click(screen.getByRole("checkbox", { name: "Mark not done: Share the notes" }));
    await vi.waitFor(() =>
      expect(writes(calls)).toEqual([
        { method: "PATCH", path: "/activities/1", body: { follow_up_done: true } },
        { method: "PATCH", path: "/activities/2", body: { follow_up_done: false } },
      ]),
    );
  });

  it("says so when a follow-up can't be marked", async () => {
    mockApi({
      "PATCH /activities/1": () => Response.json({ detail: "Server error" }, { status: 500 }),
    });
    const user = renderTimeline([
      timelineEntry({ id: 1, description: "Send the proposal", follow_up_date: "2026-12-01" }),
    ]);
    await user.click(screen.getByRole("checkbox", { name: "Mark done: Send the proposal" }));
    expect(
      await screen.findByText("Couldn't update the follow-up. Try again."),
    ).toBeInTheDocument();
  });

  it("edits a note, call or email in its dialog", async () => {
    const calls = mockApi({
      "PATCH /activities/12": (body: unknown) => timelineEntry({ ...(body as object) }),
    });
    const user = renderTimeline([timelineEntry({ id: 12, kind: "call" })]);
    await user.click(screen.getByRole("button", { name: "Edit call" }));
    const dialog = screen.getByRole("dialog", { name: "Edit call" });
    const description = within(dialog).getByLabelText("Description");
    expect(description).toHaveValue("Talked through the scope");
    await user.clear(description);
    await user.type(description, "Agreed the scope");
    await user.click(within(dialog).getByRole("button", { name: "Save call" }));
    expect(await screen.findByText("Saved the call")).toBeInTheDocument();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(writes(calls)).toEqual([
      { method: "PATCH", path: "/activities/12", body: { description: "Agreed the scope" } },
    ]);
  });

  it("deletes a note, call or email after asking", async () => {
    const calls = mockApi({ "DELETE /activities/7": undefined });
    const user = renderTimeline([
      timelineEntry({ id: 7, kind: "email", description: "Sent the rate card" }),
    ]);
    await user.click(screen.getByRole("button", { name: "Delete email" }));
    const dialog = screen.getByRole("alertdialog");
    expect(dialog).toHaveTextContent("Delete this email? This can't be undone.");
    await user.click(within(dialog).getByRole("button", { name: "Delete email" }));
    expect(await screen.findByText("Deleted the email")).toBeInTheDocument();
    expect(writes(calls)).toEqual([{ method: "DELETE", path: "/activities/7", body: undefined }]);
  });

  it("never offers Edit or Delete on automatic entries", () => {
    renderTimeline([
      timelineEntry({ id: 1, kind: "note", description: "Sent over the brief" }),
      timelineEntry({
        id: 2,
        kind: "stage_change",
        description: "Moved from Qualified to Proposal",
        from_stage: "qualified",
        to_stage: "proposal",
        ...onDeal,
      }),
      timelineEntry({
        id: 3,
        kind: "became_customer",
        description: "Became a customer when Website rebuild was won.",
      }),
    ]);
    const note = within(entryItem("Sent over the brief"));
    expect(note.getByRole("button", { name: "Edit note" })).toBeInTheDocument();
    expect(note.getByRole("button", { name: "Delete note" })).toBeInTheDocument();
    expect(
      within(entryItem("Moved from Qualified to Proposal")).queryByRole("button"),
    ).not.toBeInTheDocument();
    expect(
      within(entryItem("Became a customer when Website rebuild was won.")).queryByRole("button"),
    ).not.toBeInTheDocument();
  });

  it("links each entry to the contact or deal it's on", async () => {
    const user = renderTimeline([
      timelineEntry({ id: 1, description: "Talked through the scope" }),
      timelineEntry({ id: 2, kind: "email", description: "Sent the proposal", ...onDeal }),
    ]);
    expect(
      within(entryItem("Talked through the scope")).getByRole("link", { name: "Dana Reyes" }),
    ).toHaveAttribute("href", "/contacts/3");
    await user.click(
      within(entryItem("Sent the proposal")).getByRole("link", { name: "Website rebuild" }),
    );
    expect(currentLocation()).toBe("/deals/9");
  });

  it("leaves out the deal's own name on a deal's timeline", () => {
    renderTimeline([timelineEntry({ id: 1, kind: "note", ...onDeal })], "deal");
    expect(screen.queryByRole("link")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Edit note" })).toBeInTheDocument();
  });

  it("is read-only on an organization's page", () => {
    renderTimeline(
      [
        timelineEntry({ id: 1, kind: "call", follow_up_date: "2026-12-10" }),
        timelineEntry({ id: 2, kind: "note", ...onDeal }),
      ],
      "organization",
    );
    expect(screen.getByRole("link", { name: "Dana Reyes" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Website rebuild" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^(Edit|Delete)/ })).not.toBeInTheDocument();
  });
});
