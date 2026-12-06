import { Plus } from "lucide-react";
import { useState } from "react";
import { useNavigate } from "react-router";
import { useOrganization, useOrganizationTimeline } from "@/api/organizations";
import type { OrganizationDetail } from "@/api/types";
import { AddedBy } from "@/components/AddedBy";
import { ConfirmDelete } from "@/components/ConfirmDelete";
import { ContactDialog } from "@/components/ContactDialog";
import { DealDialog } from "@/components/DealDialog";
import { Details, WebsiteLink } from "@/components/Details";
import { OrganizationDialog } from "@/components/OrganizationDialog";
import { PageHeader } from "@/components/PageHeader";
import { Panel, PanelHeader } from "@/components/Panel";
import { QueryState, QueryStateWithToday } from "@/components/QueryState";
import { RecordActions, RecordColumns, useRecordId } from "@/components/RecordPage";
import { ContactRows, DealRows } from "@/components/RecordLists";
import { Timeline } from "@/components/Timeline";
import { Button } from "@/components/ui/button";
import { isOpen } from "@/lib/stages";
import { NotFoundPage } from "@/pages/NotFoundPage";

export function OrganizationPage() {
  const id = useRecordId();
  if (id === null) return <NotFoundPage />;
  return <OrganizationView key={id} id={id} />;
}

function OrganizationView({ id }: { id: number }) {
  const organization = useOrganization(id);
  return (
    <QueryStateWithToday query={organization} what="organization">
      {(org, today) => <OrganizationContent org={org} today={today} />}
    </QueryStateWithToday>
  );
}

function OrganizationContent({ org, today }: { org: OrganizationDetail; today: string }) {
  const navigate = useNavigate();
  const timeline = useOrganizationTimeline(org.id);
  const [dialog, setDialog] = useState<"edit" | "delete" | "contact" | "deal" | null>(null);
  const close = (open: boolean) => !open && setDialog(null);
  const openDeals = org.deals.filter((d) => isOpen(d.stage)).length;

  return (
    <>
      <PageHeader
        title={org.name}
        below={org.industry && <p className="mt-1 text-ink-muted">{org.industry}</p>}
        actions={
          <RecordActions
            noun="organization"
            onEdit={() => setDialog("edit")}
            onDelete={() => setDialog("delete")}
          />
        }
      />
      <RecordColumns>
        <div className="grid gap-5">
          <Panel aria-labelledby="org-details">
            <PanelHeader id="org-details" title="Details" />
            <Details
              items={[
                { label: "Website", value: org.website && <WebsiteLink url={org.website} /> },
                { label: "Industry", value: org.industry },
                {
                  label: "Notes",
                  value: org.notes && <span className="whitespace-pre-line">{org.notes}</span>,
                },
              ]}
            />
            <AddedBy record={org} />
          </Panel>
          <Panel aria-labelledby="org-contacts">
            <PanelHeader
              id="org-contacts"
              title="Contacts"
              sub={org.contacts.length === 1 ? "1 contact" : `${org.contacts.length} contacts`}
            >
              <Button variant="secondary" size="sm" onClick={() => setDialog("contact")}>
                <Plus aria-hidden />
                Add contact
              </Button>
            </PanelHeader>
            <ContactRows contacts={org.contacts} empty="No contacts here yet." />
          </Panel>
          <Panel aria-labelledby="org-deals">
            <PanelHeader
              id="org-deals"
              title="Deals"
              sub={`${org.deals.length === 1 ? "1 deal" : `${org.deals.length} deals`}, ${openDeals} open`}
            >
              <Button variant="secondary" size="sm" onClick={() => setDialog("deal")}>
                <Plus aria-hidden />
                Add deal
              </Button>
            </PanelHeader>
            <DealRows deals={org.deals} empty="No deals here yet." today={today} />
          </Panel>
        </div>
        <Panel aria-labelledby="org-timeline">
          <PanelHeader
            id="org-timeline"
            title="Timeline"
            sub="Activity on its contacts and deals"
          />
          <QueryState query={timeline} what="the timeline">
            {(entries) => <Timeline entries={entries} context="organization" today={today} />}
          </QueryState>
        </Panel>
      </RecordColumns>

      <OrganizationDialog open={dialog === "edit"} onOpenChange={close} organization={org} />
      <ContactDialog
        open={dialog === "contact"}
        onOpenChange={close}
        defaults={{ organizationId: org.id }}
      />
      <DealDialog
        open={dialog === "deal"}
        onOpenChange={close}
        defaults={{ organizationId: org.id }}
      />
      {dialog === "delete" && (
        <ConfirmDelete
          open
          onOpenChange={close}
          kind="organization"
          record={org}
          onDeleted={() => navigate("/organizations")}
        />
      )}
    </>
  );
}
