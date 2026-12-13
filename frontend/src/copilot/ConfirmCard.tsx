import { useId } from "react";
import { Button } from "@/components/ui/button";
import type { Card } from "@/copilot/changes";
import type { CardState } from "@/copilot/conversation";
import { cn } from "@/lib/utils";

/** What a change will do, with Confirm and Cancel. Nothing is sent until Confirm (R29). */
export function ConfirmCard({
  card,
  state,
  error,
  onConfirm,
  onCancel,
}: {
  card: Card;
  state: CardState;
  error?: string;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  const headingId = useId();
  return (
    <section aria-labelledby={headingId} className="rounded-heading bg-page p-3">
      <h3 id={headingId} className="font-semibold">
        {card.heading}
      </h3>
      <p className="mt-0.5 break-words">{card.subject}</p>
      {card.rows.length > 0 && (
        <dl className="mt-2 grid gap-1">
          {card.rows.map((row) => (
            <div key={row.label} className="break-words">
              <dt className="inline text-ink-muted">{row.label}: </dt>
              <dd className={cn("inline whitespace-pre-wrap", row.numeric && "num")}>
                {row.from === undefined ? row.to : `${row.from} to ${row.to}`}
              </dd>
            </div>
          ))}
        </dl>
      )}
      {card.notes.map((note) => (
        <p key={note} className="mt-2">
          {note}
        </p>
      ))}
      {(state === "waiting" || state === "saving") && (
        <div className="mt-3 flex gap-2">
          <Button size="sm" disabled={state === "saving"} onClick={onConfirm}>
            Confirm
          </Button>
          <Button size="sm" variant="onPage" disabled={state === "saving"} onClick={onCancel}>
            Cancel
          </Button>
        </div>
      )}
      {state === "done" && <p className="mt-3 font-semibold text-sea-ink">Done</p>}
      {state === "cancelled" && <p className="mt-3 text-ink-muted">Cancelled. Nothing changed.</p>}
      {state === "failed" && <p className="mt-3 text-rasp-ink">{error}</p>}
    </section>
  );
}
