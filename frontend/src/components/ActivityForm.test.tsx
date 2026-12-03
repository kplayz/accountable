import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { TimelineEntry } from "@/api/types";
import { mockApi, writes } from "@/test/api";
import { renderApp } from "@/test/render";
import { ActivityForm } from "./ActivityForm";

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
    const calls = mockApi({ "POST /activities": (body: unknown) => ({ ...entry, ...(body as object) }) });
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
    const calls = mockApi({ "PATCH /activities/12": (body: unknown) => ({ ...entry, ...(body as object) }) });
    const onDone = vi.fn();
    const user = userEvent.setup();
    renderApp(<ActivityForm entry={entry} onDone={onDone} />);
    expect(screen.getByRole("radio", { name: "Call" })).toBeChecked();
    expect(screen.getByLabelText("When")).toHaveValue("2026-12-01T14:15");
    await user.clear(screen.getByLabelText("Follow-up date"));
    await user.click(screen.getByRole("button", { name: "Save call" }));
    await vi.waitFor(() => expect(onDone).toHaveBeenCalled());
    expect(writes(calls)).toEqual([{ method: "PATCH", path: "/activities/12", body: { follow_up_date: null } }]);
  });
});
