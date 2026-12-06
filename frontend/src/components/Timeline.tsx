import { ArrowRight, FileText, Mail, Pencil, Phone, Trash2, UserCheck } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { useMarkFollowUp } from "@/api/activities";
import type { TimelineEntry } from "@/api/types";
import { ActivityDialog } from "@/components/ActivityForm";
import { ConfirmDelete } from "@/components/ConfirmDelete";
import { RecordLink } from "@/components/RecordLink";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { dueLabel, followUpState, formatDay, formatWhen, overdueLabel } from "@/lib/dates";
import { stageInfo } from "@/lib/stages";
import { cn } from "@/lib/utils";

const MANUAL = new Set(["note", "call", "email"]);

export function isManual(entry: TimelineEntry): boolean {
  return MANUAL.has(entry.kind);
}

/** Notes, calls and emails: a light grey tile with a Midnight icon, as in the mockup. */
const OTHER_CHIP = "bg-lost-tint text-ink";

/** An icon for each kind of entry. Stage moves take the color of the stage they moved to. */
export function EntryIcon({ entry }: { entry: TimelineEntry }) {
  const base = "grid size-8 shrink-0 place-items-center rounded-control [&_svg]:size-4";
  if (entry.kind === "stage_change") {
    const chip = entry.to_stage ? stageInfo(entry.to_stage).chip : OTHER_CHIP;
    return (
      <span aria-hidden className={cn(base, chip)}>
        <ArrowRight />
      </span>
    );
  }
  if (entry.kind === "became_customer") {
    return (
      <span aria-hidden className={cn(base, "bg-sea-tint text-sea-ink")}>
        <UserCheck />
      </span>
    );
  }
  const Icon = entry.kind === "call" ? Phone : entry.kind === "email" ? Mail : FileText;
  return (
    <span aria-hidden className={cn(base, OTHER_CHIP)}>
      <Icon />
    </span>
  );
}

/** When an entry happened, then who added it after a "·" (2.5, R25). */
export function EntryWhen({ entry, today }: { entry: TimelineEntry; today: string }) {
  return (
    <span>
      <time dateTime={entry.occurred_at}>{formatWhen(entry.occurred_at, today)}</time>
      {entry.created_by && (
        <>
          {" "}
          <span aria-hidden>·</span> {entry.created_by.name}
        </>
      )}
    </span>
  );
}

/** The contact or deal an entry is on, as a link. */
export function EntryRecord({ entry }: { entry: TimelineEntry }) {
  if (entry.deal) return <RecordLink kind="deal" record={entry.deal} />;
  if (entry.contact) return <RecordLink kind="contact" record={entry.contact} />;
  return null;
}

/** The follow-up box. Marking one done hides it from the dashboard; on a timeline it can be undone. */
export function FollowUpBox({ entry, className }: { entry: TimelineEntry; className?: string }) {
  const mark = useMarkFollowUp();
  return (
    <Checkbox
      checked={entry.follow_up_done}
      disabled={mark.isPending}
      aria-label={
        entry.follow_up_done
          ? `Mark not done: ${entry.description}`
          : `Mark done: ${entry.description}`
      }
      className={className}
      onCheckedChange={(checked) =>
        mark.mutate(
          { id: entry.id, done: checked === true },
          { onError: () => toast.error("Couldn't update the follow-up. Try again.") },
        )
      }
    />
  );
}

function FollowUpLine({ entry, today }: { entry: TimelineEntry; today: string }) {
  if (!entry.follow_up_date) return null;
  const state = followUpState(entry, today);
  const date = entry.follow_up_date;
  const due = dueLabel(date, today);
  let text: string;
  if (entry.follow_up_done) text = `Follow-up on ${formatDay(date)} done`;
  else if (state === "overdue")
    text = `Follow up by ${formatDay(date)}, ${overdueLabel(date, today)}`;
  else if (due === "Today" || due === "Tomorrow") text = `Follow up ${due.toLowerCase()}`;
  else text = `Follow up on ${formatDay(date)}`;
  return (
    <div className="mt-2 flex items-center gap-2">
      <FollowUpBox entry={entry} />
      <span
        className={cn(
          "text-[13px]",
          state === "overdue" ? "font-medium text-rasp-ink" : "text-ink-muted",
          entry.follow_up_done && "line-through decoration-ink-muted/60",
        )}
      >
        {text}
      </span>
    </div>
  );
}

type Context = "contact" | "deal" | "organization";

/**
 * A record's timeline, newest first (R18 to R21). Notes, calls and emails have Edit and Delete,
 * except on the organization page, where the timeline is read-only. Automatic entries never do (R17).
 */
export function Timeline({
  entries,
  context,
  today,
}: {
  entries: TimelineEntry[];
  context: Context;
  today: string;
}) {
  const [editing, setEditing] = useState<TimelineEntry | null>(null);
  const [deleting, setDeleting] = useState<TimelineEntry | null>(null);
  const editable = context !== "organization";

  if (entries.length === 0) {
    return <p className="py-4 font-serif text-[19px] text-ink-muted italic">Nothing logged yet.</p>;
  }

  return (
    <>
      <ol className="grid gap-1" aria-label="Timeline">
        {entries.map((entry) => (
          <li
            key={entry.id}
            className="group flex gap-3 rounded-control px-2 py-2.5 -mx-2 hover:bg-hover"
          >
            <EntryIcon entry={entry} />
            <div className="min-w-0 flex-1">
              <p className="break-words whitespace-pre-line">{entry.description}</p>
              <p className="mt-0.5 flex flex-wrap items-baseline gap-x-2 text-[13px] text-ink-muted">
                {context !== "deal" && <EntryRecord entry={entry} />}
                <EntryWhen entry={entry} today={today} />
              </p>
              <FollowUpLine entry={entry} today={today} />
            </div>
            {editable && isManual(entry) && (
              <div className="flex shrink-0 items-start gap-0.5">
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label={`Edit ${entry.kind}`}
                  onClick={() => setEditing(entry)}
                >
                  <Pencil aria-hidden />
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label={`Delete ${entry.kind}`}
                  className="hover:text-rasp-ink"
                  onClick={() => setDeleting(entry)}
                >
                  <Trash2 aria-hidden />
                </Button>
              </div>
            )}
          </li>
        ))}
      </ol>
      <ActivityDialog
        open={editing !== null}
        onOpenChange={(open) => !open && setEditing(null)}
        entry={editing ?? undefined}
      />
      {deleting && (
        <ConfirmDelete
          open
          onOpenChange={(open) => !open && setDeleting(null)}
          kind="activity"
          record={{ id: deleting.id, name: deleting.kind }}
        />
      )}
    </>
  );
}
