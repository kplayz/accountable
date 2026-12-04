import { zodResolver } from "@hookform/resolvers/zod";
import { useId } from "react";
import { type Control, Controller, useForm, useWatch } from "react-hook-form";
import { toast } from "sonner";
import { useContact, useSaveContact } from "@/api/contacts";
import { useOrganizations } from "@/api/organizations";
import type { Contact, ContactInput } from "@/api/types";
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
import { mainContactWarning } from "@/lib/mainContact";
import { type ContactForm, contactSchema } from "@/lib/schemas";
import { STATUSES, type Status } from "@/lib/stages";

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  contact?: Contact;
  /** For a new contact: the organization and status to start with. */
  defaults?: { organizationId?: number | null; status?: Status };
};

/** Adds or edits a contact. Before a move to another organization, it gives the R12 warning. */
export function ContactDialog({ open, onOpenChange, contact, defaults }: Props) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      {open && (
        <DialogContent>
          <DialogTitle>{contact ? "Edit contact" : "Add contact"}</DialogTitle>
          <DialogDescription>
            {contact
              ? `Change the details for ${contact.name}.`
              : "Leave the organization empty for a freelancer."}
          </DialogDescription>
          <ContactFormBody
            contact={contact}
            defaults={defaults}
            onDone={() => onOpenChange(false)}
          />
        </DialogContent>
      )}
    </Dialog>
  );
}

function initialValues(contact?: Contact, defaults?: Props["defaults"]): ContactForm {
  if (!contact) {
    return {
      name: "",
      email: "",
      phone: "",
      job_title: "",
      organization_id: defaults?.organizationId ?? null,
      status: defaults?.status ?? "lead",
    };
  }
  return {
    name: contact.name,
    email: contact.email ?? "",
    phone: contact.phone ?? "",
    job_title: contact.job_title ?? "",
    organization_id: contact.organization?.id ?? null,
    status: contact.status,
  };
}

function toInput(values: ContactForm): ContactInput {
  return {
    name: values.name.trim(),
    email: values.email.trim() || null,
    phone: values.phone.trim() || null,
    job_title: values.job_title.trim() || null,
    organization_id: values.organization_id,
    status: values.status,
  };
}

function ContactFormBody({
  contact,
  defaults,
  onDone,
}: {
  contact?: Contact;
  defaults?: Props["defaults"];
  onDone: () => void;
}) {
  const uid = useId();
  const save = useSaveContact();
  const initial = initialValues(contact, defaults);
  const form = useForm<ContactForm>({
    resolver: zodResolver(contactSchema),
    defaultValues: initial,
  });
  const errors = form.formState.errors;

  const onSubmit = form.handleSubmit(async (values) => {
    const input = toInput(values);
    const body = contact ? changedFields(input, toInput(initial)) : input;
    if (contact && Object.keys(body).length === 0) return onDone();
    try {
      await save.mutateAsync({ id: contact?.id, values: body });
      toast.success(contact ? `Saved ${input.name}` : `Added ${input.name}`);
      onDone();
    } catch (error) {
      showSaveError(form, error, "contact");
    }
  });

  return (
    <form onSubmit={onSubmit} noValidate className="mt-5 grid gap-4">
      <Field id={`${uid}-name`} label="Name" error={errors.name?.message}>
        <Input {...fieldProps(`${uid}-name`, errors.name?.message)} {...form.register("name")} />
      </Field>
      <div className="grid grid-cols-2 gap-4">
        <Field id={`${uid}-email`} label="Email" error={errors.email?.message}>
          <Input
            {...fieldProps(`${uid}-email`, errors.email?.message)}
            type="email"
            {...form.register("email")}
          />
        </Field>
        <Field id={`${uid}-phone`} label="Phone" error={errors.phone?.message}>
          <Input
            {...fieldProps(`${uid}-phone`, errors.phone?.message)}
            type="tel"
            {...form.register("phone")}
          />
        </Field>
      </div>
      <Field id={`${uid}-job`} label="Job title" error={errors.job_title?.message}>
        <Input
          {...fieldProps(`${uid}-job`, errors.job_title?.message)}
          {...form.register("job_title")}
        />
      </Field>
      <OrganizationField
        id={`${uid}-org`}
        control={form.control}
        contact={contact}
        error={errors.organization_id?.message}
      />
      <Field id={`${uid}-status`} label="Status" error={errors.status?.message}>
        <Controller
          control={form.control}
          name="status"
          render={({ field }) => (
            <Select value={field.value} onValueChange={field.onChange}>
              <SelectTrigger id={`${uid}-status`}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {STATUSES.map((s) => (
                  <SelectItem key={s.key} value={s.key}>
                    {s.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
        />
      </Field>
      <DialogFooter>
        <Button variant="secondary" onClick={onDone}>
          Cancel
        </Button>
        <Button type="submit" disabled={form.formState.isSubmitting}>
          {contact ? "Save contact" : "Add contact"}
        </Button>
      </DialogFooter>
    </form>
  );
}

/**
 * The organization picker. Under it goes the R12 warning, while the chosen organization would take
 * the contact off deals where they're main contact.
 */
function OrganizationField({
  id,
  control,
  contact,
  error,
}: {
  id: string;
  control: Control<ContactForm>;
  contact?: Contact;
  error?: string;
}) {
  const organizations = useOrganizations();
  const details = useContact(contact?.id ?? 0, Boolean(contact));
  const organizationId = useWatch({ control, name: "organization_id" });
  const warning = contact
    ? mainContactWarning(
        contact.name,
        contact.organization,
        organizationId,
        details.data?.main_contact_deals ?? [],
      )
    : null;

  return (
    <>
      <Field id={id} label="Organization" error={error}>
        <Controller
          control={control}
          name="organization_id"
          render={({ field }) => (
            <RecordPicker
              id={id}
              value={field.value}
              onChange={field.onChange}
              options={organizations.data ?? []}
              placeholder="No organization"
              searchLabel="Search organizations"
              emptyText="No organizations match."
              clearLabel="No organization"
            />
          )}
        />
      </Field>
      {warning && (
        <p
          role="status"
          className="rounded-control bg-mari-tint px-3 py-2.5 text-[13px] text-mari-ink"
        >
          {warning}
        </p>
      )}
    </>
  );
}
