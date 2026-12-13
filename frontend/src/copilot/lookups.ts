import { z } from "zod";
import { api } from "@/api/client";
import type { Me } from "@/api/me";
import type {
  Contact,
  ContactDetail,
  Dashboard,
  Deal,
  Organization,
  OrganizationDetail,
  TimelineEntry,
} from "@/api/types";
import { day, id, readArguments } from "@/copilot/args";
import {
  capped,
  history,
  trimContact,
  trimDeal,
  trimEntry,
  trimOrganization,
} from "@/copilot/trim";
import { formatDay, formatShortDay, isLate } from "@/lib/dates";
import { STAGE_KEYS, stageName, STATUS_KEYS, statusInfo } from "@/lib/stages";

/** The tools that only read. Each gives the model a result, and the panel a line in plain words. */

export type LineIcon = "search" | "record" | "dashboard";

type Found = { result: unknown; line: string };

export type Lookup = {
  icon: LineIcon;
  /** The argument schema, which a test holds against the list the model is given. */
  args: z.ZodObject;
  /** The line while it runs, and if it fails. */
  running: (json: string) => string;
  failed: (json: string) => string;
  run: (json: string, signal: AbortSignal) => Promise<Found>;
};

type Words = { running: string; failed: string };

function lookup<S extends z.ZodObject>(
  icon: LineIcon,
  args: S,
  words: Words | ((json: string) => Words),
  run: (given: z.output<S>, signal: AbortSignal) => Promise<Found>,
): Lookup {
  const wordsFor = typeof words === "function" ? words : () => words;
  return {
    icon,
    args,
    running: (json) => wordsFor(json).running,
    failed: (json) => wordsFor(json).failed,
    run: (json, signal) => run(readArguments(args, json), signal),
  };
}

function lookingUp(plural: string): Words {
  return { running: `Looking up ${plural}…`, failed: `Couldn't look up ${plural}` };
}

function reading(what: string): Words {
  return { running: `Reading ${what}…`, failed: `Couldn't read ${what}` };
}

const contains = (text: string | null | undefined, part: string | undefined) =>
  !part || (text ?? "").toLowerCase().includes(part.trim().toLowerCase());

const matching = (name: string | undefined) => (name ? ` matching "${name}"` : "");
const at = (organization: string | undefined) => (organization ? ` at ${organization}` : "");

function closing(from: string | undefined, to: string | undefined): string {
  if (from && to) {
    const sameYear = from.slice(0, 4) === to.slice(0, 4);
    return ` closing ${sameYear ? formatShortDay(from) : formatDay(from)} to ${formatDay(to)}`;
  }
  if (from) return ` closing from ${formatDay(from)}`;
  return to ? ` closing up to ${formatDay(to)}` : "";
}

const organizations = lookup(
  "search",
  z.strictObject({ name: z.string().optional(), industry: z.string().optional() }),
  lookingUp("organizations"),
  async ({ name, industry }, signal) => {
    const all = await api<Organization[]>("/organizations", { signal });
    const found = all.filter((o) => contains(o.name, name) && contains(o.industry, industry));
    return {
      result: capped(found, trimOrganization),
      line: `Looked up organizations${industry ? ` in ${industry}` : ""}${matching(name)}`,
    };
  },
);

const contacts = lookup(
  "search",
  z.strictObject({
    name: z.string().optional(),
    status: z.enum(STATUS_KEYS).optional(),
    organization: z.string().optional(),
  }),
  lookingUp("contacts"),
  async ({ name, status, organization }, signal) => {
    const all = await api<Contact[]>("/contacts", { signal });
    const found = all.filter(
      (c) =>
        contains(c.name, name) &&
        (!status || c.status === status) &&
        contains(c.organization?.name, organization),
    );
    const who = status ? statusInfo(status).plural.toLowerCase() : "contacts";
    const noun = status === "qualified" ? "qualified contacts" : who;
    return {
      result: capped(found, trimContact),
      line: `Looked up ${noun}${at(organization)}${matching(name)}`,
    };
  },
);

const deals = lookup(
  "search",
  z.strictObject({
    name: z.string().optional(),
    stage: z.enum(STAGE_KEYS).optional(),
    organization: z.string().optional(),
    close_from: day.optional(),
    close_to: day.optional(),
    late: z.boolean().optional(),
  }),
  lookingUp("deals"),
  async ({ name, stage, organization, close_from, close_to, late }, signal) => {
    const [all, me] = await Promise.all([
      api<Deal[]>("/deals", { signal }),
      api<Me>("/me", { signal }),
    ]);
    const found = all
      .filter(
        (d) =>
          contains(d.name, name) &&
          contains(d.organization.name, organization) &&
          (!stage || d.stage === stage) &&
          (!close_from || d.close_date >= close_from) &&
          (!close_to || d.close_date <= close_to) &&
          (!late || isLate(d, me.today)),
      )
      .sort((a, b) => a.close_date.localeCompare(b.close_date));
    const total_value = found.reduce((sum, d) => sum + d.value, 0);
    const inStage = stage ? ` in ${stageName(stage)}` : "";
    return {
      result: { ...capped(found, trimDeal), total_value },
      line:
        `Looked up ${late ? "late " : ""}deals${inStage}${at(organization)}` +
        `${matching(name)}${closing(close_from, close_to)}`,
    };
  },
);

const byId = z.strictObject({ id });

const organization = lookup("record", byId, reading("the organization"), async (given, signal) => {
  const found = await api<OrganizationDetail>(`/organizations/${given.id}`, { signal });
  return {
    result: {
      ...trimOrganization(found),
      ...history(found),
      contacts: capped(found.contacts, trimContact),
      deals: capped(found.deals, trimDeal),
    },
    line: `Read the organization ${found.name}`,
  };
});

const contact = lookup("record", byId, reading("the contact"), async (given, signal) => {
  const found = await api<ContactDetail>(`/contacts/${given.id}`, { signal });
  return {
    result: {
      ...trimContact(found),
      ...history(found),
      main_contact_deals: capped(found.main_contact_deals, trimDeal),
    },
    line: `Read the contact ${found.name}`,
  };
});

const deal = lookup("record", byId, reading("the deal"), async (given, signal) => {
  const found = await api<Deal>(`/deals/${given.id}`, { signal });
  return {
    result: { ...trimDeal(found), ...history(found) },
    line: `Read the deal ${found.name}`,
  };
});

const timeline = lookup(
  "record",
  z.strictObject({ record: z.enum(["organization", "contact", "deal"]), id }),
  reading("the timeline"),
  async (given, signal) => {
    const path = `/${given.record}s/${given.id}`;
    const [record, entries] = await Promise.all([
      api<{ name: string }>(path, { signal }),
      api<TimelineEntry[]>(`${path}/timeline`, { signal }),
    ]);
    return {
      result: capped(entries, trimEntry),
      line: `Read the timeline of ${record.name}`,
    };
  },
);

const dashboard = lookup(
  "dashboard",
  z.strictObject({}),
  reading("the dashboard"),
  async (_given, signal) => {
    const found = await api<Dashboard>("/dashboard", { signal });
    return {
      result: {
        ...found,
        follow_ups: {
          overdue: capped(found.follow_ups.overdue, trimEntry),
          coming_up: capped(found.follow_ups.coming_up, trimEntry),
        },
        recent: capped(found.recent, trimEntry),
      },
      line: "Read the dashboard",
    };
  },
);

export const LOOKUPS: Record<string, Lookup> = {
  find_organizations: organizations,
  find_contacts: contacts,
  find_deals: deals,
  get_organization: organization,
  get_contact: contact,
  get_deal: deal,
  get_timeline: timeline,
  get_dashboard: dashboard,
};
