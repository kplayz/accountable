import { Plus } from "lucide-react";
import { useState } from "react";
import { useDeals } from "@/api/deals";
import { DealDialog } from "@/components/DealDialog";
import { PageHeader } from "@/components/PageHeader";
import { QueryState } from "@/components/QueryState";
import { Button } from "@/components/ui/button";
import { boardTotals, type Totals } from "@/lib/board";
import { todayISO } from "@/lib/dates";
import { money } from "@/lib/money";
import type { Stage } from "@/lib/stages";
import { Board } from "@/pages/pipeline/Board";

/** The three figures above the board, over every open deal. */
function BoardFigures({ totals }: { totals: Totals }) {
  const figures = [
    ["Open pipeline", money(totals.value)],
    ["Expected revenue", money(totals.expected)],
    ["Open deals", String(totals.count)],
  ];
  return (
    <dl className="flex gap-9 pb-0.5">
      {figures.map(([label, value]) => (
        <div key={label}>
          <dt className="text-[13px] text-ink-muted">{label}</dt>
          <dd className="num text-[19px] leading-[1.35] font-semibold">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

export function PipelinePage() {
  const deals = useDeals();
  const today = todayISO();
  const [adding, setAdding] = useState<Stage | null>(null);

  return (
    <>
      <PageHeader
        title="Pipeline"
        beside={deals.data && <BoardFigures totals={boardTotals(deals.data)} />}
        actions={
          <Button onClick={() => setAdding("new")}>
            <Plus aria-hidden="true" />
            Add deal
          </Button>
        }
      />
      <QueryState query={deals} what="deals">
        {(data) => <Board deals={data} today={today} onAdd={setAdding} />}
      </QueryState>
      <DealDialog
        open={adding !== null}
        onOpenChange={(open) => !open && setAdding(null)}
        defaults={{ stage: adding ?? "new" }}
      />
    </>
  );
}
