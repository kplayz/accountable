import type { ContactImpact, DealImpact, OrganizationImpact } from "@/api/types";

const UNDONE = "This can't be undone.";

function count(n: number, one: string, many: string): string {
  return `${n} ${n === 1 ? one : many}`;
}

/** "Delete Harbor Health? This also deletes its 4 deals and the 23 activities on them. ..." */
export function organizationDeleteText(name: string, impact: OrganizationImpact): string {
  const parts = [`Delete ${name}?`];
  if (impact.deals > 0) {
    let sentence = `This also deletes its ${count(impact.deals, "deal", "deals")}`;
    if (impact.activities > 0) {
      sentence += ` and the ${count(impact.activities, "activity", "activities")} on ${impact.deals === 1 ? "it" : "them"}`;
    }
    parts.push(`${sentence}.`);
  }
  if (impact.contacts_kept > 0) {
    parts.push(
      impact.contacts_kept === 1
        ? "Its 1 contact is kept, with no organization."
        : `Its ${impact.contacts_kept} contacts are kept, with no organization.`,
    );
  }
  parts.push(UNDONE);
  return parts.join(" ");
}

/** "Delete Dana Reyes? The 9 activities logged on this contact are deleted. ..." */
export function contactDeleteText(name: string, impact: ContactImpact): string {
  const parts = [`Delete ${name}?`];
  if (impact.activities > 0) {
    parts.push(
      impact.activities === 1
        ? "The 1 activity logged on this contact is deleted."
        : `The ${impact.activities} activities logged on this contact are deleted.`,
    );
  }
  if (impact.deals_kept > 0) {
    parts.push(
      impact.deals_kept === 1
        ? "The 1 deal where they're main contact is kept, with no main contact."
        : `The ${impact.deals_kept} deals where they're main contact are kept, with no main contact.`,
    );
  }
  parts.push(UNDONE);
  return parts.join(" ");
}

/** "Delete Website rebuild? The 5 activities logged on this deal are deleted. ..." */
export function dealDeleteText(name: string, impact: DealImpact): string {
  const parts = [`Delete ${name}?`];
  if (impact.activities > 0) {
    parts.push(
      impact.activities === 1
        ? "The 1 activity logged on this deal is deleted."
        : `The ${impact.activities} activities logged on this deal are deleted.`,
    );
  }
  parts.push(UNDONE);
  return parts.join(" ");
}

/** "Delete this note? This can't be undone." */
export function activityDeleteText(kind: string): string {
  return `Delete this ${kind}? ${UNDONE}`;
}
