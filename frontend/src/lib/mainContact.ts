import type { Deal } from "@/api/types";

/**
 * R12: the warning shown before a contact moves organization, such as
 * "Dana Reyes will be removed as main contact from 2 deals at Harbor Health."
 */
export function mainContactWarning(
  contactName: string,
  currentOrganization: { id: number; name: string } | null,
  newOrganizationId: number | null,
  mainContactDeals: Pick<Deal, "id" | "organization">[],
): string | null {
  if (!currentOrganization || newOrganizationId === currentOrganization.id) return null;
  const losing = mainContactDeals.filter((d) => d.organization.id !== newOrganizationId);
  if (losing.length === 0) return null;
  const deals = losing.length === 1 ? "1 deal" : `${losing.length} deals`;
  return `${contactName} will be removed as main contact from ${deals} at ${currentOrganization.name}.`;
}
