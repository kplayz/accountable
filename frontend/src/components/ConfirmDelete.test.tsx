import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { Toaster } from "@/components/ui/sonner";
import { mockApi, writes } from "@/test/api";
import { renderApp } from "@/test/render";
import { ConfirmDelete } from "./ConfirmDelete";

function setup(
  kind: "organization" | "contact" | "deal" | "activity",
  record: { id: number; name: string },
) {
  const onOpenChange = vi.fn();
  const onDeleted = vi.fn();
  renderApp(
    <>
      <ConfirmDelete
        open
        kind={kind}
        record={record}
        onOpenChange={onOpenChange}
        onDeleted={onDeleted}
      />
      <Toaster />
    </>,
  );
  return { onOpenChange, onDeleted, user: userEvent.setup() };
}

describe("ConfirmDelete", () => {
  it("shows the sentence from the delete impact", async () => {
    mockApi({
      "GET /organizations/7/delete-impact": { deals: 4, activities: 23, contacts_kept: 6 },
    });
    setup("organization", { id: 7, name: "Harbor Health" });
    expect(
      await screen.findByText(
        "Delete Harbor Health? This also deletes its 4 deals and the 23 activities on them. " +
          "Its 6 contacts are kept, with no organization. This can't be undone.",
      ),
    ).toBeInTheDocument();
  });

  it("deletes when confirmed", async () => {
    const calls = mockApi({
      "GET /contacts/3/delete-impact": { activities: 9, deals_kept: 2 },
      "DELETE /contacts/3": undefined,
    });
    const { user, onOpenChange, onDeleted } = setup("contact", { id: 3, name: "Dana Reyes" });
    await screen.findByText(/The 9 activities logged on this contact are deleted/);
    await user.click(screen.getByRole("button", { name: "Delete contact" }));
    expect(await screen.findByText("Deleted Dana Reyes")).toBeInTheDocument();
    expect(writes(calls)).toEqual([{ method: "DELETE", path: "/contacts/3", body: undefined }]);
    expect(onOpenChange).toHaveBeenCalledWith(false);
    expect(onDeleted).toHaveBeenCalled();
  });

  it("doesn't ask the server about the record again once it's gone", async () => {
    const calls = mockApi({
      "GET /organizations/7/delete-impact": { deals: 4, activities: 23, contacts_kept: 6 },
      "DELETE /organizations/7": undefined,
    });
    const { user, onDeleted } = setup("organization", { id: 7, name: "Harbor Health" });
    await screen.findByText(/This also deletes its 4 deals/);
    await user.click(screen.getByRole("button", { name: "Delete organization" }));
    await vi.waitFor(() => expect(onDeleted).toHaveBeenCalled());
    await new Promise((resolve) => setTimeout(resolve, 50));
    const afterDelete = calls.slice(calls.findIndex((c) => c.method === "DELETE") + 1);
    expect(afterDelete.filter((c) => c.path.startsWith("/organizations/7"))).toEqual([]);
  });

  it("deletes nothing on Cancel", async () => {
    const calls = mockApi({ "GET /deals/5/delete-impact": { activities: 1 } });
    const { user, onOpenChange, onDeleted } = setup("deal", { id: 5, name: "Website rebuild" });
    await screen.findByText(/The 1 activity logged on this deal is deleted/);
    await user.click(screen.getByRole("button", { name: "Cancel" }));
    expect(onOpenChange).toHaveBeenCalledWith(false);
    expect(writes(calls)).toEqual([]);
    expect(onDeleted).not.toHaveBeenCalled();
  });

  it("keeps the dialog open and says so when the delete fails", async () => {
    mockApi({
      "GET /deals/5/delete-impact": { activities: 0 },
      "DELETE /deals/5": Response.json({ detail: "Server error" }, { status: 500 }),
    });
    const { user, onOpenChange, onDeleted } = setup("deal", { id: 5, name: "Website rebuild" });
    await screen.findByText("Delete Website rebuild? This can't be undone.");
    await user.click(screen.getByRole("button", { name: "Delete deal" }));
    expect(
      await screen.findByText("Couldn't delete Website rebuild. Try again."),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Delete deal" })).toBeEnabled();
    expect(onOpenChange).not.toHaveBeenCalled();
    expect(onDeleted).not.toHaveBeenCalled();
  });

  it("says so when it can't check what the delete would take with it, and won't delete", async () => {
    const calls = mockApi({
      "GET /deals/5/delete-impact": Response.json({ detail: "Server error" }, { status: 500 }),
    });
    setup("deal", { id: 5, name: "Website rebuild" });
    expect(screen.getByText("Checking what this deletes")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Delete deal" })).toBeDisabled();
    // The first try and the automatic retry both fail.
    expect(
      await screen.findByText(
        "Couldn't check what this deletes. Try again.",
        {},
        { timeout: 4000 },
      ),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Delete deal" })).toBeDisabled();
    expect(writes(calls)).toEqual([]);
  });

  it("asks about an activity without loading anything", async () => {
    const calls = mockApi({ "DELETE /activities/12": undefined });
    const { user } = setup("activity", { id: 12, name: "note" });
    expect(screen.getByText("Delete this note? This can't be undone.")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Delete note" }));
    expect(await screen.findByText("Deleted the note")).toBeInTheDocument();
    expect(calls).toEqual([{ method: "DELETE", path: "/activities/12", body: undefined }]);
  });

  it("names an activity's kind when its delete fails", async () => {
    mockApi({
      "DELETE /activities/12": Response.json({ detail: "Server error" }, { status: 500 }),
    });
    const { user, onOpenChange } = setup("activity", { id: 12, name: "call" });
    await user.click(screen.getByRole("button", { name: "Delete call" }));
    expect(await screen.findByText("Couldn't delete the call. Try again.")).toBeInTheDocument();
    expect(onOpenChange).not.toHaveBeenCalled();
  });
});
