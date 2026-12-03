import type { MouseEvent } from "react";
import { Link } from "react-router";
import { cn } from "@/lib/utils";

export type RecordKind = "organization" | "contact" | "deal";

export function recordPath(kind: RecordKind, id: number): string {
  return `/${kind}s/${id}`;
}

/** Every record name, on every screen, links to the record's page (spec 2.3). */
export function RecordLink({
  kind,
  record,
  className,
}: {
  kind: RecordKind;
  record: { id: number; name: string };
  className?: string;
}) {
  return (
    <Link
      to={recordPath(kind, record.id)}
      onClick={(event: MouseEvent) => event.stopPropagation()}
      className={cn("font-medium text-ceru-ink hover:underline", className)}
    >
      {record.name}
    </Link>
  );
}
