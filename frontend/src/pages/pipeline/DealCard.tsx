import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { memo } from "react";
import { Link } from "react-router";
import type { Deal } from "@/api/types";
import { LateLabel } from "@/components/Pills";
import { formatDay, formatShortDay, isLate } from "@/lib/dates";
import { money } from "@/lib/money";
import { cn } from "@/lib/utils";

const card = "relative block rounded-control bg-panel px-3 py-2.5 shadow-card";

/**
 * What a card shows: name, organization, value and close date, and "Late" when it's late (R7).
 * Memoized: dnd-kit re-renders every sortable card when any of them registers or moves, and this
 * keeps those passes to the card's outer box.
 */
const CardContent = memo(function CardContent({ deal, today }: { deal: Deal; today: string }) {
  const late = isLate(deal, today);
  // A late date is recent, so it drops the year when it's this year's.
  const shortDate = late && deal.close_date.slice(0, 4) === today.slice(0, 4);
  return (
    <>
      <h3 className={cn("text-[13.5px] leading-[1.3] font-semibold", late && "pr-11")}>
        {deal.name}
      </h3>
      {late && <LateLabel className="absolute top-[9px] right-2.5 h-5 px-[7px] text-[11px]" />}
      <p className="mt-px text-small text-ink-muted">{deal.organization.name}</p>
      <p className="mt-1.5 flex items-baseline justify-between gap-2">
        <span className="num text-[12.5px] font-semibold">{money(deal.value)}</span>
        <time
          dateTime={deal.close_date}
          className={cn("text-small", late ? "font-semibold text-rasp-ink" : "text-ink-muted")}
        >
          {shortDate ? formatShortDay(deal.close_date) : formatDay(deal.close_date)}
        </time>
      </p>
    </>
  );
});

/**
 * A card on the board: a link to the deal's page that can also be dragged. A press that moves
 * less than 5px is a click. While it's being dragged, it stays behind as the grey slot where it
 * will land, and the lifted copy follows the pointer.
 */
export const SortableDealCard = memo(function SortableDealCard({
  deal,
  today,
}: {
  deal: Deal;
  today: string;
}) {
  const { setNodeRef, attributes, listeners, transform, transition, isDragging } = useSortable({
    id: deal.id,
    attributes: { role: "link" },
  });
  return (
    <Link
      ref={setNodeRef}
      to={`/deals/${deal.id}`}
      draggable={false}
      {...attributes}
      // Keep it announced as a link; the instructions it points to explain how to move it.
      aria-roledescription={undefined}
      {...listeners}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      className={cn(
        card,
        "touch-manipulation transition-[background-color,box-shadow] hover:bg-hover",
        isDragging && "bg-slot shadow-none hover:bg-slot [&>*]:invisible",
      )}
    >
      <CardContent deal={deal} today={today} />
    </Link>
  );
});

/**
 * The copy of the card that follows the pointer: lifted and slightly tilted. dnd-kit measures the
 * overlay through its only child, so the tilt sits one level down: a tilted box is wider than the
 * card, and the arrow keys would then find cards in its own column "to the right" of it.
 */
export function LiftedDealCard({ deal, today }: { deal: Deal; today: string }) {
  return (
    <div>
      <div className={cn(card, "-rotate-[2.5deg] cursor-grabbing shadow-lifted")}>
        <CardContent deal={deal} today={today} />
      </div>
    </div>
  );
}

/** The card's old place, faded, while it's held over another column. */
export function GhostDealCard({ deal, today }: { deal: Deal; today: string }) {
  return (
    <div aria-hidden="true" className={cn(card, "pointer-events-none opacity-35")}>
      <CardContent deal={deal} today={today} />
    </div>
  );
}
