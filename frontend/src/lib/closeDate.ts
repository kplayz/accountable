import { formatDay, inBoardWindow } from "@/lib/dates";
import { type Stage, stageName } from "@/lib/stages";

export type CloseDateQuestion = {
  title: string;
  text: string;
  setLabel: string;
  keepLabel: string;
  /** Only when keeping the date takes the deal off the board. */
  note: string | null;
};

/**
 * Concern 1: after a card is dropped in Won or Lost from another column, ask about the close
 * date, unless it's already today. Moves within a column, and the deal form, never ask.
 */
export function closeDateQuestion(
  fromStage: Stage,
  toStage: Stage,
  closeDate: string,
  today: string,
): CloseDateQuestion | null {
  if (fromStage === toStage) return null;
  if (toStage !== "won" && toStage !== "lost") return null;
  if (closeDate === today) return null;
  const stage = stageName(toStage);
  return {
    title: "Set the close date to today?",
    text: `This deal is now ${stage}. Its close date is ${formatDay(closeDate)}.`,
    setLabel: `Set to ${formatDay(today)}`,
    keepLabel: `Keep ${formatDay(closeDate)}`,
    note: inBoardWindow(closeDate, today)
      ? null
      : `Keeping ${formatDay(closeDate)} takes the deal off the board, because ${stage} shows the last 30 days.`,
  };
}
