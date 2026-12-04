import {
  type Announcements,
  type CollisionDetection,
  closestCenter,
  DndContext,
  type DragEndEvent,
  type DragOverEvent,
  DragOverlay,
  type DragStartEvent,
  type DropAnimation,
  defaultDropAnimationSideEffects,
  getFirstCollision,
  KeyboardCode,
  KeyboardSensor,
  MeasuringStrategy,
  PointerSensor,
  pointerWithin,
  rectIntersection,
  type UniqueIdentifier,
  useSensor,
  useSensors,
} from "@dnd-kit/core";
import { sortableKeyboardCoordinates } from "@dnd-kit/sortable";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useMoveDeal } from "@/api/deals";
import type { Deal } from "@/api/types";
import {
  type BoardColumns,
  beforeIdAfterDrop,
  boardColumns,
  columnTotals,
  placeCard,
  sameOrder,
  stageOf,
} from "@/lib/board";
import { closeDateQuestion } from "@/lib/closeDate";
import { STAGE_KEYS, type Stage, stageName } from "@/lib/stages";
import { type CloseDateAsk, CloseDateDialog } from "./CloseDateDialog";
import { Column, columnStage } from "./Column";
import { LiftedDealCard } from "./DealCard";

const isColumn = (id: UniqueIdentifier): id is string => typeof id === "string";

const dropAnimation: DropAnimation = {
  duration: 180,
  sideEffects: defaultDropAnimationSideEffects({ styles: { active: { opacity: "0" } } }),
};

const instructions =
  "To move a deal, press Space to pick it up, use the arrow keys to move it, then press Space to drop it, or Escape to cancel. Press Enter to open the deal.";

/** A drop ends with a click on whatever is under the pointer. That click mustn't open a deal. */
function swallowClick(event: MouseEvent) {
  event.preventDefault();
  event.stopPropagation();
}

type Held = { id: number; stage: Stage; index: number };

/**
 * The six columns and the dragging, following dnd-kit's multiple-containers pattern. While a card
 * is held, the board works on its own copy of the columns and ignores reloaded data. On drop it
 * saves the move, which shows in the cache at once (useMoveDeal), then lets go of its copy.
 */
export function Board({
  deals,
  today,
  onAdd,
}: {
  deals: Deal[];
  today: string;
  onAdd: (stage: Stage) => void;
}) {
  const move = useMoveDeal();
  const byId = useMemo(() => new Map(deals.map((d) => [d.id, d])), [deals]);
  const saved = useMemo(() => boardColumns(deals, today), [deals, today]);
  const [dragColumns, setDragColumns] = useState<BoardColumns | null>(null);
  const [held, setHeld] = useState<Held | null>(null);
  const [ask, setAsk] = useState<CloseDateAsk | null>(null);
  const columns = dragColumns ?? saved;

  // The announcements run outside React's render, so they read the latest columns from refs.
  const latest = useRef({ columns, byId });
  useLayoutEffect(() => {
    latest.current = { columns, byId };
  });

  // From dnd-kit's multiple-containers example: when a card has just moved to another column,
  // the layout shifts under the pointer for a frame, so collision detection holds its last answer.
  const lastOverId = useRef<UniqueIdentifier | null>(null);
  const movedAcross = useRef(false);
  useEffect(() => {
    requestAnimationFrame(() => {
      movedAcross.current = false;
    });
  }, [dragColumns]);

  const clickGuard = useRef<number | null>(null);
  const blockClicks = () => {
    if (clickGuard.current !== null) window.clearTimeout(clickGuard.current);
    clickGuard.current = null;
    window.addEventListener("click", swallowClick, true);
  };
  const releaseClicks = () => {
    clickGuard.current = window.setTimeout(() => {
      window.removeEventListener("click", swallowClick, true);
      clickGuard.current = null;
    }, 60);
  };
  // swallowClick is shared by every board, so a timer left by this one mustn't outlive it.
  useEffect(
    () => () => {
      if (clickGuard.current !== null) window.clearTimeout(clickGuard.current);
      window.removeEventListener("click", swallowClick, true);
    },
    [],
  );

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
      // Space picks a card up; Enter is left to open the deal, as on any link.
      keyboardCodes: {
        start: [KeyboardCode.Space],
        cancel: [KeyboardCode.Esc],
        end: [KeyboardCode.Space, KeyboardCode.Enter, KeyboardCode.Tab],
      },
    }),
  );

  const collisionDetection: CollisionDetection = useCallback(
    (args) => {
      // With a mouse, only what's under the pointer counts, and over the gap between two columns
      // the card stays where it is. The held card overlaps both columns about equally there, and
      // moving it tips the overlap back the other way, so it would swap columns on every render.
      // The keyboard has no pointer, so it goes by what the held card overlaps.
      const hits = args.pointerCoordinates ? pointerWithin(args) : rectIntersection(args);
      let overId = getFirstCollision(hits, "id");
      if (overId != null) {
        if (isColumn(overId)) {
          // Over a column with cards: the nearest card in it.
          const ids = columns[columnStage(overId)];
          if (ids.length > 0) {
            const inColumn = args.droppableContainers.filter((c) => ids.includes(c.id as number));
            overId = closestCenter({ ...args, droppableContainers: inColumn })[0]?.id ?? overId;
          }
        }
        lastOverId.current = overId;
        return [{ id: overId }];
      }
      if (movedAcross.current && held) lastOverId.current = held.id;
      return lastOverId.current != null ? [{ id: lastOverId.current }] : [];
    },
    [columns, held],
  );

  function targetStage(cols: BoardColumns, overId: UniqueIdentifier): Stage | undefined {
    return isColumn(overId) ? columnStage(overId) : stageOf(cols, overId as number);
  }

  function onDragStart({ active }: DragStartEvent) {
    const id = active.id as number;
    const stage = stageOf(saved, id);
    if (!stage) return;
    blockClicks();
    setHeld({ id, stage, index: saved[stage].indexOf(id) });
    setDragColumns(saved);
  }

  function onDragOver({ active, over }: DragOverEvent) {
    if (!over) return;
    const id = active.id as number;
    setDragColumns((cols) => {
      if (!cols) return cols;
      const from = stageOf(cols, id);
      const to = targetStage(cols, over.id);
      if (!from || !to || from === to) return cols;
      let index = cols[to].length;
      if (!isColumn(over.id)) {
        const rect = active.rect.current.translated;
        const below = rect !== null && rect.top > over.rect.top + over.rect.height;
        index = cols[to].indexOf(over.id as number) + (below ? 1 : 0);
      }
      movedAcross.current = true;
      return placeCard(cols, id, to, index);
    });
  }

  function onDragEnd({ active, over }: DragEndEvent) {
    releaseClicks();
    const start = held;
    const cols = dragColumns;
    setHeld(null);
    const id = active.id as number;
    const deal = byId.get(id);
    if (!over || !cols || !start || !deal) {
      setDragColumns(null);
      return;
    }

    // Where it landed: on another card, it takes that card's place; on a column, the bottom.
    let next = cols;
    const to = targetStage(cols, over.id);
    if (to) {
      const index = isColumn(over.id) ? cols[to].length : cols[to].indexOf(over.id as number);
      if (to !== stageOf(cols, id) || index !== cols[to].indexOf(id))
        next = placeCard(cols, id, to, index);
    }
    const stage = stageOf(next, id)!;
    const ids = next[stage];
    if (stage === start.stage && sameOrder(ids, saved[stage])) {
      setDragColumns(null);
      return;
    }

    setDragColumns(next);
    move
      .mutateAsync({
        id,
        stage,
        beforeId: beforeIdAfterDrop(ids, id),
        onShown: () => setDragColumns(null),
      })
      .then(() => {
        // Concern 1: the move is saved; now ask about the close date if it's a new Won or Lost.
        if (closeDateQuestion(start.stage, stage, deal.close_date, today)) {
          setAsk({ deal, fromStage: start.stage, toStage: stage });
        }
      })
      .catch(() => {
        // useMoveDeal puts the cards back and says so.
      });
  }

  function onDragCancel() {
    releaseClicks();
    setHeld(null);
    setDragColumns(null);
  }

  const announcements: Announcements = {
    onDragStart: ({ active }) => `Picked up ${nameOf(active.id)}, ${placeOf(active.id)}.`,
    onDragOver: ({ active, over }) =>
      over
        ? `${nameOf(active.id)} is over ${placeOf(over.id)}.`
        : `${nameOf(active.id)} is no longer over a column.`,
    onDragEnd: ({ active, over }) =>
      over
        ? `${nameOf(active.id)} was dropped in ${placeOf(over.id)}.`
        : `${nameOf(active.id)} was put back.`,
    onDragCancel: ({ active }) =>
      `Moving ${nameOf(active.id)} was cancelled. It's back where it was.`,
  };

  function nameOf(id: UniqueIdentifier): string {
    return latest.current.byId.get(id as number)?.name ?? "The deal";
  }

  function placeOf(id: UniqueIdentifier): string {
    const cols = latest.current.columns;
    if (isColumn(id)) return `the bottom of ${stageName(columnStage(id))}`;
    const stage = stageOf(cols, id as number);
    if (!stage) return "the board";
    return `${stageName(stage)}, place ${cols[stage].indexOf(id as number) + 1} of ${cols[stage].length}`;
  }

  const heldDeal = held ? byId.get(held.id) : undefined;
  const heldNow = held ? stageOf(columns, held.id) : undefined;

  return (
    <>
      <DndContext
        sensors={sensors}
        collisionDetection={collisionDetection}
        // Measure the drop targets only while a card is held. Measuring them at rest too means
        // reading every card's position and drawing the board again each time it loads.
        measuring={{ droppable: { strategy: MeasuringStrategy.WhileDragging } }}
        onDragStart={onDragStart}
        onDragOver={onDragOver}
        onDragEnd={onDragEnd}
        onDragCancel={onDragCancel}
        accessibility={{ announcements, screenReaderInstructions: { draggable: instructions } }}
      >
        {/* Narrow windows scroll the board sideways here, never the page. It's positioned so
            that absolutely placed pieces inside it, such as screen reader text, scroll with it.
            Its padding leaves room for focus rings, and the negative margins keep the board where
            the mockup has it. */}
        <div className="relative -mx-1 -mt-1 overflow-x-auto px-1 pt-1 pb-3">
          <div className="grid grid-cols-[repeat(6,minmax(168px,1fr))] gap-3.5">
            {STAGE_KEYS.map((stage) => (
              <Column
                key={stage}
                stage={stage}
                ids={columns[stage]}
                byId={byId}
                totals={columnTotals(deals, stage, today)}
                today={today}
                ghost={
                  held && heldDeal && held.stage === stage && heldNow !== stage
                    ? { deal: heldDeal, index: held.index }
                    : null
                }
                onAdd={onAdd}
              />
            ))}
          </div>
        </div>
        {createPortal(
          <DragOverlay dropAnimation={dropAnimation}>
            {heldDeal ? <LiftedDealCard deal={heldDeal} today={today} /> : null}
          </DragOverlay>,
          document.body,
        )}
      </DndContext>
      <CloseDateDialog ask={ask} today={today} onClose={() => setAsk(null)} />
    </>
  );
}
