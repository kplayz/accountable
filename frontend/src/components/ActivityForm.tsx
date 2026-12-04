import { zodResolver } from "@hookform/resolvers/zod";
import { useId } from "react";
import { useForm, useWatch } from "react-hook-form";
import { toast } from "sonner";
import { useSaveActivity } from "@/api/activities";
import type { ActivityInput, ManualKind, TimelineEntry } from "@/api/types";
import { changedFields, Field, fieldProps, showSaveError } from "@/components/Field";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { toDateTimeLocal } from "@/lib/dates";
import { type ActivityForm as ActivityFormValues, activitySchema } from "@/lib/schemas";
import { cn } from "@/lib/utils";

export const KINDS: { key: ManualKind; name: string }[] = [
  { key: "note", name: "Note" },
  { key: "call", name: "Call" },
  { key: "email", name: "Email" },
];

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** What a new activity is logged on. */
  target?: { contactId: number } | { dealId: number };
  /** A note, call or email to edit. */
  entry?: TimelineEntry;
};

/** "Log activity" and editing a note, call or email (spec 2.5). */
export function ActivityDialog({ open, onOpenChange, target, entry }: Props) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      {open && (
        <DialogContent onOpenAutoFocus={focusDescription}>
          <DialogTitle>{entry ? `Edit ${entry.kind}` : "Log activity"}</DialogTitle>
          <DialogDescription>
            {entry
              ? "Change what happened, or its follow-up."
              : "Add a follow-up date if something needs doing next."}
          </DialogDescription>
          <ActivityForm target={target} entry={entry} onDone={() => onOpenChange(false)} />
        </DialogContent>
      )}
    </Dialog>
  );
}

/**
 * Radix would focus the first field, the Note pill, even when editing a call. Start on the
 * description instead: it's what people open the dialog to write.
 */
function focusDescription(event: Event) {
  event.preventDefault();
  const content = event.currentTarget as HTMLElement;
  content.querySelector<HTMLElement>('[name="description"]')?.focus();
}

function initialValues(entry?: TimelineEntry): ActivityFormValues {
  if (!entry) {
    return {
      kind: "note",
      description: "",
      occurred_at: toDateTimeLocal(new Date()),
      follow_up_date: "",
    };
  }
  return {
    kind: entry.kind as ManualKind,
    description: entry.description,
    occurred_at: toDateTimeLocal(new Date(entry.occurred_at)),
    follow_up_date: entry.follow_up_date ?? "",
  };
}

function toInput(values: ActivityFormValues) {
  return {
    kind: values.kind as ManualKind,
    description: values.description.trim(),
    // datetime-local holds local time; the API stores UTC.
    occurred_at: new Date(values.occurred_at).toISOString(),
    follow_up_date: values.follow_up_date || null,
  };
}

export function ActivityForm({
  target,
  entry,
  onDone,
}: {
  target?: Props["target"];
  entry?: TimelineEntry;
  onDone: () => void;
}) {
  const uid = useId();
  const save = useSaveActivity();
  const initial = initialValues(entry);
  const form = useForm<ActivityFormValues>({
    resolver: zodResolver(activitySchema),
    defaultValues: initial,
  });
  const errors = form.formState.errors;
  const kind = useWatch({ control: form.control, name: "kind" });

  const onSubmit = form.handleSubmit(async (values) => {
    let body: Partial<ActivityInput>;
    if (entry) {
      // Compare the form's own text, so an unchanged time isn't resent with different seconds.
      const changed = changedFields(values, initial);
      const input = toInput(values);
      body = {};
      if (changed.kind !== undefined) body.kind = input.kind;
      if (changed.description !== undefined && input.description !== entry.description)
        body.description = input.description;
      if (changed.occurred_at !== undefined) body.occurred_at = input.occurred_at;
      if (changed.follow_up_date !== undefined) body.follow_up_date = input.follow_up_date;
      if (Object.keys(body).length === 0) return onDone();
    } else {
      body = {
        ...toInput(values),
        contact_id: target && "contactId" in target ? target.contactId : null,
        deal_id: target && "dealId" in target ? target.dealId : null,
      };
    }
    try {
      await save.mutateAsync({ id: entry?.id, values: body });
      toast.success(entry ? `Saved the ${values.kind}` : `Logged the ${values.kind}`);
      onDone();
    } catch (error) {
      showSaveError(form, error, "activity");
    }
  });

  return (
    <form onSubmit={onSubmit} noValidate className="mt-5 grid gap-4">
      <fieldset className="grid gap-1.5">
        <legend className="mb-1.5 text-[13px] font-medium">Type</legend>
        <div className="flex gap-1.5">
          {KINDS.map((k) => (
            <label
              key={k.key}
              className={cn(
                "relative inline-flex h-10 cursor-pointer items-center rounded-full px-4 text-[13px] font-semibold transition-colors has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-focus",
                kind === k.key ? "bg-ink text-on-ink" : "bg-page text-ink hover:bg-slot",
              )}
            >
              <input
                type="radio"
                value={k.key}
                className="absolute inset-0 cursor-pointer appearance-none rounded-full focus-visible:outline-none"
                {...form.register("kind")}
              />
              {k.name}
            </label>
          ))}
        </div>
        {errors.kind && <p className="text-[13px] text-rasp-ink">{errors.kind.message}</p>}
      </fieldset>
      <Field id={`${uid}-description`} label="Description" error={errors.description?.message}>
        <Textarea
          {...fieldProps(`${uid}-description`, errors.description?.message)}
          rows={3}
          {...form.register("description")}
        />
      </Field>
      <div className="grid grid-cols-2 gap-4">
        <Field id={`${uid}-when`} label="When" error={errors.occurred_at?.message}>
          <Input
            {...fieldProps(`${uid}-when`, errors.occurred_at?.message)}
            type="datetime-local"
            {...form.register("occurred_at")}
          />
        </Field>
        <Field
          id={`${uid}-follow-up`}
          label="Follow-up date"
          error={errors.follow_up_date?.message}
          hint="Optional"
        >
          <Input
            {...fieldProps(`${uid}-follow-up`, errors.follow_up_date?.message)}
            type="date"
            {...form.register("follow_up_date")}
          />
        </Field>
      </div>
      <DialogFooter>
        <Button variant="secondary" onClick={onDone}>
          Cancel
        </Button>
        <Button type="submit" disabled={form.formState.isSubmitting}>
          {entry ? `Save ${kind}` : "Log activity"}
        </Button>
      </DialogFooter>
    </form>
  );
}
