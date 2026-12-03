import { useMutation } from "@tanstack/react-query";
import { api, reloadEverything } from "@/api/client";
import type { ActivityInput, TimelineEntry } from "@/api/types";

export function useSaveActivity() {
  return useMutation({
    mutationFn: ({ id, values }: { id?: number; values: Partial<ActivityInput> }) =>
      id
        ? api<TimelineEntry>(`/activities/${id}`, { method: "PATCH", body: values })
        : api<TimelineEntry>("/activities", { method: "POST", body: values }),
    onSuccess: () => reloadEverything(),
  });
}

/** Marks a follow-up done, or not done again. */
export function useMarkFollowUp() {
  return useMutation({
    mutationFn: ({ id, done }: { id: number; done: boolean }) =>
      api<TimelineEntry>(`/activities/${id}`, { method: "PATCH", body: { follow_up_done: done } }),
    onSuccess: () => reloadEverything(),
  });
}

export const deleteActivity = (id: number) => api<void>(`/activities/${id}`, { method: "DELETE" });
