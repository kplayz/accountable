import type { ComponentProps, ReactNode } from "react";
import { cn } from "@/lib/utils";

/** White, with 16px corners and no outline or shadow. */
export function Panel({ className, ...props }: ComponentProps<"section">) {
  return <section className={cn("rounded-panel bg-panel px-6 py-[22px]", className)} {...props} />;
}

/** A panel's heading row: the title, an optional line under it, and anything on the right. */
export function PanelHeader({
  title,
  sub,
  children,
  id,
}: {
  title: string;
  sub?: ReactNode;
  children?: ReactNode;
  id?: string;
}) {
  return (
    <div className="mb-3.5 flex items-start justify-between gap-4">
      <div className="min-w-0">
        <h2 id={id} className="text-[17px] font-semibold tracking-[-0.01em]">
          {title}
        </h2>
        {sub && <p className="mt-0.5 text-[13px] text-ink-muted">{sub}</p>}
      </div>
      {children}
    </div>
  );
}
