import { describe, expect, it } from "vitest";
import tools from "../../../backend/copilot_tools.json";
import { CHANGES } from "@/copilot/changes";
import { LOOKUPS } from "@/copilot/lookups";
import { mockApi } from "@/test/api";
import { contact, deal, organization, timelineEntry } from "@/test/records";

const signal = new AbortController().signal;

async function run(tool: string, args: object) {
  const found = await LOOKUPS[tool].run(JSON.stringify(args), signal);
  return { line: found.line, result: found.result as Record<string, never> };
}

const names = (result: Record<string, unknown>) =>
  (result.records as { name: string }[]).map((r) => r.name);

// The test's today is Dec 3, 2026.
const DEALS = [
  deal({ id: 1, name: "Late one", close_date: "2026-11-20", value: 1000 }),
  deal({ id: 2, name: "This month", close_date: "2026-12-20", stage: "new", value: 2000 }),
  deal({ id: 3, name: "Won in November", close_date: "2026-11-01", stage: "won", value: 4000 }),
  deal({
    id: 4,
    name: "Next year",
    close_date: "2027-01-05",
    organization: { id: 2, name: "Harbor Health" },
    value: 8000,
  }),
];

describe("the deals lookup", () => {
  it.each([
    [{}, ["Won in November", "Late one", "This month", "Next year"], "Looked up deals"],
    [{ late: true }, ["Late one"], "Looked up late deals"],
    [{ stage: "new" }, ["This month"], "Looked up deals in New"],
    [{ organization: "harbor" }, ["Next year"], "Looked up deals at harbor"],
    [{ name: "MONTH" }, ["This month"], 'Looked up deals matching "MONTH"'],
    [
      { close_from: "2026-12-01", close_to: "2026-12-31" },
      ["This month"],
      "Looked up deals closing Dec 1 to Dec 31, 2026",
    ],
    [
      { close_from: "2026-12-21", close_to: "2027-01-31" },
      ["Next year"],
      "Looked up deals closing Dec 21, 2026 to Jan 31, 2027",
    ],
    [{ close_from: "2027-01-01" }, ["Next year"], "Looked up deals closing from Jan 1, 2027"],
    [{ close_to: "2026-11-01" }, ["Won in November"], "Looked up deals closing up to Nov 1, 2026"],
  ])("narrows by %o", async (args, found, line) => {
    mockApi({ "GET /deals": DEALS });
    const outcome = await run("find_deals", args);
    expect(names(outcome.result)).toEqual(found);
    expect(outcome.line).toBe(line);
  });

  it("gives at most 50, with how many matched and their total value", async () => {
    mockApi({ "GET /deals": Array.from({ length: 60 }, (_, i) => deal({ id: i + 1, value: 10 })) });
    const { result } = await run("find_deals", {});
    expect(result.records).toHaveLength(50);
    expect(result).toMatchObject({ matched: 60, total_value: 600 });
  });

  it("refuses arguments that don't fit", async () => {
    mockApi({});
    await expect(run("find_deals", { stage: "closed" })).rejects.toThrow("don't fit");
    await expect(run("find_deals", { colour: "red" })).rejects.toThrow("don't fit");
    await expect(run("find_deals", { close_from: "December" })).rejects.toThrow("YYYY-MM-DD");
  });

  it("takes a null as left out, which free models send", async () => {
    mockApi({ "GET /deals": DEALS });
    const { result } = await run("find_deals", { stage: null, late: null });
    expect(result.matched).toBe(4);
  });
});

describe("the other lookups", () => {
  it("narrows organizations by name and industry", async () => {
    mockApi({
      "GET /organizations": [
        organization({ name: "Northwind Traders", industry: "Retail" }),
        organization({ id: 2, name: "Harbor Health", industry: "Health" }),
      ],
    });
    const { result, line } = await run("find_organizations", { industry: "health", name: "har" });
    expect(names(result)).toEqual(["Harbor Health"]);
    expect(line).toBe('Looked up organizations in health matching "har"');
  });

  it.each([
    [{ status: "lead" }, ["Lee Lead"], "Looked up leads"],
    [{ status: "qualified" }, ["Dana Reyes"], "Looked up qualified contacts"],
    [{ organization: "northwind" }, ["Dana Reyes"], "Looked up contacts at northwind"],
  ])("narrows contacts by %o", async (args, found, line) => {
    mockApi({
      "GET /contacts": [
        contact(),
        contact({ id: 4, name: "Lee Lead", status: "lead", organization: null }),
      ],
    });
    const outcome = await run("find_contacts", args);
    expect(names(outcome.result)).toEqual(found);
    expect(outcome.line).toBe(line);
  });

  it("cuts long notes to 500 characters", async () => {
    mockApi({
      "GET /organizations/1": {
        ...organization({ notes: "x".repeat(600) }),
        contacts: [contact()],
        deals: [deal()],
      },
    });
    const { result, line } = await run("get_organization", { id: "1" });
    expect(result.notes).toBe(`${"x".repeat(500)}…`);
    expect(result).toMatchObject({ added_by: "Priya Shah", contacts: { matched: 1 } });
    expect(line).toBe("Read the organization Northwind Traders");
  });

  it("reads a contact, a deal, a timeline and the dashboard", async () => {
    mockApi({
      "GET /contacts/3": { ...contact(), main_contact_deals: [deal()] },
      "GET /deals/9": deal(),
      "GET /deals/9/timeline": [timelineEntry()],
      "GET /dashboard": {
        today: "2026-12-03",
        follow_ups: { overdue: [timelineEntry()], coming_up: [] },
        recent: [timelineEntry()],
      },
    });
    expect((await run("get_contact", { id: 3 })).line).toBe("Read the contact Dana Reyes");
    expect((await run("get_deal", { id: 9 })).line).toBe("Read the deal Website rebuild");

    const timeline = await run("get_timeline", { record: "deal", id: 9 });
    expect(timeline.line).toBe("Read the timeline of Website rebuild");
    expect(timeline.result).toMatchObject({ matched: 1 });

    const dashboard = await run("get_dashboard", {});
    expect(dashboard.result).toMatchObject({ follow_ups: { overdue: { matched: 1 } } });
  });

  it("says what it's doing, and what it couldn't do", () => {
    expect(LOOKUPS.find_deals.running("{}")).toBe("Looking up deals…");
    expect(LOOKUPS.find_contacts.failed("{}")).toBe("Couldn't look up contacts");
    expect(LOOKUPS.get_deal.running("{}")).toBe("Reading the deal…");
    expect(LOOKUPS.get_deal.failed("{}")).toBe("Couldn't read the deal");
  });
});

describe("the tool list the model is given", () => {
  const own = { ...LOOKUPS, ...CHANGES };

  it("has the same tools as the app runs", () => {
    expect(tools.map((t) => t.function.name).sort()).toEqual(Object.keys(own).sort());
  });

  it.each(tools.map((t) => [t.function.name, t.function.parameters] as const))(
    "gives %s the arguments the app checks",
    (name, parameters) => {
      const { shape } = own[name].args;
      expect(Object.keys(parameters.properties).sort()).toEqual(Object.keys(shape).sort());
      const required = Object.keys(shape).filter((key) => !shape[key].safeParse(undefined).success);
      expect([...parameters.required].sort()).toEqual(required.sort());
    },
  );
});
