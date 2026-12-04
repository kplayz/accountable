import { zodResolver } from "@hookform/resolvers/zod";
import { useId } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { useOrganizations, useSaveOrganization } from "@/api/organizations";
import type { Organization, OrganizationInput } from "@/api/types";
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
import { type OrganizationForm, organizationSchema } from "@/lib/schemas";

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  organization?: Organization;
};

/** Adds or edits an organization. */
export function OrganizationDialog({ open, onOpenChange, organization }: Props) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      {open && (
        <DialogContent>
          <DialogTitle>{organization ? "Edit organization" : "Add organization"}</DialogTitle>
          <DialogDescription>
            {organization
              ? `Change the details for ${organization.name}.`
              : "Only the name is needed."}
          </DialogDescription>
          <OrganizationFormBody organization={organization} onDone={() => onOpenChange(false)} />
        </DialogContent>
      )}
    </Dialog>
  );
}

function initialValues(organization?: Organization): OrganizationForm {
  if (!organization) return { name: "", website: "", industry: "", notes: "" };
  return {
    name: organization.name,
    website: organization.website ?? "",
    industry: organization.industry ?? "",
    notes: organization.notes ?? "",
  };
}

function toInput(values: OrganizationForm): OrganizationInput {
  return {
    name: values.name.trim(),
    website: values.website.trim() || null,
    industry: values.industry.trim() || null,
    notes: values.notes.trim() || null,
  };
}

function OrganizationFormBody({
  organization,
  onDone,
}: {
  organization?: Organization;
  onDone: () => void;
}) {
  const uid = useId();
  const save = useSaveOrganization();
  const organizations = useOrganizations();
  const industries = [
    ...new Set((organizations.data ?? []).map((o) => o.industry).filter(Boolean) as string[]),
  ].sort();

  const initial = initialValues(organization);
  const form = useForm<OrganizationForm>({
    resolver: zodResolver(organizationSchema),
    defaultValues: initial,
  });
  const errors = form.formState.errors;

  const onSubmit = form.handleSubmit(async (values) => {
    const input = toInput(values);
    const body = organization ? changedFields(input, toInput(initial)) : input;
    if (organization && Object.keys(body).length === 0) return onDone();
    try {
      await save.mutateAsync({ id: organization?.id, values: body });
      toast.success(organization ? `Saved ${input.name}` : `Added ${input.name}`);
      onDone();
    } catch (error) {
      showSaveError(form, error, "organization");
    }
  });

  return (
    <form onSubmit={onSubmit} noValidate className="mt-5 grid gap-4">
      <Field id={`${uid}-name`} label="Name" error={errors.name?.message}>
        <Input {...fieldProps(`${uid}-name`, errors.name?.message)} {...form.register("name")} />
      </Field>
      <Field id={`${uid}-website`} label="Website" error={errors.website?.message}>
        <Input
          {...fieldProps(`${uid}-website`, errors.website?.message)}
          placeholder="harborhealth.example"
          {...form.register("website")}
        />
      </Field>
      <Field id={`${uid}-industry`} label="Industry" error={errors.industry?.message}>
        <Input
          {...fieldProps(`${uid}-industry`, errors.industry?.message)}
          list={`${uid}-industries`}
          autoComplete="off"
          {...form.register("industry")}
        />
        <datalist id={`${uid}-industries`}>
          {industries.map((industry) => (
            <option key={industry} value={industry} />
          ))}
        </datalist>
      </Field>
      <Field id={`${uid}-notes`} label="Notes" error={errors.notes?.message}>
        <Textarea
          {...fieldProps(`${uid}-notes`, errors.notes?.message)}
          rows={4}
          {...form.register("notes")}
        />
      </Field>
      <DialogFooter>
        <Button variant="secondary" onClick={onDone}>
          Cancel
        </Button>
        <Button type="submit" disabled={form.formState.isSubmitting}>
          {organization ? "Save organization" : "Add organization"}
        </Button>
      </DialogFooter>
    </form>
  );
}
