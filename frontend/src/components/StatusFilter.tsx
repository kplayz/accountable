import { useSearchParams } from "react-router";
import type { Contact } from "@/api/types";
import { STATUSES, type Status } from "@/lib/stages";
import { cn } from "@/lib/utils";

const KEYS = STATUSES.map((s) => s.key) as string[];

/** The status in the address (`?status=customer`), or null for All. */
export function useStatusParam(): [Status | null, (next: Status | null) => void] {
  const [params, setParams] = useSearchParams();
  const raw = params.get("status");
  const status = raw && KEYS.includes(raw) ? (raw as Status) : null;
  // flushSync shows the new filter at once. The router otherwise applies it as a transition, which
  // React puts behind the next click: a quick click on Add contact would then open with the old
  // filter's status, and the form keeps the status it opened with.
  const setStatus = (next: Status | null) =>
    setParams(
      (current) => {
        const out = new URLSearchParams(current);
        if (next) out.set("status", next);
        else out.delete("status");
        return out;
      },
      { replace: true, flushSync: true },
    );
  return [status, setStatus];
}

/** All, Leads, Qualified and Customers, each with its count. The choice is kept in `?status=`. */
export function StatusFilter({ contacts }: { contacts: Pick<Contact, "status">[] }) {
  const [status, setStatus] = useStatusParam();
  const choices: { key: Status | null; label: string; count: number }[] = [
    { key: null, label: "All", count: contacts.length },
    ...STATUSES.map((s) => ({
      key: s.key,
      label: s.plural,
      count: contacts.filter((c) => c.status === s.key).length,
    })),
  ];

  return (
    <div role="group" aria-label="Filter by status" className="flex flex-wrap gap-1.5">
      {choices.map((choice) => {
        const active = choice.key === status;
        return (
          <button
            key={choice.label}
            type="button"
            aria-pressed={active}
            onClick={() => setStatus(choice.key)}
            className={cn(
              "inline-flex h-10 items-center gap-2 rounded-full px-4 text-[13px] font-semibold transition-colors",
              active ? "bg-ink text-on-ink" : "bg-page text-ink hover:bg-slot",
            )}
          >
            {choice.label}{" "}
            <span className={cn("num text-small", active ? "text-on-ink-muted" : "text-ink-muted")}>
              {choice.count.toLocaleString("en-US")}
            </span>
          </button>
        );
      })}
    </div>
  );
}
