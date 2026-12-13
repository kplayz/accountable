import { Pencil, Trash2 } from "lucide-react";
import type { ReactNode } from "react";
import { useParams } from "react-router";
import { Button } from "@/components/ui/button";

/** The record id in the address, or null when it isn't a whole number. */
export function useRecordId(): number | null {
  const { id } = useParams();
  return id && /^\d+$/.test(id) ? Number(id) : null;
}

/** Edit and Delete, in a record page's header. */
export function RecordActions({
  noun,
  onEdit,
  onDelete,
}: {
  noun: string;
  onEdit: () => void;
  onDelete: () => void;
}) {
  return (
    <>
      <Button variant="onPage" onClick={onEdit}>
        <Pencil aria-hidden />
        Edit {noun}
      </Button>
      <Button
        variant="onPage"
        className="hover:bg-rasp-tint hover:text-rasp-ink"
        onClick={onDelete}
      >
        <Trash2 aria-hidden />
        Delete {noun}
      </Button>
    </>
  );
}

/**
 * A record page's two columns: details and lists on the left, the timeline on the right. They
 * stack when the page is narrow, such as beside the Copilot panel.
 */
export function RecordColumns({ children }: { children: ReactNode }) {
  return (
    <div className="grid items-start gap-5 @3xl:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
      {children}
    </div>
  );
}
