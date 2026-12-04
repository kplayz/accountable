import { Plus } from "lucide-react";
import { useState } from "react";
import { useOrganizations } from "@/api/organizations";
import type { Organization } from "@/api/types";
import { ConfirmDelete } from "@/components/ConfirmDelete";
import { type Column, DataTable } from "@/components/DataTable";
import { WebsiteLink } from "@/components/Details";
import { OrganizationDialog } from "@/components/OrganizationDialog";
import { PageHeader } from "@/components/PageHeader";
import { Panel } from "@/components/Panel";
import { QueryState } from "@/components/QueryState";
import { RecordLink } from "@/components/RecordLink";
import { Button } from "@/components/ui/button";
import { displayWebsite } from "@/lib/website";

const COLUMNS: Column<Organization>[] = [
  {
    id: "name",
    header: "Name",
    text: (o) => o.name,
    cell: (o) => <RecordLink kind="organization" record={o} />,
  },
  { id: "industry", header: "Industry", text: (o) => o.industry },
  {
    id: "website",
    header: "Website",
    text: (o) => (o.website ? displayWebsite(o.website) : null),
    cell: (o) => (o.website ? <WebsiteLink url={o.website} /> : null),
  },
  {
    id: "contacts",
    header: "Contacts",
    text: (o) => String(o.contact_count),
    sortValue: (o) => o.contact_count,
    numeric: true,
  },
  {
    id: "open_deals",
    header: "Open deals",
    text: (o) => String(o.open_deal_count),
    sortValue: (o) => o.open_deal_count,
    numeric: true,
  },
];

export function OrganizationsPage() {
  const organizations = useOrganizations();
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<Organization | null>(null);
  const [deleting, setDeleting] = useState<Organization | null>(null);

  return (
    <>
      <PageHeader
        title="Organizations"
        actions={
          <Button onClick={() => setAdding(true)}>
            <Plus aria-hidden />
            Add organization
          </Button>
        }
      />
      <QueryState query={organizations} what="organizations">
        {(rows) => (
          <Panel>
            <DataTable
              rows={rows}
              columns={COLUMNS}
              initialSort={{ id: "name" }}
              noun="organizations"
              rowHref={(o) => `/organizations/${o.id}`}
              rowName={(o) => o.name}
              onEdit={setEditing}
              onDelete={setDeleting}
            />
          </Panel>
        )}
      </QueryState>
      <OrganizationDialog open={adding} onOpenChange={setAdding} />
      <OrganizationDialog
        open={editing !== null}
        onOpenChange={(open) => !open && setEditing(null)}
        organization={editing ?? undefined}
      />
      {deleting && (
        <ConfirmDelete
          open
          onOpenChange={(open) => !open && setDeleting(null)}
          kind="organization"
          record={deleting}
        />
      )}
    </>
  );
}
