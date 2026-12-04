import { Moon } from "lucide-react";
import { useState } from "react";
import { cn } from "@/lib/utils";

/** Where the choice is saved. index.html reads it before the page draws. */
const SAVED_MODE = "accountable-theme";

/**
 * The sidebar's "Dark mode" switch (2.7). It puts the dark class on <html> and saves the choice.
 * It starts from the class, which index.html has already set from the saved choice.
 */
export function ThemeToggle() {
  const [dark, setDark] = useState(() => document.documentElement.classList.contains("dark"));

  const toggle = () => {
    const next = !dark;
    document.documentElement.classList.toggle("dark", next);
    try {
      localStorage.setItem(SAVED_MODE, next ? "dark" : "light");
    } catch {
      // Storage that's full or blocked only means the choice isn't remembered.
    }
    setDark(next);
  };

  return (
    <button
      type="button"
      role="switch"
      aria-checked={dark}
      onClick={toggle}
      className="flex h-10 w-full items-center gap-3 rounded-control px-3 font-medium transition-colors hover:bg-white/8 hover:text-white focus-visible:outline-sea"
    >
      <Moon aria-hidden className="size-[18px] shrink-0" strokeWidth={1.75} />
      Dark mode
      <span
        aria-hidden
        className={cn(
          "ml-auto flex h-[18px] w-8 shrink-0 items-center rounded-full p-0.5 transition-colors",
          dark ? "bg-sea" : "bg-white/15",
        )}
      >
        <span
          className={cn(
            "size-3.5 rounded-full transition-transform",
            dark ? "translate-x-3.5 bg-midnight" : "bg-mist",
          )}
        />
      </span>
    </button>
  );
}
