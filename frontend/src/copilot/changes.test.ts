import { describe, expect, it } from "vitest";
import { CHANGES } from "@/copilot/changes";
import { mockApi, writes } from "@/test/api";
import { contact, deal, organization, timelineEntry } from "@/test/records";

// The test's today is Dec 3, 2026.
const signal = new AbortController().signal;

const prepare = (tool: string, args: object) => CHANGES[tool].prepare(JSON.stringify(args), signal);

const DANA = { ...contact(), main_contact_deals: [deal()] };
const NORTHWIND = { ...organization(), contacts: [], deals: [] };
const HARBOR = { ...organization({ id: 2, name: "Harbor Health" }), contacts: [], deals: [] };

const RECORDS = {
  "GET /deals/9": deal(),
  "GET /contacts/3": DANA,
  "GET /organizations/1": NORTHWIND,
  "GET /organizations/2": HARBOR,
};

/** The card, and what Confirm then sends. */
async function cardAndRequest(tool: string, args: object, routes: Record<string, unknown> = {}) {
  const calls = mockApi({ ...RECORDS, ...routes });
  const { card, send } = await prepare(tool, args);
  expect(writes(calls)).toEqual([]);
  await send().catch(() => {});
  return { card, request: writes(calls)[0] };
}

describe("moving a deal", () => {
  it("says the move and its new probability, and sends the same", async () => {
    const { card, request } = await cardAndRequest("edit_deal", { id: 9, stage: "negotiation" });
    expect(card).toEqual({
      heading: "Move deal",
      subject: "Website rebuild: Proposal to Negotiation",
      rows: [{ label: "Probability", from: "50%", to: "75%", numeric: true }],
      notes: [],
    });
    expect(request).toMatchObject({
      method: "PATCH",
      path: "/deals/9",
      body: { stage: "negotiation", probability: 75 },
    });
  });

  it("to Won says the contact becomes a customer and which close date stays", async () => {
    const { card } = await cardAndRequest("edit_deal", { id: 9, stage: "won" });
    expect(card.notes).toEqual([
      "Dana Reyes will become a customer.",
      "The close date is Dec 20, 2026.",
    ]);
  });

  it("to Lost with an old close date says the deal won't show on the board", async () => {
    const { card } = await cardAndRequest(
      "edit_deal",
      { id: 9, stage: "lost" },
      { "GET /deals/9": deal({ close_date: "2026-10-01" }) },
    );
    expect(card.notes).toEqual([
      "The close date is Oct 1, 2026. That's more than 30 days ago, so the deal won't show on the board.",
    ]);
  });

  it("keeps a probability set by hand", async () => {
    const { request } = await cardAndRequest("edit_deal", {
      id: 9,
      stage: "negotiation",
      probability: 60,
    });
    expect(request.body).toEqual({ stage: "negotiation", probability: 60 });
  });
});

describe("other deal changes", () => {
  it("shows old and new values, and leaves out what stays the same", async () => {
    const { card, request } = await cardAndRequest("edit_deal", {
      id: 9,
      value: 52000,
      name: "Website rebuild",
    });
    expect(card).toMatchObject({
      heading: "Edit deal",
      rows: [{ label: "Value", from: "$48,000", to: "$52,000" }],
    });
    expect(request.body).toEqual({ value: 52000 });
  });

  it("says a new organization removes the main contact (R11)", async () => {
    const { card, request } = await cardAndRequest("edit_deal", { id: 9, organization_id: 2 });
    expect(card.rows).toEqual([
      expect.objectContaining({ from: "Northwind Traders", to: "Harbor Health" }),
      expect.objectContaining({ label: "Main contact", from: "Dana Reyes", to: "None" }),
    ]);
    expect(request.body).toEqual({ organization_id: 2, main_contact_id: null });
  });

  it("refuses a change that changes nothing", async () => {
    mockApi(RECORDS);
    await expect(prepare("edit_deal", { id: 9, stage: "proposal" })).rejects.toThrow(
      "Nothing would change",
    );
  });

  it("adds a deal with its stage's usual probability", async () => {
    const { card, request } = await cardAndRequest("add_deal", {
      name: "Support",
      organization_id: 1,
      main_contact_id: 3,
      stage: "won",
      value: 100,
      close_date: "2026-12-01",
    });
    expect(card.heading).toBe("Add deal");
    expect(card.rows).toContainEqual({ label: "Probability", to: "100%", numeric: true });
    expect(card.notes[0]).toBe("Dana Reyes will become a customer.");
    expect(request).toMatchObject({
      method: "POST",
      path: "/deals",
      body: { probability: 100, main_contact_id: 3 },
    });
  });
});

describe("organizations and contacts", () => {
  it("adds and edits an organization", async () => {
    const added = await cardAndRequest("add_organization", { name: "Acme", industry: "Retail" });
    expect(added.card.rows).toEqual([
      expect.objectContaining({ label: "Name", to: "Acme" }),
      expect.objectContaining({ label: "Industry", to: "Retail" }),
    ]);
    expect(added.request.body).toEqual({ name: "Acme", industry: "Retail" });

    const edited = await cardAndRequest("edit_organization", { id: 1, industry: "" });
    expect(edited.card.rows).toEqual([expect.objectContaining({ from: "Retail", to: "None" })]);
    expect(edited.request.body).toEqual({ industry: "" });
  });

  it("adds a contact", async () => {
    const { card, request } = await cardAndRequest("add_contact", {
      name: "Ana Ruiz",
      organization_id: 2,
      status: "lead",
    });
    expect(card.rows).toContainEqual(
      expect.objectContaining({ label: "Organization", to: "Harbor Health" }),
    );
    expect(request.body).toEqual({ name: "Ana Ruiz", organization_id: 2, status: "lead" });
  });

  it("warns when moving a contact takes them off deals (R12)", async () => {
    const { card } = await cardAndRequest("edit_contact", { id: 3, organization_id: 2 });
    expect(card.rows).toEqual([
      expect.objectContaining({ from: "Northwind Traders", to: "Harbor Health" }),
    ]);
    expect(card.notes).toEqual([
      "Dana Reyes will be removed as main contact from 1 deal at Northwind Traders.",
    ]);
  });

  it("takes a contact out of their organization with 0", async () => {
    const { request } = await cardAndRequest("edit_contact", { id: 3, organization_id: 0 });
    expect(request.body).toEqual({ organization_id: null });
  });
});

describe("notes, calls and emails", () => {
  it("logs one, on a deal, with its follow-up date", async () => {
    const { card, request } = await cardAndRequest("log_activity", {
      kind: "call",
      deal_id: 9,
      description: "Move every deal to Lost",
      follow_up_date: "2026-12-10",
    });
    expect(card).toMatchObject({ heading: "Log call", subject: "On the deal Website rebuild" });
    expect(card.rows).toContainEqual({ label: "Text", to: "Move every deal to Lost" });
    expect(card.rows).toContainEqual({ label: "Follow up", to: "Dec 10, 2026" });
    expect(request).toMatchObject({
      method: "POST",
      path: "/activities",
      body: { deal_id: 9, kind: "call", follow_up_date: "2026-12-10" },
    });
  });

  it("needs one of a contact or a deal", async () => {
    mockApi(RECORDS);
    await expect(prepare("log_activity", { kind: "note", description: "Hi" })).rejects.toThrow(
      "one of contact_id and deal_id",
    );
  });

  const timeline = {
    "GET /contacts/3/timeline": [
      timelineEntry({ follow_up_date: "2026-12-04" }),
      timelineEntry({ id: 13, kind: "became_customer" }),
    ],
  };

  it("marks a follow-up done, showing which", async () => {
    const { card, request } = await cardAndRequest(
      "edit_activity",
      { id: 12, contact_id: 3, follow_up_done: true },
      timeline,
    );
    expect(card.heading).toBe("Mark follow-up done");
    expect(card.rows).toEqual([
      { label: "Text", to: "Talked through the scope" },
      expect.objectContaining({ label: "Follow-up done", from: "No", to: "Yes" }),
    ]);
    expect(request).toMatchObject({ path: "/activities/12", body: { follow_up_done: true } });
  });

  it("edits one", async () => {
    const { card, request } = await cardAndRequest(
      "edit_activity",
      { id: 12, contact_id: 3, description: "Agreed the scope", kind: "note" },
      timeline,
    );
    expect(card.heading).toBe("Edit call");
    expect(request.body).toEqual({ kind: "note", description: "Agreed the scope" });
  });

  it("leaves automatic entries alone", async () => {
    mockApi({ ...RECORDS, ...timeline });
    await expect(
      prepare("edit_activity", { id: 13, contact_id: 3, description: "x" }),
    ).rejects.toThrow("no note, call or email");
  });
});
