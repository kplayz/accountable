import type { Deal } from "@/api/types";
import { inBoardWindow } from "@/lib/dates";
import { isOpen, STAGE_KEYS, type Stage, usualProbability } from "@/lib/stages";

export function byPosition(a: Deal, b: Deal): number {
  return a.position - b.position || a.id - b.id;
}

/** The cards a column shows, in order. Won and Lost show only the last 30 days (R8). */
export function columnDeals(deals: Deal[], stage: Stage, today: string): Deal[] {
  return deals
    .filter((d) => d.stage === stage && (isOpen(stage) || inBoardWindow(d.close_date, today)))
    .sort(byPosition);
}

/** Value x probability / 100 over the deals, rounded once on the total, as the backend does. */
export function expectedRevenue(deals: Deal[]): number {
  const weighted = deals.reduce((sum, d) => sum + d.value * d.probability, 0);
  return Math.round(weighted / 100);
}

export type Totals = { count: number; value: number; expected: number };

export function totals(deals: Deal[]): Totals {
  return {
    count: deals.length,
    value: deals.reduce((sum, d) => sum + d.value, 0),
    expected: expectedRevenue(deals),
  };
}

/** The figures above the board: every open deal. */
export function boardTotals(deals: Deal[]): Totals {
  return totals(deals.filter((d) => isOpen(d.stage)));
}

/** A column's figures, over the cards it shows. */
export function columnTotals(deals: Deal[], stage: Stage, today: string): Totals {
  return totals(columnDeals(deals, stage, today));
}

/**
 * The move as it shows before it's saved. It matches the backend's place(): the card goes just
 * above `beforeId`, or to the bottom of the column (below hidden Won and Lost cards) when it's
 * null. A stage change sets the new stage's usual probability.
 */
export function applyMove(
  deals: Deal[],
  dealId: number,
  toStage: Stage,
  beforeId: number | null,
): Deal[] {
  const moving = deals.find((d) => d.id === dealId);
  if (!moving) return deals;
  const order = deals
    .filter((d) => d.stage === toStage && d.id !== dealId)
    .sort(byPosition)
    .map((d) => d.id);
  const at = beforeId === null ? -1 : order.indexOf(beforeId);
  order.splice(at === -1 ? order.length : at, 0, dealId);
  const position = new Map(order.map((id, index) => [id, index]));
  const stageChanged = moving.stage !== toStage;

  return deals.map((d) => {
    if (d.id === dealId) {
      return {
        ...d,
        stage: toStage,
        probability: stageChanged ? usualProbability(toStage) : d.probability,
        position: position.get(d.id)!,
      };
    }
    const p = position.get(d.id);
    return p === undefined || p === d.position ? d : { ...d, position: p };
  });
}

/** The card a dropped card now sits above, which the move API needs, or null at the bottom. */
export function beforeIdAfterDrop(columnIds: number[], movedId: number): number | null {
  const index = columnIds.indexOf(movedId);
  return index >= 0 && index < columnIds.length - 1 ? columnIds[index + 1] : null;
}

/** The ids of the cards each column shows, in order. The board drags these while a card is held. */
export type BoardColumns = Record<Stage, number[]>;

export function boardColumns(deals: Deal[], today: string): BoardColumns {
  return Object.fromEntries(
    STAGE_KEYS.map((s) => [s, columnDeals(deals, s, today).map((d) => d.id)]),
  ) as BoardColumns;
}

/** The column a card is in, if it's on the board. */
export function stageOf(columns: BoardColumns, id: number): Stage | undefined {
  return STAGE_KEYS.find((s) => columns[s].includes(id));
}

/** Takes a card out of its column and puts it at `index` in `toStage`, which may be the same column. */
export function placeCard(
  columns: BoardColumns,
  id: number,
  toStage: Stage,
  index: number,
): BoardColumns {
  const next = { ...columns };
  const from = stageOf(columns, id);
  if (from) next[from] = columns[from].filter((x) => x !== id);
  const target = [...next[toStage]];
  target.splice(Math.max(0, Math.min(index, target.length)), 0, id);
  next[toStage] = target;
  return next;
}

export function sameOrder(a: number[], b: number[]): boolean {
  return a.length === b.length && a.every((id, i) => id === b[i]);
}
