import { cva, type VariantProps } from "class-variance-authority";
import { AlertCircle, CheckCircle2, Info, TriangleAlert } from "lucide-react";
import type { ComponentType } from "react";
import { cn } from "../cn";

const alertVariants = cva(
  "flex items-start gap-2 rounded-[var(--ro-radius-sm)] border px-3 py-2 text-left",
  {
    variants: {
      variant: {
        info: "border-[var(--ro-info)] bg-[var(--ro-info-surface)] text-[var(--ro-text-high)]",
        error:
          "border-[var(--ro-danger)] bg-[var(--ro-danger-surface)] text-[var(--ro-text-high)]",
        success:
          "border-[var(--ro-success)] bg-[var(--ro-success-surface)] text-[var(--ro-text-high)]",
        caution:
          "border-[var(--ro-warning)] bg-[var(--ro-warning-surface)] text-[var(--ro-text-high)]",
      },
    },
    defaultVariants: { variant: "info" },
  },
);

const icons: Record<string, ComponentType<{ className?: string }>> = {
  info: Info,
  error: AlertCircle,
  success: CheckCircle2,
  caution: TriangleAlert,
};

export interface AlertProps extends VariantProps<typeof alertVariants> {
  title?: string;
  description: string;
  className?: string;
}

export function Alert({ variant, title, description, className }: AlertProps) {
  const Icon = icons[variant ?? "info"] ?? Info;
  return (
    <div role="status" className={cn(alertVariants({ variant }), className)}>
      <Icon className="mt-0.5 size-4 shrink-0" />
      <div className="flex min-w-0 flex-col gap-0.5">
        {title && <span className="ro-typo-label-sm">{title}</span>}
        <span className="ro-typo-body-sm text-[var(--ro-text-medium)]">
          {description}
        </span>
      </div>
    </div>
  );
}
