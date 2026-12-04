import { useState } from "react";
import { toast } from "sonner";
import { api, reloadEverything } from "@/api/client";
import type { Deal } from "@/api/types";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogTitle,
} from "@/components/ui/dialog";
import { closeDateQuestion } from "@/lib/closeDate";
import { formatDay } from "@/lib/dates";
import type { Stage } from "@/lib/stages";

export type CloseDateAsk = {
  deal: Pick<Deal, "id" | "name" | "close_date">;
  fromStage: Stage;
  toStage: Stage;
};

/**
 * Concern 1: after a card is dropped in Won or Lost, ask whether to set the close date to today.
 * The move is already saved. "Keep …", or closing the dialog, leaves the date as it is.
 */
export function CloseDateDialog({
  ask,
  today,
  onClose,
}: {
  ask: CloseDateAsk | null;
  today: string;
  onClose: () => void;
}) {
  const [saving, setSaving] = useState(false);
  const question = ask
    ? closeDateQuestion(ask.fromStage, ask.toStage, ask.deal.close_date, today)
    : null;

  async function setToToday() {
    if (!ask) return;
    setSaving(true);
    try {
      await api<Deal>(`/deals/${ask.deal.id}`, { method: "PATCH", body: { close_date: today } });
      toast.success(`Set the close date of ${ask.deal.name} to ${formatDay(today)}`);
      onClose();
      void reloadEverything();
    } catch {
      toast.error("Couldn't change the close date. Try again.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog open={question !== null} onOpenChange={(open) => !open && onClose()}>
      {question && (
        <DialogContent className="max-w-[440px]">
          <DialogTitle>{question.title}</DialogTitle>
          <DialogDescription>{question.text}</DialogDescription>
          {question.note && <p className="mt-3 text-[13px] text-ink-muted">{question.note}</p>}
          <DialogFooter className="mt-6">
            <Button variant="secondary" onClick={onClose} disabled={saving}>
              {question.keepLabel}
            </Button>
            <Button onClick={setToToday} disabled={saving}>
              {question.setLabel}
            </Button>
          </DialogFooter>
        </DialogContent>
      )}
    </Dialog>
  );
}
