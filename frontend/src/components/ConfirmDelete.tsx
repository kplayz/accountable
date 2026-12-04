import { skipToken, useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import { deleteActivity } from "@/api/activities";
import { queryClient } from "@/api/client";
import { contactImpact, deleteContact } from "@/api/contacts";
import { dealImpact, deleteDeal } from "@/api/deals";
import { deleteOrganization, organizationImpact } from "@/api/organizations";
import type { ContactImpact, DealImpact, OrganizationImpact } from "@/api/types";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import {
  activityDeleteText,
  contactDeleteText,
  dealDeleteText,
  organizationDeleteText,
} from "@/lib/deleteImpact";

export type DeleteKind = "organization" | "contact" | "deal" | "activity";

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  kind: DeleteKind;
  /** For an activity, `name` is its kind: note, call or email. */
  record: { id: number; name: string };
  /** Runs once the record is gone, before the data reloads, such as going back to the list. */
  onDeleted?: () => void;
};

const IMPACT = {
  organization: organizationImpact,
  contact: contactImpact,
  deal: dealImpact,
};

function sentence(kind: DeleteKind, name: string, impact: unknown): string {
  if (kind === "organization") return organizationDeleteText(name, impact as OrganizationImpact);
  if (kind === "contact") return contactDeleteText(name, impact as ContactImpact);
  if (kind === "deal") return dealDeleteText(name, impact as DealImpact);
  return activityDeleteText(name);
}

const REMOVE = {
  organization: deleteOrganization,
  contact: deleteContact,
  deal: deleteDeal,
  activity: deleteActivity,
};

/** R13: asks first, names the record, and says what happens to the linked records, with counts. */
export function ConfirmDelete({ open, onOpenChange, kind, record, onDeleted }: Props) {
  const [busy, setBusy] = useState(false);
  const impact = useQuery({
    queryKey: ["delete-impact", kind, record.id],
    // An activity's sentence needs nothing from the server.
    queryFn: kind === "activity" ? skipToken : () => IMPACT[kind](record.id),
    enabled: open,
    gcTime: 0,
    staleTime: 0,
  });
  const ready = kind === "activity" || impact.data !== undefined;
  const label = kind === "activity" ? `Delete ${record.name}` : `Delete ${kind}`;

  async function confirm() {
    setBusy(true);
    try {
      await REMOVE[kind](record.id);
    } catch {
      setBusy(false);
      toast.error(
        `Couldn't delete ${kind === "activity" ? `the ${record.name}` : record.name}. Try again.`,
      );
      return;
    }
    onOpenChange(false);
    setBusy(false);
    toast.success(kind === "activity" ? `Deleted the ${record.name}` : `Deleted ${record.name}`);
    onDeleted?.();
    // Reload everything except the queries about the deleted record (its own and its delete
    // impact), which would only find a 404.
    const aboutDeleted = (key: readonly unknown[]) =>
      (key[0] === kind && key[1] === record.id) ||
      (key[0] === "delete-impact" && key[1] === kind && key[2] === record.id);
    await queryClient.cancelQueries({ predicate: (query) => aboutDeleted(query.queryKey) });
    void queryClient.invalidateQueries({ predicate: (query) => !aboutDeleted(query.queryKey) });
  }

  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent>
        <AlertDialogTitle>{label}</AlertDialogTitle>
        <AlertDialogDescription>
          {ready
            ? sentence(kind, record.name, impact.data)
            : impact.isError
              ? "Couldn't check what this deletes. Try again."
              : "Checking what this deletes"}
        </AlertDialogDescription>
        <AlertDialogFooter>
          <AlertDialogCancel asChild>
            <Button variant="secondary">Cancel</Button>
          </AlertDialogCancel>
          <Button variant="danger" disabled={!ready || busy} onClick={confirm}>
            {label}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
