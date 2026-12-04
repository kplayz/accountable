import type { ReactNode } from "react";
import type { FieldValues, Path, UseFormReturn } from "react-hook-form";
import { toast } from "sonner";
import { ApiError } from "@/api/client";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";

/** A labelled form field with its error message under it. */
export function Field({
  id,
  label,
  error,
  hint,
  className,
  children,
}: {
  id: string;
  label: string;
  error?: string;
  hint?: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div className={cn("grid content-start gap-1.5", className)}>
      <Label htmlFor={id}>{label}</Label>
      {children}
      {error ? (
        <p id={`${id}-error`} className="text-[13px] text-rasp-ink">
          {error}
        </p>
      ) : (
        hint && <p className="text-[13px] text-ink-muted">{hint}</p>
      )}
    </div>
  );
}

/** Props that tie an input to its Field's label and error. */
export function fieldProps(id: string, error?: string) {
  return {
    id,
    "aria-invalid": error ? true : undefined,
    "aria-describedby": error ? `${id}-error` : undefined,
  };
}

/**
 * Shows the server's 422 messages on their fields. Anything else gets a message that says what
 * failed and what to do.
 */
export function showSaveError<T extends FieldValues>(
  form: Pick<UseFormReturn<T>, "getValues" | "setError">,
  error: unknown,
  what: string,
) {
  if (error instanceof ApiError && error.status === 422 && Object.keys(error.fields).length > 0) {
    const known = Object.keys(form.getValues());
    let placed = false;
    for (const [field, message] of Object.entries(error.fields)) {
      if (known.includes(field)) {
        form.setError(field as Path<T>, { message });
        placed = true;
      }
    }
    if (placed) return;
    toast.error(error.message);
    return;
  }
  toast.error(`Couldn't save the ${what}. Try again.`);
}

/** The fields whose values differ from the record's, so an edit sends only what changed. */
export function changedFields<T extends Record<string, unknown>>(next: T, before: T): Partial<T> {
  const out: Partial<T> = {};
  for (const key of Object.keys(next) as (keyof T)[]) {
    if (next[key] !== before[key]) out[key] = next[key];
  }
  return out;
}
