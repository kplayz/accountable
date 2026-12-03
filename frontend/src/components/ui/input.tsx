import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

/** Filled with the page grey, no border, 10px corners. Invalid fields get a Raspberry ring. */
export const fieldClass =
  "w-full rounded-control border-0 bg-page px-3 text-ink placeholder:text-ink-muted aria-invalid:shadow-[inset_0_0_0_1.5px_var(--color-rasp-ink)] disabled:opacity-60";

export function Input({ className, ...props }: ComponentProps<"input">) {
  return <input className={cn(fieldClass, "h-10", className)} {...props} />;
}
