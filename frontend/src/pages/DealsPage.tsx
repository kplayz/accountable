import { Plus } from "lucide-react";
import { useMemo, useState } from "react";
import { useDeals } from "@/api/deals";
import type { Deal } from "@/api/types";
import { ConfirmDelete } from "@/components/ConfirmDelete";
import { type Column, DataTable } from "@/components/DataTable";
import { DealDialog } from "@/components/DealDialog";
import { DateText } from "@/components/Money";
import { PageHeader } from "@/components/PageHeader";
import { Panel } from "@/components/Panel";
import { LateLabel, StagePill } from "@/components/Pills";
import { QueryStateWithToday } from "@/components/QueryState";
import { RecordLink } from "@/components/RecordLink";
import { Button } from "@/components/ui/button";
import { formatDay, isLate } from "@/lib/dates";
import { money } from "@/lib/money";
import { STAGE_KEYS, stageName } from "@/lib/stages";

function columns(today: string): Column<Deal>[] {
  return [
    {
      id: "name",
      header: "Name",
      text: (d) => d.name,
      cell: (d) => <RecordLink kind="deal" record={d} />,
    },
    {
      id: "organization",
      header: "Organization",
      text: (d) => d.organization.name,
      cell: (d) => <RecordLink kind="organization" record={d.organization} />,
    },
    {
      id: "main_contact",
      header: "Main contact",
      text: (d) => d.main_contact?.name,
      cell: (d) => (d.main_contact ? <RecordLink kind="contact" record={d.main_contact} /> : null),
    },
    {
      id: "stage",
      header: "Stage",
      text: (d) => stageName(d.stage),
      sortValue: (d) => STAGE_KEYS.indexOf(d.stage),
      cell: (d) => <StagePill stage={d.stage} />,
    },
    {
      id: "value",
      header: "Value",
      text: (d) => money(d.value),
      sortValue: (d) => d.value,
      numeric: true,
    },
    {
      id: "probability",
      header: "Probability",
      text: (d) => `${d.probability}%`,
      sortValue: (d) => d.probability,
      numeric: true,
    },
    {
      id: "close_date",
      header: "Close date",
      text: (d) => formatDay(d.close_date),
      sortValue: (d) => d.close_date,
      cell: (d) =>
        isLate(d, today) ? (
          <span className="inline-flex items-center gap-2">
            <DateText value={d.close_date} className="font-medium text-rasp-ink" />
            <LateLabel />
          </span>
        ) : (
          <DateText value={d.close_date} />
        ),
    },
  ];
}

/** The table of deals. Its columns depend on today, for the late labels (R7, R24). */
function DealsTable({
  rows,
  today,
  onEdit,
  onDelete,
}: {
  rows: Deal[];
  today: string;
  onEdit: (deal: Deal) => void;
  onDelete: (deal: Deal) => void;
}) {
  const cols = useMemo(() => columns(today), [today]);
  return (
    <DataTable
      rows={rows}
      columns={cols}
      initialSort={{ id: "close_date" }}
      noun="deals"
      rowHref={(d) => `/deals/${d.id}`}
      rowName={(d) => d.name}
      onEdit={onEdit}
      onDelete={onDelete}
    />
  );
}

export function DealsPage() {
  const deals = useDeals();
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<Deal | null>(null);
  const [deleting, setDeleting] = useState<Deal | null>(null);

  return (
    <>
      <PageHeader
        title="Deals"
        actions={
          <Button onClick={() => setAdding(true)}>
            <Plus aria-hidden />
            Add deal
          </Button>
        }
      />
      <QueryStateWithToday query={deals} what="deals">
        {(rows, today) => (
          <Panel>
            <DealsTable rows={rows} today={today} onEdit={setEditing} onDelete={setDeleting} />
          </Panel>
        )}
      </QueryStateWithToday>
      <DealDialog open={adding} onOpenChange={setAdding} />
      <DealDialog
        open={editing !== null}
        onOpenChange={(open) => !open && setEditing(null)}
        deal={editing ?? undefined}
      />
      {deleting && (
        <ConfirmDelete
          open
          onOpenChange={(open) => !open && setDeleting(null)}
          kind="deal"
          record={deleting}
        />
      )}
    </>
  );
}
