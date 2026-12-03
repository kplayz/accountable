import type { ReactNode } from "react";

/** A short line in Instrument Serif, with an optional action under it. */
export function EmptyState({ line, children }: { line: string; children?: ReactNode }) {
  return (
    <div className="grid place-items-center gap-3 rounded-panel bg-panel px-6 py-12 text-center">
      <p className="font-serif text-[22px] text-ink-muted italic">{line}</p>
      {children}
    </div>
  );
}
