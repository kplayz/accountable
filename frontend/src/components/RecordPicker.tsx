import { Check, ChevronsUpDown } from "lucide-react";
import { useState } from "react";
import {
  Command,
  CommandEmpty,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import { fieldClass } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";

type Option = { id: number; name: string };

/** Choose an organization or a contact: cmdk in a popover, searchable by name. */
export function RecordPicker({
  id,
  value,
  onChange,
  options,
  placeholder,
  searchLabel,
  emptyText,
  clearLabel,
  invalid,
  disabled,
  describedBy,
}: {
  id: string;
  value: number | null;
  onChange: (value: number | null) => void;
  options: Option[];
  placeholder: string;
  searchLabel: string;
  emptyText: string;
  /** Offer a choice of none, such as "No organization". */
  clearLabel?: string;
  invalid?: boolean;
  disabled?: boolean;
  describedBy?: string;
}) {
  const [open, setOpen] = useState(false);
  const popupId = `${id}-options`;
  const selected = options.find((o) => o.id === value);
  const choose = (next: number | null) => {
    onChange(next);
    setOpen(false);
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          id={id}
          type="button"
          role="combobox"
          aria-expanded={open}
          // The popup is only in the page while it's open.
          aria-controls={open ? popupId : undefined}
          aria-invalid={invalid || undefined}
          aria-describedby={describedBy}
          disabled={disabled}
          className={cn(fieldClass, "flex h-10 items-center justify-between gap-2 text-left")}
        >
          <span className={cn("truncate", !selected && "text-ink-muted")}>
            {selected?.name ?? placeholder}
          </span>
          <ChevronsUpDown aria-hidden className="size-4 shrink-0 text-ink-muted" />
        </button>
      </PopoverTrigger>
      <PopoverContent
        id={popupId}
        aria-label={searchLabel}
        className="w-[var(--radix-popover-trigger-width)] p-2"
      >
        <Command label={searchLabel}>
          <CommandInput placeholder="Search" />
          <CommandList>
            <CommandEmpty>{emptyText}</CommandEmpty>
            {clearLabel && (
              <CommandItem
                value={`-- ${clearLabel}`}
                onSelect={() => choose(null)}
                className="text-ink-muted"
              >
                {clearLabel}
                {value === null && <Check aria-hidden className="ml-auto size-4" />}
              </CommandItem>
            )}
            {options.map((option) => (
              <CommandItem
                key={option.id}
                value={`${option.name} #${option.id}`}
                onSelect={() => choose(option.id)}
              >
                <span className="truncate">{option.name}</span>
                {option.id === value && <Check aria-hidden className="ml-auto size-4 shrink-0" />}
              </CommandItem>
            ))}
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}
