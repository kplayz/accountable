import { z } from "zod";
import { STAGE_KEYS, STATUS_KEYS } from "@/lib/stages";

/** Zod schemas for the four forms, with the backend's limits. Inputs are strings until saved. */

export const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
export const MAX_VALUE = 100_000_000;

const name = z
  .string()
  .trim()
  .min(1, "Enter a name.")
  .max(200, "Use 200 characters or fewer.");

/** "$50,000" or "50000" as whole dollars, or null if it isn't one. */
export function parseDollars(text: string): number | null {
  const cleaned = text.replace(/[$,\s]/g, "");
  if (!/^\d+$/.test(cleaned)) return null;
  return Number(cleaned);
}

export function parsePercent(text: string): number | null {
  const cleaned = text.replace(/[%\s]/g, "");
  if (!/^\d+$/.test(cleaned)) return null;
  return Number(cleaned);
}

export const organizationSchema = z.object({
  name,
  website: z.string().trim().max(500, "Use 500 characters or fewer."),
  industry: z.string().trim().max(200, "Use 200 characters or fewer."),
  notes: z.string(),
});

export const contactSchema = z.object({
  name,
  email: z
    .string()
    .trim()
    .refine((v) => v === "" || EMAIL_RE.test(v), "Enter an email address like dana@example.com."),
  phone: z.string().trim().max(100, "Use 100 characters or fewer."),
  job_title: z.string().trim().max(200, "Use 200 characters or fewer."),
  organization_id: z.number().nullable(),
  status: z.enum(STATUS_KEYS),
});

export const dealSchema = z.object({
  name,
  organization_id: z
    .number()
    .nullable()
    .refine((v) => v !== null, "Choose an organization."),
  main_contact_id: z.number().nullable(),
  stage: z.enum(STAGE_KEYS),
  value: z.string().refine((v) => {
    const n = parseDollars(v);
    return n !== null && n <= MAX_VALUE;
  }, "Enter a whole dollar amount from $0 to $100,000,000."),
  probability: z.string().refine((v) => {
    const n = parsePercent(v);
    return n !== null && n <= 100;
  }, "Enter a whole percent from 0 to 100."),
  close_date: z.string().min(1, "Enter a close date."),
});

export const activitySchema = z.object({
  kind: z.enum(["note", "call", "email"], { error: "Choose note, call or email." }),
  description: z.string().trim().min(1, "Enter a description."),
  occurred_at: z.string().min(1, "Enter a date and time."),
  follow_up_date: z.string(),
});

export type OrganizationForm = z.infer<typeof organizationSchema>;
export type ContactForm = z.infer<typeof contactSchema>;
/** What the deal form holds while it's being filled in: the organization can still be empty. */
export type DealFormValues = z.input<typeof dealSchema>;
/** What the deal form gives once it passes, with an organization chosen. */
export type DealForm = z.output<typeof dealSchema>;
export type ActivityForm = z.infer<typeof activitySchema>;
