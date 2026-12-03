import { useQuery } from "@tanstack/react-query";
import { api } from "@/api/client";
import type { Dashboard } from "@/api/types";

export function useDashboard() {
  return useQuery({
    queryKey: ["dashboard"],
    queryFn: ({ signal }) => api<Dashboard>("/dashboard", { signal }),
  });
}
