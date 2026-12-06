import type { Stamps } from "@/api/types";
import { formatDayOf } from "@/lib/dates";

/**
 * Who added a record and who last changed it, under its details (R25). "Last changed" shows once
 * the record has changed since it was added. A record from before sign-in has no one recorded, so
 * it says only when it was added.
 */
export function AddedBy({ record }: { record: Stamps }) {
  const { created_by, updated_by } = record;
  const changed = updated_by !== null && record.updated_at !== record.created_at;
  return (
    <div className="mt-5 grid gap-0.5 text-small text-ink-muted">
      <p>
        {created_by
          ? `Added by ${created_by.name} on ${formatDayOf(record.created_at)}`
          : `Added on ${formatDayOf(record.created_at)}`}
      </p>
      {changed && (
        <p>{`Last changed by ${updated_by.name} on ${formatDayOf(record.updated_at)}`}</p>
      )}
    </div>
  );
}
