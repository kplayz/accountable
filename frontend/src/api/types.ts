import type { Stage, Status } from "@/lib/stages";

export type Ref = { id: number; name: string };

/** A person on a record: their display name, or their email when they have none (R26). */
export type PersonRef = { id: string; name: string };

/**
 * Who added a record and who last changed it, and when, as UTC timestamps (R25). The people are
 * null on a record from before sign-in.
 */
export type Stamps = {
  created_at: string;
  created_by: PersonRef | null;
  updated_at: string;
  updated_by: PersonRef | null;
};

export type Organization = Stamps & {
  id: number;
  name: string;
  website: string | null;
  industry: string | null;
  notes: string | null;
  contact_count: number;
  open_deal_count: number;
};

export type Contact = Stamps & {
  id: number;
  name: string;
  email: string | null;
  phone: string | null;
  job_title: string | null;
  organization: Ref | null;
  status: Status;
};

export type Deal = Stamps & {
  id: number;
  name: string;
  organization: Ref;
  main_contact: Ref | null;
  stage: Stage;
  value: number;
  probability: number;
  close_date: string;
  position: number;
  furthest_stage: Stage;
};

export type OrganizationDetail = Organization & { contacts: Contact[]; deals: Deal[] };
export type ContactDetail = Contact & { main_contact_deals: Deal[] };

export type ActivityKind = "note" | "call" | "email" | "stage_change" | "became_customer";
export type ManualKind = "note" | "call" | "email";

export type TimelineEntry = Stamps & {
  id: number;
  kind: ActivityKind;
  description: string;
  occurred_at: string;
  follow_up_date: string | null;
  follow_up_done: boolean;
  contact: Ref | null;
  deal: Ref | null;
  from_stage: Stage | null;
  to_stage: Stage | null;
};

export type OrganizationImpact = { deals: number; activities: number; contacts_kept: number };
export type ContactImpact = { activities: number; deals_kept: number };
export type DealImpact = { activities: number };

export type Figure = { value: number; count: number };

export type Dashboard = {
  today: string;
  open: Figure;
  expected: number;
  won_this_month: Figure;
  won_last_month: Figure;
  win_rate: { won: number; lost: number };
  months: { month: string; revenue: number; deals: number }[];
  funnel: { stage: Stage; value: number; count: number }[];
  follow_ups: { overdue: TimelineEntry[]; coming_up: TimelineEntry[] };
  recent: TimelineEntry[];
};

export type OrganizationInput = {
  name: string;
  website: string | null;
  industry: string | null;
  notes: string | null;
};
export type ContactInput = {
  name: string;
  email: string | null;
  phone: string | null;
  job_title: string | null;
  organization_id: number | null;
  status: Status;
};
export type DealInput = {
  name: string;
  organization_id: number;
  main_contact_id: number | null;
  stage: Stage;
  value: number;
  probability: number;
  close_date: string;
};
export type ActivityInput = {
  kind: ManualKind;
  description: string;
  occurred_at: string;
  follow_up_date: string | null;
  follow_up_done?: boolean;
  contact_id?: number | null;
  deal_id?: number | null;
};
