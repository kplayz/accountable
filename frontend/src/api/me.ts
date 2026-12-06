import { useQuery } from "@tanstack/react-query";
import { api } from "@/api/client";

/** The signed-in person, and the date the backend counts as today (R24). */
export type Me = {
  id: string;
  name: string | null;
  email: string;
  today: string;
};

export function useMe() {
  return useQuery({
    queryKey: ["me"],
    queryFn: ({ signal }) => api<Me>("/me", { signal }),
  });
}

/** Today as YYYY-MM-DD from the backend, never the browser's own date. Undefined while it loads. */
export function useToday(): string | undefined {
  return useMe().data?.today;
}
