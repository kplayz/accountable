import { zodResolver } from "@hookform/resolvers/zod";
import { useId } from "react";
import { Controller, type UseFormReturn, useForm, useWatch } from "react-hook-form";
import { toast } from "sonner";
import { useContacts } from "@/api/contacts";
import { useSaveDeal } from "@/api/deals";
import { useOrganizations } from "@/api/organizations";
import type { Deal, DealInput } from "@/api/types";
import { changedFields, Field, fieldProps, showSaveError } from "@/components/Field";
import { RecordPicker } from "@/components/RecordPicker";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  type DealForm,
  type DealFormValues,
  dealSchema,
  parseDollars,
  parsePercent,
} from "@/lib/schemas";
import { STAGES, type Stage, usualProbability } from "@/lib/stages";

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  deal?: Deal;
  /** For a new deal: the organization and stage to start with. */
  defaults?: { organizationId?: number; stage?: Stage };
};

/**
 * Adds or edits a deal. Choosing a stage fills in its probability (R3), and changing the
 * organization clears the main contact (R11). It never asks about the close date, because the
 * close date is right there in the same form.
 */
export function DealDialog({ open, onOpenChange, deal, defaults }: Props) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      {open && (
        <DialogContent>
          <DialogTitle>{deal ? "Edit deal" : "Add deal"}</DialogTitle>
          <DialogDescription>
            {deal
              ? `Change the details for ${deal.name}.`
              : "A new deal goes to the top of its stage on the board."}
          </DialogDescription>
          <DealFormBody deal={deal} defaults={defaults} onDone={() => onOpenChange(false)} />
        </DialogContent>
      )}
    </Dialog>
  );
}

type DealFormApi = UseFormReturn<DealFormValues, unknown, DealForm>;

function initialValues(deal?: Deal, defaults?: Props["defaults"]): DealFormValues {
  if (!deal) {
    const stage = defaults?.stage ?? "new";
    return {
      name: "",
      organization_id: defaults?.organizationId ?? null,
      main_contact_id: null,
      stage,
      value: "",
      probability: String(usualProbability(stage)),
      close_date: "",
    };
  }
  return {
    name: deal.name,
    organization_id: deal.organization.id,
    main_contact_id: deal.main_contact?.id ?? null,
    stage: deal.stage,
    value: String(deal.value),
    probability: String(deal.probability),
    close_date: deal.close_date,
  };
}

function toInput(values: DealForm | DealFormValues): DealInput {
  return {
    name: values.name.trim(),
    organization_id: values.organization_id as number,
    main_contact_id: values.main_contact_id,
    stage: values.stage,
    value: parseDollars(values.value) ?? 0,
    probability: parsePercent(values.probability) ?? 0,
    close_date: values.close_date,
  };
}

function DealFormBody({
  deal,
  defaults,
  onDone,
}: {
  deal?: Deal;
  defaults?: Props["defaults"];
  onDone: () => void;
}) {
  const uid = useId();
  const save = useSaveDeal();
  const initial = initialValues(deal, defaults);
  const form = useForm<DealFormValues, unknown, DealForm>({
    resolver: zodResolver(dealSchema),
    defaultValues: initial,
  });
  const errors = form.formState.errors;

  const onSubmit = form.handleSubmit(async (values) => {
    const input = toInput(values);
    let body: Partial<DealInput> = input;
    if (deal) {
      body = changedFields(input, toInput(initial));
      // A stage change always carries the probability on screen, even if it matches the old one.
      if (body.stage) body.probability = input.probability;
      if (Object.keys(body).length === 0) return onDone();
    }
    try {
      await save.mutateAsync({ id: deal?.id, values: body });
      toast.success(deal ? `Saved ${input.name}` : `Added ${input.name}`);
      onDone();
    } catch (error) {
      showSaveError(form, error, "deal");
    }
  });

  return (
    <form onSubmit={onSubmit} noValidate className="mt-5 grid gap-4">
      <Field id={`${uid}-name`} label="Name" error={errors.name?.message}>
        <Input {...fieldProps(`${uid}-name`, errors.name?.message)} {...form.register("name")} />
      </Field>
      <OrganizationAndContactFields uid={uid} form={form} />
      <div className="grid grid-cols-2 gap-4">
        <Field id={`${uid}-stage`} label="Stage" error={errors.stage?.message}>
          <Controller
            control={form.control}
            name="stage"
            render={({ field }) => (
              <Select
                value={field.value}
                onValueChange={(next) => {
                  field.onChange(next);
                  form.setValue("probability", String(usualProbability(next as Stage)), {
                    shouldValidate: true,
                  });
                }}
              >
                <SelectTrigger id={`${uid}-stage`}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {STAGES.map((s) => (
                    <SelectItem key={s.key} value={s.key}>
                      {s.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          />
        </Field>
        <Field id={`${uid}-close`} label="Close date" error={errors.close_date?.message}>
          <Input
            {...fieldProps(`${uid}-close`, errors.close_date?.message)}
            type="date"
            {...form.register("close_date")}
          />
        </Field>
        <Field id={`${uid}-value`} label="Value in US dollars" error={errors.value?.message}>
          <Input
            {...fieldProps(`${uid}-value`, errors.value?.message)}
            inputMode="numeric"
            placeholder="50,000"
            className="num"
            {...form.register("value")}
          />
        </Field>
        <Field
          id={`${uid}-probability`}
          label="Probability of close (%)"
          error={errors.probability?.message}
        >
          <Input
            {...fieldProps(`${uid}-probability`, errors.probability?.message)}
            inputMode="numeric"
            className="num"
            {...form.register("probability")}
          />
        </Field>
      </div>
      <DialogFooter>
        <Button variant="secondary" onClick={onDone}>
          Cancel
        </Button>
        <Button type="submit" disabled={form.formState.isSubmitting}>
          {deal ? "Save deal" : "Add deal"}
        </Button>
      </DialogFooter>
    </form>
  );
}

/**
 * The organization and main contact pickers. The main contact must work at the organization (R11),
 * so it waits for one, lists only its people, and is cleared when the organization changes.
 */
function OrganizationAndContactFields({ uid, form }: { uid: string; form: DealFormApi }) {
  const organizations = useOrganizations();
  const contacts = useContacts();
  const organizationId = useWatch({ control: form.control, name: "organization_id" });
  const errors = form.formState.errors;
  const people = (contacts.data ?? []).filter(
    (c) => organizationId !== null && c.organization?.id === organizationId,
  );

  return (
    <>
      <Field id={`${uid}-org`} label="Organization" error={errors.organization_id?.message}>
        <Controller
          control={form.control}
          name="organization_id"
          render={({ field }) => (
            <RecordPicker
              id={`${uid}-org`}
              value={field.value}
              onChange={(next) => {
                if (next !== field.value) form.setValue("main_contact_id", null);
                field.onChange(next);
              }}
              options={organizations.data ?? []}
              placeholder="Choose an organization"
              searchLabel="Search organizations"
              emptyText="No organizations match."
              invalid={Boolean(errors.organization_id)}
              describedBy={errors.organization_id ? `${uid}-org-error` : undefined}
            />
          )}
        />
      </Field>
      <Field
        id={`${uid}-contact`}
        label="Main contact"
        error={errors.main_contact_id?.message}
        hint={organizationId === null ? "Choose the organization first." : undefined}
      >
        <Controller
          control={form.control}
          name="main_contact_id"
          render={({ field }) => (
            <RecordPicker
              id={`${uid}-contact`}
              value={field.value}
              onChange={field.onChange}
              options={people}
              placeholder="No main contact"
              searchLabel="Search contacts"
              emptyText="No contacts at this organization."
              clearLabel="No main contact"
              disabled={organizationId === null}
            />
          )}
        />
      </Field>
    </>
  );
}
