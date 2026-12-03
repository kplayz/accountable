import type { TimelineEntry } from "@/api/types";
import { PanelHeader } from "@/components/Panel";
import { EntryIcon, EntryRecord } from "@/components/Timeline";
import { formatWhen } from "@/lib/dates";

/** The latest 10 timeline entries from anywhere, automatic ones included. */
export function RecentActivity({ entries, today }: { entries: TimelineEntry[]; today: string }) {
  return (
    <section aria-labelledby="recent-heading" className="rounded-panel bg-panel px-6 py-[22px]">
      <PanelHeader id="recent-heading" title="Recent activity" />
      {entries.length === 0 ? (
        <p className="py-4 font-serif text-[19px] text-ink-muted italic">Nothing logged yet.</p>
      ) : (
        <ol>
          {entries.map((entry) => (
            <li key={entry.id} className="flex gap-3 py-[9px]">
              <EntryIcon entry={entry} />
              <div className="min-w-0 flex-1">
                <p className="break-words">{entry.description}</p>
                <p className="mt-px flex flex-wrap gap-x-2.5 gap-y-0.5 text-[13px] text-ink-muted">
                  <EntryRecord entry={entry} />
                  <time dateTime={entry.occurred_at}>{formatWhen(entry.occurred_at, today)}</time>
                </p>
              </div>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
