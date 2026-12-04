import { useMutation, useQuery } from "@tanstack/react-query";
import { api, reloadEverything } from "@/api/client";
import type {
  Contact,
  ContactDetail,
  ContactImpact,
  ContactInput,
  TimelineEntry,
} from "@/api/types";

/** Every contact. The status filter works on this list, so its counts come from the same data. */
export function useContacts() {
  return useQuery({
    queryKey: ["contacts"],
    queryFn: ({ signal }) => api<Contact[]>("/contacts", { signal }),
  });
}

export function useContact(id: number, enabled = true) {
  return useQuery({
    queryKey: ["contact", id],
    queryFn: ({ signal }) => api<ContactDetail>(`/contacts/${id}`, { signal }),
    enabled,
  });
}

export function useContactTimeline(id: number) {
  return useQuery({
    queryKey: ["contact", id, "timeline"],
    queryFn: ({ signal }) => api<TimelineEntry[]>(`/contacts/${id}/timeline`, { signal }),
  });
}

export function useSaveContact() {
  return useMutation({
    mutationFn: ({ id, values }: { id?: number; values: Partial<ContactInput> }) =>
      id
        ? api<ContactDetail>(`/contacts/${id}`, { method: "PATCH", body: values })
        : api<ContactDetail>("/contacts", { method: "POST", body: values }),
    onSuccess: () => reloadEverything(),
  });
}

export const contactImpact = (id: number) => api<ContactImpact>(`/contacts/${id}/delete-impact`);
export const deleteContact = (id: number) => api<void>(`/contacts/${id}`, { method: "DELETE" });
