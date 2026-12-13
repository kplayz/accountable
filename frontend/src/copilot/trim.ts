import type { Contact, Deal, Organization, Stamps, TimelineEntry } from "@/api/types";

/** Records cut down to what the model needs: long text is shortened and lists are capped. */

export const MAX_RECORDS = 50;
export const MAX_TEXT = 500;

export function cut(text: string | null): string | null {
  return text && text.length > MAX_TEXT ? `${text.slice(0, MAX_TEXT)}…` : text;
}

/** At most 50 records, with how many there are in all. */
export function capped<T, S>(records: T[], trim: (record: T) => S) {
  return { matched: records.length, records: records.slice(0, MAX_RECORDS).map(trim) };
}

/** Who added it and who last changed it, as a record's page says (R25). */
export function history(record: Stamps) {
  return {
    added_by: record.created_by?.name,
    added_at: record.created_at,
    last_changed_by: record.updated_by?.name,
    last_changed_at: record.updated_at,
  };
}

export function trimOrganization(o: Organization) {
  const { id, name, website, industry, contact_count, open_deal_count } = o;
  return { id, name, website, industry, notes: cut(o.notes), contact_count, open_deal_count };
}

export function trimContact(c: Contact) {
  const { id, name, email, phone, job_title, organization, status } = c;
  return { id, name, email, phone, job_title, organization, status };
}

export function trimDeal(d: Deal) {
  const { id, name, organization, main_contact, stage, value, probability, close_date } = d;
  return { id, name, organization, main_contact, stage, value, probability, close_date };
}

export function trimEntry(e: TimelineEntry) {
  const { id, kind, occurred_at, follow_up_date, follow_up_done, contact, deal } = e;
  return {
    id,
    kind,
    description: cut(e.description),
    occurred_at,
    follow_up_date,
    follow_up_done,
    contact,
    deal,
    added_by: e.created_by?.name,
  };
}
