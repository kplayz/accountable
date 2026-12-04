import type { UseQueryResult } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { ApiError } from "@/api/client";
import { EmptyState } from "@/components/EmptyState";
import { Button } from "@/components/ui/button";

/**
 * Shows the page once its data has loaded. While it loads, a quiet placeholder. If it fails,
 * "Couldn't load deals. Try again." with a button that tries again.
 */
export function QueryState<T>({
  query,
  what,
  children,
}: {
  query: UseQueryResult<T>;
  what: string;
  children: (data: T) => ReactNode;
}) {
  if (query.data !== undefined) return <>{children(query.data)}</>;
  if (query.isError) {
    if (query.error instanceof ApiError && query.error.status === 404) {
      return <EmptyState line={`This ${what} doesn't exist any more.`} />;
    }
    return (
      <div
        role="alert"
        className="flex items-center justify-between gap-4 rounded-panel bg-panel px-6 py-5"
      >
        <p>Couldn't load {what}. Try again.</p>
        <Button variant="secondary" onClick={() => query.refetch()}>
          Try again
        </Button>
      </div>
    );
  }
  return (
    <div aria-busy="true" className="rounded-panel bg-panel px-6 py-5 text-ink-muted">
      Loading {what}
    </div>
  );
}
