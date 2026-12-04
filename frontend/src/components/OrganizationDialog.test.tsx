import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { Organization } from "@/api/types";
import { Toaster } from "@/components/ui/sonner";
import { mockApi, writes } from "@/test/api";
import { organization } from "@/test/records";
import { renderApp } from "@/test/render";
import { OrganizationDialog } from "./OrganizationDialog";

const harbor = organization({
  id: 7,
  name: "Harbor Health",
  website: "harborhealth.example",
  industry: "Healthcare",
  notes: null,
});

function setup(record?: Organization) {
  const onOpenChange = vi.fn();
  renderApp(
    <>
      <OrganizationDialog open onOpenChange={onOpenChange} organization={record} />
      <Toaster />
    </>,
  );
  return { onOpenChange, user: userEvent.setup() };
}

const unprocessable = (field: string, msg: string) =>
  Response.json({ detail: [{ loc: ["body", field], msg }] }, { status: 422 });

describe("OrganizationDialog", () => {
  it("starts on the name field of an empty form", async () => {
    mockApi({ "GET /organizations": [] });
    setup();
    const dialog = screen.getByRole("dialog", { name: "Add organization" });
    expect(dialog).toHaveAccessibleDescription("Only the name is needed.");
    await vi.waitFor(() => expect(screen.getByLabelText("Name")).toHaveFocus());
    expect(screen.getByLabelText("Website")).toHaveValue("");
    expect(screen.getByLabelText("Industry")).toHaveValue("");
    expect(screen.getByLabelText("Notes")).toHaveValue("");
  });

  it("adds an organization, trimmed, with empty fields sent as none", async () => {
    const calls = mockApi({
      "GET /organizations": [],
      "POST /organizations": (body: unknown) => ({ ...harbor, ...(body as object) }),
    });
    const { user, onOpenChange } = setup();
    await user.type(screen.getByLabelText("Name"), "  Harbor Health ");
    await user.type(screen.getByLabelText("Website"), "harborhealth.example");
    await user.click(screen.getByRole("button", { name: "Add organization" }));
    expect(await screen.findByText("Added Harbor Health")).toBeInTheDocument();
    expect(onOpenChange).toHaveBeenCalledWith(false);
    expect(writes(calls)).toEqual([
      {
        method: "POST",
        path: "/organizations",
        body: {
          name: "Harbor Health",
          website: "harborhealth.example",
          industry: null,
          notes: null,
        },
      },
    ]);
  });

  it("needs a name", async () => {
    const calls = mockApi({ "GET /organizations": [] });
    const { user, onOpenChange } = setup();
    await user.click(screen.getByRole("button", { name: "Add organization" }));
    expect(await screen.findByText("Enter a name.")).toBeInTheDocument();
    expect(screen.getByLabelText("Name")).toHaveAccessibleDescription("Enter a name.");
    expect(screen.getByLabelText("Name")).toBeInvalid();
    expect(writes(calls)).toEqual([]);
    expect(onOpenChange).not.toHaveBeenCalled();
  });

  it("suggests the industries already in use, each once and in order", async () => {
    mockApi({
      "GET /organizations": [
        organization({ id: 1, industry: "Retail" }),
        organization({ id: 2, industry: "Healthcare" }),
        organization({ id: 3, industry: "Retail" }),
        organization({ id: 4, industry: null }),
      ],
    });
    setup();
    const industry = screen.getByLabelText("Industry");
    const list = document.getElementById(industry.getAttribute("list") ?? "");
    await vi.waitFor(() => expect(list?.querySelectorAll("option")).toHaveLength(2));
    const suggestions = [...(list?.querySelectorAll("option") ?? [])].map((o) => o.value);
    expect(suggestions).toEqual(["Healthcare", "Retail"]);
  });

  it("fills in the organization and sends only what changed", async () => {
    const calls = mockApi({
      "GET /organizations": [harbor],
      "PATCH /organizations/7": (body: unknown) => ({ ...harbor, ...(body as object) }),
    });
    const { user, onOpenChange } = setup(harbor);
    const dialog = screen.getByRole("dialog", { name: "Edit organization" });
    expect(dialog).toHaveAccessibleDescription("Change the details for Harbor Health.");
    expect(screen.getByLabelText("Name")).toHaveValue("Harbor Health");
    expect(screen.getByLabelText("Website")).toHaveValue("harborhealth.example");
    expect(screen.getByLabelText("Industry")).toHaveValue("Healthcare");
    await user.type(screen.getByLabelText("Notes"), "Prefers email");
    await user.click(screen.getByRole("button", { name: "Save organization" }));
    expect(await screen.findByText("Saved Harbor Health")).toBeInTheDocument();
    expect(onOpenChange).toHaveBeenCalledWith(false);
    expect(writes(calls)).toEqual([
      { method: "PATCH", path: "/organizations/7", body: { notes: "Prefers email" } },
    ]);
  });

  it("closes without saving when nothing changed", async () => {
    const calls = mockApi({ "GET /organizations": [harbor] });
    const { user, onOpenChange } = setup(organization({ website: null, industry: null }));
    await user.click(screen.getByRole("button", { name: "Save organization" }));
    expect(onOpenChange).toHaveBeenCalledWith(false);
    expect(writes(calls)).toEqual([]);
  });

  it("closes on Cancel without saving", async () => {
    const calls = mockApi({ "GET /organizations": [] });
    const { user, onOpenChange } = setup();
    await user.type(screen.getByLabelText("Name"), "Harbor Health");
    await user.click(screen.getByRole("button", { name: "Cancel" }));
    expect(onOpenChange).toHaveBeenCalledWith(false);
    expect(writes(calls)).toEqual([]);
  });

  it("shows the server's message on the field it's about and stays open", async () => {
    mockApi({
      "GET /organizations": [],
      "POST /organizations": unprocessable("website", "Enter a website like harbor.example."),
    });
    const { user, onOpenChange } = setup();
    await user.type(screen.getByLabelText("Name"), "Harbor Health");
    await user.type(screen.getByLabelText("Website"), "not a site");
    await user.click(screen.getByRole("button", { name: "Add organization" }));
    expect(await screen.findByText("Enter a website like harbor.example.")).toBeInTheDocument();
    expect(screen.getByLabelText("Website")).toBeInvalid();
    expect(onOpenChange).not.toHaveBeenCalled();
  });

  it("shows the server's message when it's about no field in the form", async () => {
    mockApi({
      "GET /organizations": [],
      "POST /organizations": unprocessable("owner", "Choose an owner."),
    });
    const { user, onOpenChange } = setup();
    await user.type(screen.getByLabelText("Name"), "Harbor Health");
    await user.click(screen.getByRole("button", { name: "Add organization" }));
    expect(await screen.findByText("Choose an owner.")).toBeInTheDocument();
    expect(onOpenChange).not.toHaveBeenCalled();
  });

  it("says what failed when the save fails", async () => {
    mockApi({
      "GET /organizations": [],
      "POST /organizations": Response.json({ detail: "Server error" }, { status: 500 }),
    });
    const { user, onOpenChange } = setup();
    await user.type(screen.getByLabelText("Name"), "Harbor Health");
    await user.click(screen.getByRole("button", { name: "Add organization" }));
    expect(
      await screen.findByText("Couldn't save the organization. Try again."),
    ).toBeInTheDocument();
    expect(onOpenChange).not.toHaveBeenCalled();
  });
});
