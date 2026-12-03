import * as CheckboxPrimitive from "@radix-ui/react-checkbox";
import { Check } from "lucide-react";
import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

type CheckboxProps = ComponentProps<typeof CheckboxPrimitive.Root> & { alert?: boolean };

/** A round box, as in the mockup. `alert` rings it in the darker Raspberry, for overdue follow-ups. */
export function Checkbox({ className, alert, ...props }: CheckboxProps) {
  return (
    <CheckboxPrimitive.Root
      className={cn(
        "grid size-[18px] shrink-0 place-items-center rounded-full bg-panel shadow-[inset_0_0_0_1.5px_var(--color-lost)] transition-colors hover:shadow-[inset_0_0_0_1.5px_var(--color-ink-muted)] data-[state=checked]:bg-sea data-[state=checked]:shadow-none",
        alert && "shadow-[inset_0_0_0_1.5px_var(--color-rasp-ink)]",
        className,
      )}
      {...props}
    >
      <CheckboxPrimitive.Indicator>
        <Check aria-hidden className="size-3 text-ink" strokeWidth={3} />
      </CheckboxPrimitive.Indicator>
    </CheckboxPrimitive.Root>
  );
}
