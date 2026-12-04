import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { TimelineEntry } from "@/api/types";
import { Toaster } from "@/components/ui/sonner";
import { mockApi, writes } from "@/test/api";
import { renderApp } from "@/test/render";
import { ActivityDialog, ActivityForm } from "./ActivityForm";

const entry: TimelineEntry = {
  id: 12,
  kind: "call",
  description: "Talked through the scope",
  occurred_at: "2026-12-01T22:15:00Z",
  follow_up_date: "2026-12-07",
  follow_up_done: false,
  contact: { id: 3, name: "Dana Reyes" },
  deal: null,
  from_stage: null,
  to_stage: null,
};

describe("ActivityForm", () => {
  it("starts 'when' at the current date and time", () => {
    renderApp(<ActivityForm target={{ contactId: 3 }} onDone={vi.fn()} />);
    const when = screen.getByLabelText("When") as HTMLInputElement;
    const shown = new Date(when.value).getTime();
    expect(Math.abs(shown - Date.now())).toBeLessThan(2 * 60_000);
    expect(screen.getByRole("radio", { name: "Note" })).toBeChecked();
  });

  it("needs a description", async () => {
    const calls = mockApi({});
    const user = userEvent.setup();
    renderApp(<ActivityForm target={{ contactId: 3 }} onDone={vi.fn()} />);
    await user.click(screen.getByRole("button", { name: "Log activity" }));
    expect(await screen.findByText("Enter a description.")).toBeInTheDocument();
    expect(writes(calls)).toEqual([]);
  });

  it("logs with no follow-up date, in UTC, on the record it was opened from", async () => {
    const calls = mockApi({
      "POST /activities": (body: unknown) => ({ ...entry, ...(body as object) }),
    });
    const onDone = vi.fn();
    const user = userEvent.setup();
    renderApp(<ActivityForm target={{ dealId: 9 }} onDone={onDone} />);
    await user.click(screen.getByRole("radio", { name: "Email" }));
    await user.type(screen.getByLabelText("Description"), "Sent the rate card");
    const when = screen.getByLabelText("When") as HTMLInputElement;
    await user.clear(when);
    await user.type(when, "2026-12-03T14:15");
    await user.click(screen.getByRole("button", { name: "Log activity" }));
    await vi.waitFor(() => expect(onDone).toHaveBeenCalled());
    expect(writes(calls)).toEqual([
      {
        method: "POST",
        path: "/activities",
        body: {
          kind: "email",
          description: "Sent the rate card",
          // 2:15 PM in Los Angeles, where the tests run, is 10:15 PM UTC.
          occurred_at: "2026-12-03T22:15:00.000Z",
          follow_up_date: null,
          contact_id: null,
          deal_id: 9,
        },
      },
    ]);
  });

  it("sends only what changed when editing", async () => {
    const calls = mockApi({
      "PATCH /activities/12": (body: unknown) => ({ ...entry, ...(body as object) }),
    });
    const onDone = vi.fn();
    const user = userEvent.setup();
    renderApp(<ActivityForm entry={entry} onDone={onDone} />);
    expect(screen.getByRole("radio", { name: "Call" })).toBeChecked();
    expect(screen.getByLabelText("When")).toHaveValue("2026-12-01T14:15");
    await user.clear(screen.getByLabelText("Follow-up date"));
    await user.click(screen.getByRole("button", { name: "Save call" }));
    await vi.waitFor(() => expect(onDone).toHaveBeenCalled());
    expect(writes(calls)).toEqual([
      { method: "PATCH", path: "/activities/12", body: { follow_up_date: null } },
    ]);
  });

  it("logs on a contact, with a follow-up date", async () => {
    const calls = mockApi({
      "POST /activities": (body: unknown) => ({ ...entry, ...(body as object) }),
    });
    const onDone = vi.fn();
    const user = userEvent.setup();
    renderApp(
      <>
        <ActivityForm target={{ contactId: 3 }} onDone={onDone} />
        <Toaster />
      </>,
    );
    await user.type(screen.getByLabelText("Description"), "  Send the proposal ");
    await user.type(screen.getByLabelText("Follow-up date"), "2026-12-10");
    await user.click(screen.getByRole("button", { name: "Log activity" }));
    expect(await screen.findByText("Logged the note")).toBeInTheDocument();
    expect(onDone).toHaveBeenCalled();
    expect(writes(calls)[0].body).toMatchObject({
      kind: "note",
      description: "Send the proposal",
      follow_up_date: "2026-12-10",
      contact_id: 3,
      deal_id: null,
    });
  });

  it("changes the type of an entry, and the button says what it saves", async () => {
    const calls = mockApi({
      "PATCH /activities/12": (body: unknown) => ({ ...entry, ...(body as object) }),
    });
    const onDone = vi.fn();
    const user = userEvent.setup();
    renderApp(
      <>
        <ActivityForm entry={entry} onDone={onDone} />
        <Toaster />
      </>,
    );
    await user.click(screen.getByRole("radio", { name: "Email" }));
    await user.click(screen.getByRole("button", { name: "Save email" }));
    expect(await screen.findByText("Saved the email")).toBeInTheDocument();
    expect(writes(calls)).toEqual([
      { method: "PATCH", path: "/activities/12", body: { kind: "email" } },
    ]);
  });

  it("sends a new description and time when they change", async () => {
    const calls = mockApi({
      "PATCH /activities/12": (body: unknown) => ({ ...entry, ...(body as object) }),
    });
    const onDone = vi.fn();
    const user = userEvent.setup();
    renderApp(<ActivityForm entry={{ ...entry, follow_up_date: null }} onDone={onDone} />);
    expect(screen.getByLabelText("Follow-up date")).toHaveValue("");
    await user.clear(screen.getByLabelText("Description"));
    await user.type(screen.getByLabelText("Description"), "Agreed the scope");
    await user.clear(screen.getByLabelText("When"));
    await user.type(screen.getByLabelText("When"), "2026-12-02T09:30");
    await user.click(screen.getByRole("button", { name: "Save call" }));
    await vi.waitFor(() => expect(onDone).toHaveBeenCalled());
    expect(writes(calls)).toEqual([
      {
        method: "PATCH",
        path: "/activities/12",
        body: { description: "Agreed the scope", occurred_at: "2026-12-02T17:30:00.000Z" },
      },
    ]);
  });

  it("saves nothing when only spaces were added to the description", async () => {
    const calls = mockApi({});
    const onDone = vi.fn();
    const user = userEvent.setup();
    renderApp(<ActivityForm entry={entry} onDone={onDone} />);
    await user.type(screen.getByLabelText("Description"), "  ");
    await user.click(screen.getByRole("button", { name: "Save call" }));
    expect(onDone).toHaveBeenCalled();
    expect(writes(calls)).toEqual([]);
  });

  it("shows the server's message about the type under the type", async () => {
    mockApi({
      "POST /activities": Response.json(
        { detail: [{ loc: ["body", "kind"], msg: "Choose note, call or email." }] },
        { status: 422 },
      ),
    });
    const onDone = vi.fn();
    const user = userEvent.setup();
    renderApp(<ActivityForm target={{ dealId: 9 }} onDone={onDone} />);
    await user.type(screen.getByLabelText("Description"), "Sent the rate card");
    await user.click(screen.getByRole("button", { name: "Log activity" }));
    expect(await screen.findByText("Choose note, call or email.")).toBeInTheDocument();
    expect(onDone).not.toHaveBeenCalled();
  });

  it("says what failed when the save fails", async () => {
    mockApi({
      "POST /activities": Response.json({ detail: "Server error" }, { status: 500 }),
    });
    const onDone = vi.fn();
    const user = userEvent.setup();
    renderApp(
      <>
        <ActivityForm target={{ dealId: 9 }} onDone={onDone} />
        <Toaster />
      </>,
    );
    await user.type(screen.getByLabelText("Description"), "Sent the rate card");
    await user.click(screen.getByRole("button", { name: "Log activity" }));
    expect(await screen.findByText("Couldn't save the activity. Try again.")).toBeInTheDocument();
    expect(onDone).not.toHaveBeenCalled();
  });
});

describe("ActivityDialog", () => {
  it("opens on the description, ready to log", async () => {
    mockApi({});
    const onOpenChange = vi.fn();
    const user = userEvent.setup();
    renderApp(<ActivityDialog open onOpenChange={onOpenChange} target={{ dealId: 9 }} />);
    const dialog = screen.getByRole("dialog", { name: "Log activity" });
    expect(dialog).toHaveAccessibleDescription(
      "Add a follow-up date if something needs doing next.",
    );
    await vi.waitFor(() => expect(screen.getByLabelText("Description")).toHaveFocus());
    await user.click(screen.getByRole("button", { name: "Cancel" }));
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it("names the kind of entry being edited", async () => {
    mockApi({});
    renderApp(<ActivityDialog open onOpenChange={vi.fn()} entry={entry} />);
    const dialog = screen.getByRole("dialog", { name: "Edit call" });
    expect(dialog).toHaveAccessibleDescription("Change what happened, or its follow-up.");
    await vi.waitFor(() => expect(screen.getByLabelText("Description")).toHaveFocus());
  });

  it("shows nothing while closed", () => {
    renderApp(<ActivityDialog open={false} onOpenChange={vi.fn()} target={{ dealId: 9 }} />);
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });
});
