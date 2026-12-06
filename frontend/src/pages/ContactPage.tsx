import { Plus } from "lucide-react";
import { useState } from "react";
import { useNavigate } from "react-router";
import { useContact, useContactTimeline } from "@/api/contacts";
import type { ContactDetail } from "@/api/types";
import { ActivityDialog } from "@/components/ActivityForm";
import { AddedBy } from "@/components/AddedBy";
import { ConfirmDelete } from "@/components/ConfirmDelete";
import { ContactDialog } from "@/components/ContactDialog";
import { Details } from "@/components/Details";
import { PageHeader } from "@/components/PageHeader";
import { Panel, PanelHeader } from "@/components/Panel";
import { StatusPill } from "@/components/Pills";
import { QueryState, QueryStateWithToday } from "@/components/QueryState";
import { RecordLink } from "@/components/RecordLink";
import { RecordActions, RecordColumns, useRecordId } from "@/components/RecordPage";
import { DealRows } from "@/components/RecordLists";
import { Timeline } from "@/components/Timeline";
import { Button } from "@/components/ui/button";
import { NotFoundPage } from "@/pages/NotFoundPage";

export function ContactPage() {
  const id = useRecordId();
  if (id === null) return <NotFoundPage />;
  return <ContactView key={id} id={id} />;
}

function ContactView({ id }: { id: number }) {
  const contact = useContact(id);
  return (
    <QueryStateWithToday query={contact} what="contact">
      {(c, today) => <ContactContent contact={c} today={today} />}
    </QueryStateWithToday>
  );
}

function ContactContent({ contact, today }: { contact: ContactDetail; today: string }) {
  const navigate = useNavigate();
  const timeline = useContactTimeline(contact.id);
  const [dialog, setDialog] = useState<"edit" | "delete" | "log" | null>(null);
  const close = (open: boolean) => !open && setDialog(null);

  return (
    <>
      <PageHeader
        title={contact.name}
        below={
          <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-ink-muted">
            {contact.job_title && <span>{contact.job_title}</span>}
            <StatusPill status={contact.status} />
          </p>
        }
        actions={
          <RecordActions
            noun="contact"
            onEdit={() => setDialog("edit")}
            onDelete={() => setDialog("delete")}
          />
        }
      />
      <RecordColumns>
        <div className="grid gap-5">
          <Panel aria-labelledby="contact-details">
            <PanelHeader id="contact-details" title="Details" />
            <Details
              items={[
                {
                  label: "Organization",
                  value: contact.organization ? (
                    <RecordLink kind="organization" record={contact.organization} />
                  ) : (
                    <span className="text-ink-muted">No organization</span>
                  ),
                },
                { label: "Job title", value: contact.job_title },
                {
                  label: "Email",
                  value: contact.email && (
                    <a href={`mailto:${contact.email}`} className="text-ceru-ink hover:underline">
                      {contact.email}
                    </a>
                  ),
                },
                { label: "Phone", value: contact.phone },
              ]}
            />
            <AddedBy record={contact} />
          </Panel>
          <Panel aria-labelledby="contact-deals">
            <PanelHeader id="contact-deals" title="Deals" sub="Where they're the main contact" />
            <DealRows
              deals={contact.main_contact_deals}
              empty="Not the main contact on any deal."
              today={today}
            />
          </Panel>
        </div>
        <Panel aria-labelledby="contact-timeline">
          <PanelHeader
            id="contact-timeline"
            title="Timeline"
            sub="Their activity, and their deals'"
          >
            <Button size="sm" onClick={() => setDialog("log")}>
              <Plus aria-hidden />
              Log activity
            </Button>
          </PanelHeader>
          <QueryState query={timeline} what="the timeline">
            {(entries) => <Timeline entries={entries} context="contact" today={today} />}
          </QueryState>
        </Panel>
      </RecordColumns>

      <ContactDialog open={dialog === "edit"} onOpenChange={close} contact={contact} />
      <ActivityDialog
        open={dialog === "log"}
        onOpenChange={close}
        target={{ contactId: contact.id }}
      />
      {dialog === "delete" && (
        <ConfirmDelete
          open
          onOpenChange={close}
          kind="contact"
          record={contact}
          onDeleted={() => navigate("/contacts")}
        />
      )}
    </>
  );
}
