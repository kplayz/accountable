import { useMutation, useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { api, queryClient, reloadEverything } from "@/api/client";
import type { Deal, DealImpact, DealInput, TimelineEntry } from "@/api/types";
import { applyMove } from "@/lib/board";
import type { Stage } from "@/lib/stages";

export function useDeals() {
  return useQuery({
    queryKey: ["deals"],
    queryFn: ({ signal }) => api<Deal[]>("/deals", { signal }),
  });
}

export function useDeal(id: number) {
  return useQuery({
    queryKey: ["deal", id],
    queryFn: ({ signal }) => api<Deal>(`/deals/${id}`, { signal }),
  });
}

export function useDealTimeline(id: number) {
  return useQuery({
    queryKey: ["deal", id, "timeline"],
    queryFn: ({ signal }) => api<TimelineEntry[]>(`/deals/${id}/timeline`, { signal }),
  });
}

export function useSaveDeal() {
  return useMutation({
    mutationFn: ({ id, values }: { id?: number; values: Partial<DealInput> }) =>
      id
        ? api<Deal>(`/deals/${id}`, { method: "PATCH", body: values })
        : api<Deal>("/deals", { method: "POST", body: values }),
    onSuccess: () => reloadEverything(),
  });
}

export type MoveVariables = {
  id: number;
  stage: Stage;
  beforeId: number | null;
  /** Called once the move shows in the cache, so the board can drop its own copy of the columns. */
  onShown?: () => void;
};

/** A board move shows at once, then saves. If saving fails, the cards go back. */
export function useMoveDeal() {
  return useMutation({
    mutationFn: ({ id, stage, beforeId }: MoveVariables) =>
      api<Deal>(`/deals/${id}/move`, { method: "POST", body: { stage, before_id: beforeId } }),
    onMutate: async ({ id, stage, beforeId, onShown }) => {
      await queryClient.cancelQueries({ queryKey: ["deals"] });
      const previous = queryClient.getQueryData<Deal[]>(["deals"]);
      if (previous)
        queryClient.setQueryData<Deal[]>(["deals"], applyMove(previous, id, stage, beforeId));
      onShown?.();
      return { previous };
    },
    onError: (_error, _variables, context) => {
      if (context?.previous) queryClient.setQueryData(["deals"], context.previous);
      toast.error("Couldn't move the deal. Try again.");
    },
    onSettled: () => reloadEverything(),
  });
}

export const dealImpact = (id: number) => api<DealImpact>(`/deals/${id}/delete-impact`);
export const deleteDeal = (id: number) => api<void>(`/deals/${id}`, { method: "DELETE" });
