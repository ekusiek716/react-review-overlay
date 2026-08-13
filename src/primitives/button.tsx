import { forwardRef, type ButtonHTMLAttributes } from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "../cn";

/**
 * shadcn/ui 流の cva ベースボタン。バリアントはレビューオーバーレイで実際に
 * 使うものだけに絞り、色は全て `--ro-*` 変数を経由する。
 */
export const buttonVariants = cva(
  "inline-flex items-center justify-center gap-1.5 font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ro-accent)] focus-visible:ring-offset-1 disabled:pointer-events-none disabled:opacity-50",
  {
    variants: {
      variant: {
        primary:
          "bg-[var(--ro-accent)] text-[var(--ro-text-on-accent)] hover:opacity-90",
        secondary:
          "bg-[var(--ro-surface-muted)] text-[var(--ro-text-high)] hover:brightness-95 border border-[var(--ro-border-low)]",
        ghost:
          "bg-transparent text-[var(--ro-text-medium)] hover:bg-[var(--ro-surface-muted)]",
        destructive:
          "bg-[var(--ro-danger)] text-[var(--ro-text-on-accent)] hover:opacity-90",
      },
      size: {
        sm: "h-8 rounded-[var(--ro-radius-sm)] px-2.5 text-xs",
        md: "h-9 rounded-[var(--ro-radius-md)] px-3 text-sm",
        icon: "size-9 rounded-[var(--ro-radius-md)] p-0",
      },
    },
    defaultVariants: {
      variant: "primary",
      size: "md",
    },
  },
);

export interface ButtonProps
  extends
    ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  /** Popover / Dialog の Trigger へ渡すときに、子要素側へ props を委譲する。 */
  asChild?: boolean;
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild = false, type, ...props }, ref) => {
    const Component = asChild ? Slot : "button";
    return (
      <Component
        ref={ref}
        // asChild のときは子要素が button とは限らないため type を渡さない。
        {...(asChild ? {} : { type: type ?? "button" })}
        className={cn(buttonVariants({ variant, size }), className)}
        {...props}
      />
    );
  },
);
Button.displayName = "Button";
