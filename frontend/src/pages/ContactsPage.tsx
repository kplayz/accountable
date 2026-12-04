import { Plus } from "lucide-react";
import { useMemo, useState } from "react";
import { useContacts } from "@/api/contacts";
import type { Contact } from "@/api/types";
import { ConfirmDelete } from "@/components/ConfirmDelete";
import { ContactDialog } from "@/components/ContactDialog";
import { type Column, DataTable } from "@/components/DataTable";
import { PageHeader } from "@/components/PageHeader";
import { Panel } from "@/components/Panel";
import { StatusPill } from "@/components/Pills";
import { QueryState } from "@/components/QueryState";
import { RecordLink } from "@/components/RecordLink";
import { StatusFilter, useStatusParam } from "@/components/StatusFilter";
import { Button } from "@/components/ui/button";
import { STATUS_KEYS, statusInfo } from "@/lib/stages";

/**
 * An email address that, when the table is short of room, breaks before the @ and nowhere else.
 * Without that break the address can't wrap at all, and the email column crowds out the others.
 */
function Email({ address }: { address: string | null }) {
  if (!address) return null;
  const at = address.indexOf("@");
  if (at <= 0) return address;
  return (
    <>
      {address.slice(0, at)}
      <wbr />
      {address.slice(at)}
    </>
  );
}

const COLUMNS: Column<Contact>[] = [
  {
    id: "name",
    header: "Name",
    text: (c) => c.name,
    cell: (c) => <RecordLink kind="contact" record={c} />,
    nowrap: true,
  },
  {
    id: "organization",
    header: "Organization",
    text: (c) => c.organization?.name,
    cell: (c) =>
      c.organization ? (
        <RecordLink kind="organization" record={c.organization} />
      ) : (
        <span className="text-ink-muted">No organization</span>
      ),
  },
  { id: "job_title", header: "Job title", text: (c) => c.job_title },
  { id: "email", header: "Email", text: (c) => c.email, cell: (c) => <Email address={c.email} /> },
  { id: "phone", header: "Phone", text: (c) => c.phone, nowrap: true },
  {
    id: "status",
    header: "Status",
    text: (c) => statusInfo(c.status).name,
    sortValue: (c) => STATUS_KEYS.indexOf(c.status),
    cell: (c) => <StatusPill status={c.status} />,
  },
];

export function ContactsPage() {
  const contacts = useContacts();
  const [status] = useStatusParam();
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<Contact | null>(null);
  const [deleting, setDeleting] = useState<Contact | null>(null);
  const all = contacts.data;
  const shown = useMemo(
    () => (all && status ? all.filter((c) => c.status === status) : all),
    [all, status],
  );

  return (
    <>
      <PageHeader
        title="Contacts"
        actions={
          <Button onClick={() => setAdding(true)}>
            <Plus aria-hidden />
            Add contact
          </Button>
        }
      />
      <QueryState query={contacts} what="contacts">
        {(rows) => (
          <Panel>
            <DataTable
              rows={shown ?? []}
              columns={COLUMNS}
              initialSort={{ id: "name" }}
              noun="contacts"
              rowHref={(c) => `/contacts/${c.id}`}
              rowName={(c) => c.name}
              onEdit={setEditing}
              onDelete={setDeleting}
              toolbar={<StatusFilter contacts={rows} />}
            />
          </Panel>
        )}
      </QueryState>
      <ContactDialog
        open={adding}
        onOpenChange={setAdding}
        defaults={{ status: status ?? "lead" }}
      />
      <ContactDialog
        open={editing !== null}
        onOpenChange={(open) => !open && setEditing(null)}
        contact={editing ?? undefined}
      />
      {deleting && (
        <ConfirmDelete
          open
          onOpenChange={(open) => !open && setDeleting(null)}
          kind="contact"
          record={deleting}
        />
      )}
    </>
  );
}
