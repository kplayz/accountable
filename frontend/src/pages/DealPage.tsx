import { Plus } from "lucide-react";
import { useState } from "react";
import { useNavigate } from "react-router";
import { useDeal, useDealTimeline } from "@/api/deals";
import type { Deal } from "@/api/types";
import { ActivityDialog } from "@/components/ActivityForm";
import { AddedBy } from "@/components/AddedBy";
import { ConfirmDelete } from "@/components/ConfirmDelete";
import { DealDialog } from "@/components/DealDialog";
import { Details } from "@/components/Details";
import { DateText, Money } from "@/components/Money";
import { PageHeader } from "@/components/PageHeader";
import { Panel, PanelHeader } from "@/components/Panel";
import { LateLabel, StagePill } from "@/components/Pills";
import { QueryState, QueryStateWithToday } from "@/components/QueryState";
import { RecordLink } from "@/components/RecordLink";
import { RecordActions, RecordColumns, useRecordId } from "@/components/RecordPage";
import { Timeline } from "@/components/Timeline";
import { Button } from "@/components/ui/button";
import { expectedRevenue } from "@/lib/board";
import { isLate } from "@/lib/dates";
import { NotFoundPage } from "@/pages/NotFoundPage";

export function DealPage() {
  const id = useRecordId();
  if (id === null) return <NotFoundPage />;
  return <DealView key={id} id={id} />;
}

function DealView({ id }: { id: number }) {
  const deal = useDeal(id);
  return (
    <QueryStateWithToday query={deal} what="deal">
      {(d, today) => <DealContent deal={d} today={today} />}
    </QueryStateWithToday>
  );
}

function DealContent({ deal, today }: { deal: Deal; today: string }) {
  const navigate = useNavigate();
  const timeline = useDealTimeline(deal.id);
  const [dialog, setDialog] = useState<"edit" | "delete" | "log" | null>(null);
  const close = (open: boolean) => !open && setDialog(null);
  const late = isLate(deal, today);

  return (
    <>
      <PageHeader
        title={deal.name}
        below={
          <p className="mt-1.5 flex items-center gap-1.5">
            <StagePill stage={deal.stage} />
            {late && <LateLabel />}
          </p>
        }
        actions={
          <RecordActions
            noun="deal"
            onEdit={() => setDialog("edit")}
            onDelete={() => setDialog("delete")}
          />
        }
      />
      <RecordColumns>
        <Panel aria-labelledby="deal-details">
          <PanelHeader id="deal-details" title="Details" />
          <Details
            items={[
              {
                label: "Organization",
                value: <RecordLink kind="organization" record={deal.organization} />,
              },
              {
                label: "Main contact",
                value: deal.main_contact ? (
                  <RecordLink kind="contact" record={deal.main_contact} />
                ) : (
                  <span className="text-ink-muted">No main contact</span>
                ),
              },
              { label: "Stage", value: <StagePill stage={deal.stage} /> },
              { label: "Value", value: <Money value={deal.value} /> },
              { label: "Probability", value: <span className="num">{deal.probability}%</span> },
              { label: "Expected revenue", value: <Money value={expectedRevenue([deal])} /> },
              {
                label: "Close date",
                value: (
                  <DateText
                    value={deal.close_date}
                    className={late ? "font-medium text-rasp-ink" : undefined}
                  />
                ),
              },
            ]}
          />
          <AddedBy record={deal} />
        </Panel>
        <Panel aria-labelledby="deal-timeline">
          <PanelHeader id="deal-timeline" title="Timeline">
            <Button size="sm" onClick={() => setDialog("log")}>
              <Plus aria-hidden />
              Log activity
            </Button>
          </PanelHeader>
          <QueryState query={timeline} what="the timeline">
            {(entries) => <Timeline entries={entries} context="deal" today={today} />}
          </QueryState>
        </Panel>
      </RecordColumns>

      <DealDialog open={dialog === "edit"} onOpenChange={close} deal={deal} />
      <ActivityDialog open={dialog === "log"} onOpenChange={close} target={{ dealId: deal.id }} />
      {dialog === "delete" && (
        <ConfirmDelete
          open
          onOpenChange={close}
          kind="deal"
          record={deal}
          onDeleted={() => navigate("/deals")}
        />
      )}
    </>
  );
}
