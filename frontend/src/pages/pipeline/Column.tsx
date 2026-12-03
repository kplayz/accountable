import { useDroppable } from "@dnd-kit/core";
import { SortableContext, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { Plus } from "lucide-react";
import type { Deal } from "@/api/types";
import type { Totals } from "@/lib/board";
import { money } from "@/lib/money";
import { type Stage, stageInfo } from "@/lib/stages";
import { GhostDealCard, SortableDealCard } from "./DealCard";

const PREFIX = "column:";

/** Columns are drop targets too, so an empty column still takes a card. Their ids are strings. */
export function columnId(stage: Stage): string {
  return `${PREFIX}${stage}`;
}

export function columnStage(id: string): Stage {
  return id.slice(PREFIX.length) as Stage;
}

type Props = {
  stage: Stage;
  ids: number[];
  byId: Map<number, Deal>;
  totals: Totals;
  today: string;
  /** The held card's old place, faded, when it's over another column. */
  ghost: { deal: Deal; index: number } | null;
  onAdd: (stage: Stage) => void;
};

/**
 * One stage: a heading in the stage color with the number of deals, the column's figures, "Add
 * deal", and the cards. Open columns show expected revenue; Won and Lost show the last 30 days.
 */
export function Column({ stage, ids, byId, totals, today, ghost, onAdd }: Props) {
  const info = stageInfo(stage);
  const { setNodeRef } = useDroppable({ id: columnId(stage) });
  const cards = ids.flatMap((id) => {
    const deal = byId.get(id);
    return deal ? [<SortableDealCard key={id} deal={deal} today={today} />] : [];
  });
  if (ghost) {
    cards.splice(ghost.index, 0, <GhostDealCard key="ghost" deal={ghost.deal} today={today} />);
  }

  return (
    <section ref={setNodeRef} aria-label={`${info.name} column`} className="flex min-w-0 flex-col">
      <h2
        className="flex h-[42px] shrink-0 items-center justify-between rounded-heading px-3.5 text-[14px] font-semibold"
        style={{ background: info.headingFill, color: info.headingText }}
      >
        {info.name}
        <span className="num text-[13px]">
          {totals.count}
          <span className="sr-only"> {totals.count === 1 ? "deal" : "deals"}</span>
        </span>
      </h2>
      <p className="flex flex-col gap-px px-1 pt-2.5 pb-2 text-small text-ink-muted">
        <span className="num text-[13px] font-semibold text-ink">{money(totals.value)}</span>
        <span>{info.open ? `Expected ${money(totals.expected)}` : "Last 30 days"}</span>
      </p>
      <button
        type="button"
        onClick={() => onAdd(stage)}
        aria-label={`Add deal in ${info.name}`}
        className="mb-2 flex h-8 w-full items-center justify-center gap-1.5 rounded-control bg-ink/5 text-[13px] font-medium text-ink-muted transition-colors hover:bg-ink/10 hover:text-ink"
      >
        <Plus className="size-[15px]" aria-hidden="true" />
        Add deal
      </button>
      <SortableContext id={columnId(stage)} items={ids} strategy={verticalListSortingStrategy}>
        <div className="grid gap-1.5">{cards}</div>
      </SortableContext>
    </section>
  );
}
