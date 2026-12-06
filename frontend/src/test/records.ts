import type { Contact, Deal, Organization, PersonRef, Stamps, TimelineEntry } from "@/api/types";

/** Sample records as the API sends them. Pass only the fields a test cares about. */

/** Made-up people, as in the sample data (3.8). */
export const PRIYA: PersonRef = { id: "00000000-0000-4000-8000-000000000001", name: "Priya Shah" };
export const SAM: PersonRef = { id: "00000000-0000-4000-8000-000000000002", name: "Sam Okafor" };

/** Added by Priya Shah on Dec 1, 2026 and not changed since (R25). */
const stamps: Stamps = {
  created_at: "2026-12-01T17:00:00Z",
  created_by: PRIYA,
  updated_at: "2026-12-01T17:00:00Z",
  updated_by: PRIYA,
};

export function organization(fields: Partial<Organization> = {}): Organization {
  return {
    id: 1,
    name: "Northwind Traders",
    website: "northwind.example",
    industry: "Retail",
    notes: null,
    contact_count: 0,
    open_deal_count: 0,
    ...stamps,
    ...fields,
  };
}

export function contact(fields: Partial<Contact> = {}): Contact {
  return {
    id: 3,
    name: "Dana Reyes",
    email: "dana@northwind.example",
    phone: "555-0100",
    job_title: "Head of Operations",
    organization: { id: 1, name: "Northwind Traders" },
    status: "qualified",
    ...stamps,
    ...fields,
  };
}

export function deal(fields: Partial<Deal> = {}): Deal {
  return {
    id: 9,
    name: "Website rebuild",
    organization: { id: 1, name: "Northwind Traders" },
    main_contact: { id: 3, name: "Dana Reyes" },
    stage: "proposal",
    value: 48_000,
    probability: 50,
    close_date: "2026-12-20",
    position: 0,
    furthest_stage: "proposal",
    ...stamps,
    ...fields,
  };
}

export function timelineEntry(fields: Partial<TimelineEntry> = {}): TimelineEntry {
  return {
    id: 12,
    kind: "call",
    description: "Talked through the scope",
    occurred_at: "2026-12-01T22:15:00Z",
    follow_up_date: null,
    follow_up_done: false,
    contact: { id: 3, name: "Dana Reyes" },
    deal: null,
    from_stage: null,
    to_stage: null,
    ...stamps,
    ...fields,
  };
}
