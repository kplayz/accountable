import type { Contact, Deal, Organization, TimelineEntry } from "@/api/types";

/** Sample records as the API sends them. Pass only the fields a test cares about. */

export function organization(fields: Partial<Organization> = {}): Organization {
  return {
    id: 1,
    name: "Northwind Traders",
    website: "northwind.example",
    industry: "Retail",
    notes: null,
    contact_count: 0,
    open_deal_count: 0,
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
    ...fields,
  };
}
