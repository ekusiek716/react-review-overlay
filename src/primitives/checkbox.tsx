import { useId, type ComponentPropsWithoutRef, type ReactNode } from "react";
import * as CheckboxPrimitive from "@radix-ui/react-checkbox";
import { Check } from "lucide-react";
import { cn } from "../cn";

export interface CheckboxProps extends Omit<
  ComponentPropsWithoutRef<typeof CheckboxPrimitive.Root>,
  "children"
> {
  label?: ReactNode;
  containerClassName?: string;
}

export function Checkbox({
  label,
  containerClassName,
  className,
  id,
  ...props
}: CheckboxProps) {
  const generatedId = useId();
  const inputId = id ?? generatedId;
  return (
    <div className={cn("flex items-center gap-2", containerClassName)}>
      <CheckboxPrimitive.Root
        id={inputId}
        className={cn(
          "flex size-4 shrink-0 items-center justify-center rounded-[4px] border border-[var(--ro-border-medium)] bg-[var(--ro-surface)] data-[state=checked]:border-[var(--ro-accent)] data-[state=checked]:bg-[var(--ro-accent)] data-[state=checked]:text-[var(--ro-text-on-accent)]",
          className,
        )}
        {...props}
      >
        <CheckboxPrimitive.Indicator>
          <Check className="size-3" />
        </CheckboxPrimitive.Indicator>
      </CheckboxPrimitive.Root>
      {label !== undefined && (
        <label htmlFor={inputId} className="min-w-0 cursor-pointer">
          {label}
        </label>
      )}
    </div>
  );
}
