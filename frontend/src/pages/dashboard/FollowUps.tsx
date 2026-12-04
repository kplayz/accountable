import { useId, useState } from "react";
import type { TimelineEntry } from "@/api/types";
import { PanelHeader } from "@/components/Panel";
import { EntryRecord, FollowUpBox } from "@/components/Timeline";
import { dueLabel, formatShortDay, overdueLabel } from "@/lib/dates";
import { cn } from "@/lib/utils";

type Group = "overdue" | "coming_up";

function FollowUpItem({
  entry,
  group,
  today,
}: {
  entry: TimelineEntry;
  group: Group;
  today: string;
}) {
  const date = entry.follow_up_date!;
  return (
    <li className="flex items-start gap-3 py-[9px]">
      <FollowUpBox entry={entry} className="mt-0.5" />
      <div className="min-w-0 flex-1">
        <p className="break-words">{entry.description}</p>
        <p className="text-[13px]">
          <EntryRecord entry={entry} />
        </p>
      </div>
      <p className="text-right text-[13px] whitespace-nowrap text-ink-muted">
        {group === "overdue" ? (
          <>
            <time dateTime={date} className="font-semibold text-rasp-ink">
              {formatShortDay(date)}
            </time>
            <span className="block text-small text-rasp-ink">{overdueLabel(date, today)}</span>
          </>
        ) : (
          <time dateTime={date}>{dueLabel(date, today)}</time>
        )}
      </p>
    </li>
  );
}

/** One list, Overdue or Coming up, with its count. Long lists show a few, then "Show N more". */
function FollowUpGroup({
  title,
  group,
  entries,
  limit,
  empty,
  today,
}: {
  title: string;
  group: Group;
  entries: TimelineEntry[];
  limit: number;
  empty: string;
  today: string;
}) {
  const id = useId();
  const [all, setAll] = useState(false);
  const shown = all ? entries : entries.slice(0, limit);
  const hidden = entries.length - shown.length;
  return (
    <section aria-labelledby={id} className="mb-2.5">
      <h3 className="mt-1.5 mb-0.5 flex items-center gap-2 text-[13px] font-semibold">
        <span id={id}>{title}</span>
        <span
          className={cn(
            "num rounded-full px-2 py-px text-small",
            group === "overdue" ? "bg-rasp-tint text-rasp-ink" : "bg-ceru-tint text-ceru-ink",
          )}
        >
          {entries.length}
        </span>
      </h3>
      {entries.length === 0 ? (
        <p className="py-2 text-[13px] text-ink-muted">{empty}</p>
      ) : (
        <ul>
          {shown.map((entry) => (
            <FollowUpItem key={entry.id} entry={entry} group={group} today={today} />
          ))}
        </ul>
      )}
      {(hidden > 0 || all) && entries.length > limit && (
        <button
          type="button"
          onClick={() => setAll(!all)}
          className="mt-1 rounded-control text-[13px] font-semibold text-ceru-ink hover:underline"
        >
          {all ? "Show fewer" : `Show ${hidden} more`}
        </button>
      )}
    </section>
  );
}

/** R22: overdue follow-ups oldest first, then those coming up in the next 7 days, soonest first. */
export function FollowUps({
  followUps,
  today,
}: {
  followUps: { overdue: TimelineEntry[]; coming_up: TimelineEntry[] };
  today: string;
}) {
  return (
    <section aria-labelledby="follow-ups-heading" className="rounded-panel bg-panel px-6 py-[22px]">
      <PanelHeader id="follow-ups-heading" title="Follow-ups" />
      <FollowUpGroup
        title="Overdue"
        group="overdue"
        entries={followUps.overdue}
        limit={5}
        empty="Nothing overdue."
        today={today}
      />
      <FollowUpGroup
        title="Coming up"
        group="coming_up"
        entries={followUps.coming_up}
        limit={4}
        empty="Nothing due in the next 7 days."
        today={today}
      />
    </section>
  );
}
