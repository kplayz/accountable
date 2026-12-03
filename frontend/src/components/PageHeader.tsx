import type { ReactNode } from "react";

/** The page title, with anything beside it (figures, pills) and the page's buttons on the right. */
export function PageHeader({
  title,
  below,
  beside,
  actions,
}: {
  title: ReactNode;
  below?: ReactNode;
  beside?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <header className="mb-6 flex min-h-10 flex-wrap items-end gap-x-12 gap-y-3">
      <div className="min-w-0">
        <h1 className="text-title font-semibold tracking-[-0.02em]">{title}</h1>
        {below}
      </div>
      {beside}
      {actions && <div className="ml-auto flex items-center gap-2">{actions}</div>}
    </header>
  );
}
