import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { Toaster } from "@/components/ui/sonner";
import { mockApi, writes } from "@/test/api";
import { renderApp } from "@/test/render";
import { type CloseDateAsk, CloseDateDialog } from "./CloseDateDialog";

const TODAY = "2026-12-03";

function setup(closeDate: string, saveReply?: Response) {
  const deal = { id: 3, name: "ERP upgrade", close_date: closeDate };
  const ask: CloseDateAsk = { deal, fromStage: "negotiation", toStage: "won" };
  const onClose = vi.fn();
  const calls = mockApi({ "PATCH /deals/3": saveReply ?? { ...deal, close_date: TODAY } });
  renderApp(
    <>
      <CloseDateDialog ask={ask} today={TODAY} onClose={onClose} />
      <Toaster />
    </>,
  );
  return { calls, onClose, user: userEvent.setup() };
}

describe("CloseDateDialog", () => {
  it("shows both dates on the buttons", () => {
    setup("2026-12-18");
    expect(
      screen.getByRole("dialog", { name: "Set the close date to today?" }),
    ).toBeInTheDocument();
    expect(
      screen.getByText("This deal is now Won. Its close date is Dec 18, 2026."),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Set to Dec 3, 2026" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Keep Dec 18, 2026" })).toBeInTheDocument();
    expect(screen.queryByText(/takes the deal off the board/)).not.toBeInTheDocument();
  });

  it("says keeping an old date takes the deal off the board", () => {
    setup("2026-10-02");
    expect(
      screen.getByText(
        "Keeping Oct 2, 2026 takes the deal off the board, because Won shows the last 30 days.",
      ),
    ).toBeInTheDocument();
  });

  it("saves today's date on Set", async () => {
    const { calls, onClose, user } = setup("2026-10-02");
    await user.click(screen.getByRole("button", { name: "Set to Dec 3, 2026" }));
    expect(writes(calls)).toEqual([
      { method: "PATCH", path: "/deals/3", body: { close_date: TODAY } },
    ]);
    expect(onClose).toHaveBeenCalled();
    expect(
      await screen.findByText("Set the close date of ERP upgrade to Dec 3, 2026"),
    ).toBeInTheDocument();
  });

  it("says so when the date can't be saved, and stays open to try again", async () => {
    const { calls, onClose, user } = setup(
      "2026-10-02",
      Response.json({ detail: "Database is locked" }, { status: 500 }),
    );
    await user.click(screen.getByRole("button", { name: "Set to Dec 3, 2026" }));
    expect(
      await screen.findByText("Couldn't change the close date. Try again."),
    ).toBeInTheDocument();
    expect(writes(calls)).toHaveLength(1);
    expect(onClose).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "Set to Dec 3, 2026" })).toBeEnabled();
  });

  it("saves nothing on Keep", async () => {
    const { calls, onClose, user } = setup("2026-10-02");
    await user.click(screen.getByRole("button", { name: "Keep Oct 2, 2026" }));
    expect(onClose).toHaveBeenCalled();
    expect(calls).toEqual([]);
  });

  it("saves nothing when closed", async () => {
    const { calls, onClose, user } = setup("2026-10-02");
    await user.click(screen.getByRole("button", { name: "Close" }));
    expect(onClose).toHaveBeenCalled();
    await user.keyboard("{Escape}");
    expect(calls).toEqual([]);
  });
});
