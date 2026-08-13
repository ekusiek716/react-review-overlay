import type { HTMLAttributes } from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "../cn";

export const badgeVariants = cva(
  "inline-flex items-center rounded-full border px-2 py-0.5 text-[0.6875rem] font-medium leading-4",
  {
    variants: {
      variant: {
        muted:
          "border-[var(--ro-border-low)] bg-[var(--ro-surface-muted)] text-[var(--ro-text-medium)]",
        info: "border-[var(--ro-info)] bg-[var(--ro-info-surface)] text-[var(--ro-info)]",
        warning:
          "border-[var(--ro-warning)] bg-[var(--ro-warning-surface)] text-[var(--ro-warning)]",
        success:
          "border-[var(--ro-success)] bg-[var(--ro-success-surface)] text-[var(--ro-success)]",
      },
    },
    defaultVariants: { variant: "muted" },
  },
);

export interface BadgeProps
  extends HTMLAttributes<HTMLSpanElement>, VariantProps<typeof badgeVariants> {}

export function Badge({ className, variant, ...props }: BadgeProps) {
  return (
    <span className={cn(badgeVariants({ variant }), className)} {...props} />
  );
}
