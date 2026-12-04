import { useMutation, useQuery } from "@tanstack/react-query";
import { api, reloadEverything } from "@/api/client";
import type {
  Organization,
  OrganizationDetail,
  OrganizationImpact,
  OrganizationInput,
  TimelineEntry,
} from "@/api/types";

export function useOrganizations() {
  return useQuery({
    queryKey: ["organizations"],
    queryFn: ({ signal }) => api<Organization[]>("/organizations", { signal }),
  });
}

export function useOrganization(id: number) {
  return useQuery({
    queryKey: ["organization", id],
    queryFn: ({ signal }) => api<OrganizationDetail>(`/organizations/${id}`, { signal }),
  });
}

export function useOrganizationTimeline(id: number) {
  return useQuery({
    queryKey: ["organization", id, "timeline"],
    queryFn: ({ signal }) => api<TimelineEntry[]>(`/organizations/${id}/timeline`, { signal }),
  });
}

export function useSaveOrganization() {
  return useMutation({
    mutationFn: ({ id, values }: { id?: number; values: Partial<OrganizationInput> }) =>
      id
        ? api<OrganizationDetail>(`/organizations/${id}`, { method: "PATCH", body: values })
        : api<OrganizationDetail>("/organizations", { method: "POST", body: values }),
    onSuccess: () => reloadEverything(),
  });
}

export const organizationImpact = (id: number) =>
  api<OrganizationImpact>(`/organizations/${id}/delete-impact`);
export const deleteOrganization = (id: number) =>
  api<void>(`/organizations/${id}`, { method: "DELETE" });
