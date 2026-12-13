import { z } from "zod";
import { api } from "@/api/client";
import type { Me } from "@/api/me";
import type { Contact, ContactDetail, Deal, OrganizationDetail, TimelineEntry } from "@/api/types";
import { day, id, readArguments, whole } from "@/copilot/args";
import { formatDay, formatWhen, inBoardWindow } from "@/lib/dates";
import { mainContactWarning } from "@/lib/mainContact";
import { money } from "@/lib/money";
import { EMAIL_RE, MAX_VALUE } from "@/lib/schemas";
import { STAGE_KEYS, stageName, STATUS_KEYS, statusInfo, usualProbability } from "@/lib/stages";

/**
 * The tools that change something. Each reads the records as they are, then makes the card and the
 * request from the same checked values, so the card says what will be sent (R29).
 */

export type CardRow = {
  label: string;
  /** The value now, on an edit. */
  from?: string;
  to: string;
  /** Money and percentages. */
  numeric?: boolean;
};

export type Card = {
  heading: string;
  /** The record the change is to, or for a move, the whole of it. */
  subject: string;
  rows: CardRow[];
  /** What else follows from it, such as a contact becoming a customer. */
  notes: string[];
};

export type Prepared = {
  card: Card;
  /** Sends the change the card describes, and gives back the saved record. */
  send: () => Promise<unknown>;
};

export type Change = {
  args: z.ZodObject;
  prepare: (json: string, signal: AbortSignal) => Promise<Prepared>;
};

function change<S extends z.ZodObject>(
  args: S,
  prepare: (given: z.output<S>, signal: AbortSignal) => Promise<Prepared>,
): Change {
  return {
    args,
    prepare: (json, signal) => prepare(readArguments(args, json), signal),
  };
}

const save = (method: "POST" | "PATCH", path: string, body: object) => () =>
  api<unknown>(path, { method, body });

const name = z.string().trim().min(1).max(200);
const text = z.string().trim();
const email = text.refine(
  (v) => v === "" || EMAIL_RE.test(v),
  "Use an email like dana@example.com.",
);

const NONE = "None";

/** A field's value as the card shows it. */
const shown = (value: string | null | undefined) => value || NONE;

type Field = {
  key: string;
  label: string;
  numeric?: boolean;
  show?: (value: never) => string;
};

const show = (field: Field, value: unknown) =>
  field.show && value != null && value !== ""
    ? field.show(value as never)
    : shown(value as string | null | undefined);

/** A row for each field given, for a new record. */
function newRows(fields: Field[], values: Record<string, unknown>): CardRow[] {
  return fields
    .filter((f) => values[f.key] !== undefined && values[f.key] !== "")
    .map((f) => ({ label: f.label, to: show(f, values[f.key]), numeric: f.numeric }));
}

/** The values that differ from the record, with a row for each. */
function changed(fields: Field[], values: Record<string, unknown>, record: object) {
  const before = record as Record<string, unknown>;
  const body: Record<string, unknown> = {};
  const rows: CardRow[] = [];
  for (const field of fields) {
    const value = values[field.key];
    if (value === undefined) continue;
    // A blank is saved as nothing, so it matches a field that's already empty.
    if ((value === "" ? null : value) === before[field.key]) continue;
    body[field.key] = value;
    rows.push({
      label: field.label,
      from: show(field, before[field.key]),
      to: show(field, value),
      numeric: field.numeric,
    });
  }
  return { body, rows };
}

function refuseNoChange(rows: CardRow[]) {
  if (rows.length === 0) throw new Error("Nothing would change: the record already says that.");
}

// Organizations

const ORGANIZATION_FIELDS: Field[] = [
  { key: "name", label: "Name" },
  { key: "website", label: "Website" },
  { key: "industry", label: "Industry" },
  { key: "notes", label: "Notes" },
];
const organizationValues = {
  website: text.optional(),
  industry: text.optional(),
  notes: text.optional(),
};

const addOrganization = change(z.strictObject({ name, ...organizationValues }), async (values) => ({
  card: {
    heading: "Add organization",
    subject: values.name,
    rows: newRows(ORGANIZATION_FIELDS, values),
    notes: [],
  },
  send: save("POST", "/organizations", values),
}));

const editOrganization = change(
  z.strictObject({ id, name: name.optional(), ...organizationValues }),
  async ({ id: recordId, ...values }, signal) => {
    const record = await api<OrganizationDetail>(`/organizations/${recordId}`, { signal });
    const { body, rows } = changed(ORGANIZATION_FIELDS, values, record);
    refuseNoChange(rows);
    return {
      card: { heading: "Edit organization", subject: record.name, rows, notes: [] },
      send: save("PATCH", `/organizations/${recordId}`, body),
    };
  },
);

// Contacts

const contactValues = {
  email: email.optional(),
  phone: text.optional(),
  job_title: text.optional(),
  /** 0 for none. */
  organization_id: whole.optional(),
  status: z.enum(STATUS_KEYS).optional(),
};

/** The name of the organization with this id, or "None". */
async function organizationName(organizationId: number | null, signal: AbortSignal) {
  if (organizationId === null) return NONE;
  const found = await api<OrganizationDetail>(`/organizations/${organizationId}`, { signal });
  return found.name;
}

/** The contact's fields, with the organization as a name, which is what the card shows. */
function contactFields(organization: string): Field[] {
  return [
    { key: "name", label: "Name" },
    { key: "email", label: "Email" },
    { key: "phone", label: "Phone" },
    { key: "job_title", label: "Job title" },
    { key: "organization_id", label: "Organization", show: () => organization },
    { key: "status", label: "Status", show: (v: Contact["status"]) => statusInfo(v).name },
  ];
}

const addContact = change(z.strictObject({ name, ...contactValues }), async (given, signal) => {
  const values = { ...given, organization_id: given.organization_id || undefined };
  const organization = await organizationName(values.organization_id ?? null, signal);
  return {
    card: {
      heading: "Add contact",
      subject: values.name,
      rows: newRows(contactFields(organization), values),
      notes: [],
    },
    send: save("POST", "/contacts", values),
  };
});

const editContact = change(
  z.strictObject({ id, name: name.optional(), ...contactValues }),
  async ({ id: recordId, ...given }, signal) => {
    const record = await api<ContactDetail>(`/contacts/${recordId}`, { signal });
    const organizationId =
      given.organization_id === undefined ? undefined : given.organization_id || null;
    const values = { ...given, organization_id: organizationId };
    const current = record.organization?.id ?? null;
    const organization =
      organizationId === undefined ? NONE : await organizationName(organizationId, signal);
    const fields = contactFields(organization);
    const { body, rows } = changed(fields, values, { ...record, organization_id: current });
    refuseNoChange(rows);
    const organizationRow = rows.find((row) => row.label === "Organization");
    if (organizationRow) organizationRow.from = record.organization?.name ?? NONE;
    const warning =
      organizationId === undefined
        ? null
        : mainContactWarning(
            record.name,
            record.organization,
            organizationId,
            record.main_contact_deals,
          );
    return {
      card: {
        heading: "Edit contact",
        subject: record.name,
        rows,
        notes: warning ? [warning] : [],
      },
      send: save("PATCH", `/contacts/${recordId}`, body),
    };
  },
);

// Deals

const value = whole.pipe(z.number().max(MAX_VALUE));
const percent = whole.pipe(z.number().max(100));
const dealValues = {
  organization_id: id.optional(),
  /** 0 for none. */
  main_contact_id: whole.optional(),
  stage: z.enum(STAGE_KEYS).optional(),
  value: value.optional(),
  probability: percent.optional(),
  close_date: day.optional(),
};

function dealFields(organization: string, mainContact: string): Field[] {
  return [
    { key: "name", label: "Name" },
    { key: "organization_id", label: "Organization", show: () => organization },
    { key: "main_contact_id", label: "Main contact", show: () => mainContact },
    { key: "stage", label: "Stage", show: stageName },
    { key: "value", label: "Value", numeric: true, show: money },
    {
      key: "probability",
      label: "Probability",
      numeric: true,
      show: (v: number) => `${v}%`,
    },
    { key: "close_date", label: "Close date", show: formatDay },
  ];
}

/** What follows from a deal reaching a stage: a new customer (R6), and the board's window (R8). */
async function stageNotes(
  stage: Deal["stage"],
  mainContactId: number | null,
  closeDate: string,
  signal: AbortSignal,
): Promise<string[]> {
  if (stage !== "won" && stage !== "lost") return [];
  const notes: string[] = [];
  if (stage === "won" && mainContactId !== null) {
    const contact = await api<ContactDetail>(`/contacts/${mainContactId}`, { signal });
    if (contact.status !== "customer") notes.push(`${contact.name} will become a customer.`);
  }
  const me = await api<Me>("/me", { signal });
  const offBoard = inBoardWindow(closeDate, me.today)
    ? ""
    : " That's more than 30 days ago, so the deal won't show on the board.";
  notes.push(`The close date is ${formatDay(closeDate)}.${offBoard}`);
  return notes;
}

async function contactName(contactId: number | null, signal: AbortSignal) {
  if (contactId === null) return NONE;
  return (await api<ContactDetail>(`/contacts/${contactId}`, { signal })).name;
}

const addDeal = change(
  z.strictObject({
    name,
    ...dealValues,
    organization_id: id,
    stage: z.enum(STAGE_KEYS),
    value,
    close_date: day,
  }),
  async (given, signal) => {
    const values = {
      ...given,
      main_contact_id: given.main_contact_id || undefined,
      probability: given.probability ?? usualProbability(given.stage),
    };
    const mainContactId = values.main_contact_id ?? null;
    const [organization, mainContact, notes] = await Promise.all([
      organizationName(values.organization_id, signal),
      contactName(mainContactId, signal),
      stageNotes(values.stage, mainContactId, values.close_date, signal),
    ]);
    return {
      card: {
        heading: "Add deal",
        subject: values.name,
        rows: newRows(dealFields(organization, mainContact), values),
        notes,
      },
      send: save("POST", "/deals", values),
    };
  },
);

type DealChanges = z.output<z.ZodObject<typeof dealValues>> & { name?: string };

/** What an edit will send for a deal: the arguments, with what the rules add to them. */
function dealEdit(record: Deal, given: DealChanges) {
  const stage = given.stage ?? record.stage;
  const moving = stage !== record.stage;
  const organizationId = given.organization_id ?? record.organization.id;
  // R11: a new organization clears the main contact, unless one there is chosen with it.
  const kept = organizationId === record.organization.id ? (record.main_contact?.id ?? null) : null;
  const mainContactId = given.main_contact_id === undefined ? kept : given.main_contact_id || null;
  // R3: sent with the move, so the card and the request can't differ.
  const usual = moving ? usualProbability(stage) : undefined;
  return {
    stage,
    moving,
    organizationId,
    mainContactId,
    closeDate: given.close_date ?? record.close_date,
    values: {
      ...given,
      main_contact_id: mainContactId,
      probability: given.probability ?? usual,
    },
  };
}

/** The card's rows and the request's body: what differs from the deal as it is. */
async function dealChanges(record: Deal, edit: ReturnType<typeof dealEdit>, signal: AbortSignal) {
  const [organization, mainContact] = await Promise.all([
    organizationName(edit.organizationId, signal),
    contactName(edit.mainContactId, signal),
  ]);
  const before = {
    ...record,
    organization_id: record.organization.id,
    main_contact_id: record.main_contact?.id ?? null,
  };
  const { body, rows } = changed(dealFields(organization, mainContact), edit.values, before);
  refuseNoChange(rows);
  for (const row of rows) {
    if (row.label === "Organization") row.from = record.organization.name;
    if (row.label === "Main contact") row.from = record.main_contact?.name ?? NONE;
  }
  return { body, rows };
}

const editDeal = change(
  z.strictObject({ id, name: name.optional(), ...dealValues }),
  async ({ id: recordId, ...given }, signal) => {
    const record = await api<Deal>(`/deals/${recordId}`, { signal });
    const edit = dealEdit(record, given);
    const { body, rows } = await dealChanges(record, edit, signal);
    const notes = edit.moving
      ? await stageNotes(edit.stage, edit.mainContactId, edit.closeDate, signal)
      : [];
    const onlyMoving = edit.moving && Object.keys(given).every((key) => key === "stage");
    const move = `${record.name}: ${stageName(record.stage)} to ${stageName(edit.stage)}`;
    return {
      card: onlyMoving
        ? {
            heading: "Move deal",
            subject: move,
            rows: rows.filter((row) => row.label !== "Stage"),
            notes,
          }
        : { heading: "Edit deal", subject: record.name, rows, notes },
      send: save("PATCH", `/deals/${recordId}`, body),
    };
  },
);

// Activities

const KINDS = ["note", "call", "email"] as const;
const KIND_NAMES = { note: "Note", call: "Call", email: "Email" };

const when = z
  .string()
  .refine((v) => !Number.isNaN(Date.parse(v)), "Use a date and time such as 2026-12-03T14:30:00.");

/** The contact or deal an entry is on. */
const onRecord = { contact_id: id.optional(), deal_id: id.optional() };

async function recordOf(
  { contact_id, deal_id }: { contact_id?: number; deal_id?: number },
  signal: AbortSignal,
) {
  if ((contact_id === undefined) === (deal_id === undefined)) {
    throw new Error("Give one of contact_id and deal_id.");
  }
  const kind = deal_id === undefined ? "contact" : "deal";
  const path = `/${kind}s/${deal_id ?? contact_id}`;
  const found = await api<{ name: string }>(path, { signal });
  return { path, subject: `On the ${kind} ${found.name}` };
}

const followUp = z.union([day, z.literal("")]);

const logActivity = change(
  z.strictObject({
    ...onRecord,
    kind: z.enum(KINDS),
    description: text.min(1),
    occurred_at: when.optional(),
    follow_up_date: followUp.optional(),
  }),
  async (given, signal) => {
    const [{ subject }, me] = await Promise.all([
      recordOf(given, signal),
      api<Me>("/me", { signal }),
    ]);
    const occurred_at = (
      given.occurred_at ? new Date(given.occurred_at) : new Date()
    ).toISOString();
    const values = {
      ...given,
      occurred_at,
      follow_up_date: given.follow_up_date || null,
    };
    const rows: CardRow[] = [
      { label: "Type", to: KIND_NAMES[values.kind] },
      { label: "Text", to: values.description },
      { label: "When", to: formatWhen(occurred_at, me.today) },
    ];
    if (values.follow_up_date) {
      rows.push({ label: "Follow up", to: formatDay(values.follow_up_date) });
    }
    return {
      card: { heading: `Log ${values.kind}`, subject, rows, notes: [] },
      send: save("POST", "/activities", values),
    };
  },
);

function entryFields(today: string): Field[] {
  return [
    { key: "kind", label: "Type", show: (v: keyof typeof KIND_NAMES) => KIND_NAMES[v] },
    { key: "description", label: "Text" },
    { key: "occurred_at", label: "When", show: (v: string) => formatWhen(v, today) },
    { key: "follow_up_date", label: "Follow up", show: formatDay },
    {
      key: "follow_up_done",
      label: "Follow-up done",
      show: (v: boolean) => (v ? "Yes" : "No"),
    },
  ];
}

const editActivity = change(
  z.strictObject({
    id,
    ...onRecord,
    kind: z.enum(KINDS).optional(),
    description: text.min(1).optional(),
    occurred_at: when.optional(),
    follow_up_date: followUp.optional(),
    follow_up_done: z.boolean().optional(),
  }),
  async ({ id: entryId, contact_id, deal_id, ...given }, signal) => {
    const [{ path, subject }, me] = await Promise.all([
      recordOf({ contact_id, deal_id }, signal),
      api<Me>("/me", { signal }),
    ]);
    const entries = await api<TimelineEntry[]>(`${path}/timeline`, { signal });
    const entry = entries.find((e) => e.id === entryId);
    if (!entry || !(entry.kind in KIND_NAMES)) {
      throw new Error("There's no note, call or email with that id on that record.");
    }
    const values = {
      ...given,
      occurred_at: given.occurred_at && new Date(given.occurred_at).toISOString(),
      follow_up_date: given.follow_up_date === "" ? null : given.follow_up_date,
    };
    // The API keeps times to the second, without milliseconds.
    const before = { ...entry, occurred_at: new Date(entry.occurred_at).toISOString() };
    const { body, rows } = changed(entryFields(me.today), values, before);
    refuseNoChange(rows);
    const noun = KIND_NAMES[entry.kind as keyof typeof KIND_NAMES].toLowerCase();
    const onlyDone = Object.keys(body).join() === "follow_up_done";
    const heading = onlyDone
      ? `Mark follow-up ${body.follow_up_done ? "done" : "not done"}`
      : `Edit ${noun}`;
    // Marking a follow-up shows which entry it is.
    if (onlyDone) rows.unshift({ label: "Text", to: entry.description });
    return {
      card: { heading, subject, rows, notes: [] },
      send: save("PATCH", `/activities/${entryId}`, body),
    };
  },
);

export const CHANGES: Record<string, Change> = {
  add_organization: addOrganization,
  edit_organization: editOrganization,
  add_contact: addContact,
  edit_contact: editContact,
  add_deal: addDeal,
  edit_deal: editDeal,
  log_activity: logActivity,
  edit_activity: editActivity,
};
