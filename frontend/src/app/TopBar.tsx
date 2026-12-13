import { Sparkles } from "lucide-react";
import type { Ref } from "react";
import { cn } from "@/lib/utils";

/** The 64px bar above every page (2.3), with the button that opens the Copilot panel. */
export function TopBar({
  copilotOpen,
  onCopilot,
  buttonRef,
}: {
  copilotOpen: boolean;
  onCopilot: () => void;
  buttonRef: Ref<HTMLButtonElement>;
}) {
  return (
    <header
      className={cn(
        "flex h-16 shrink-0 items-center justify-end px-8",
        // Stays with the panel, which would otherwise have a blank strip above it.
        copilotOpen && "sticky top-0 z-10 bg-page",
      )}
    >
      <button
        ref={buttonRef}
        type="button"
        aria-expanded={copilotOpen}
        onClick={onCopilot}
        className={cn(
          "flex h-10 items-center gap-2 rounded-control px-4 font-semibold transition-colors",
          copilotOpen ? "bg-ink text-on-ink" : "bg-panel text-ink hover:bg-slot",
        )}
      >
        <Sparkles aria-hidden className="size-4" />
        Copilot
      </button>
    </header>
  );
}
