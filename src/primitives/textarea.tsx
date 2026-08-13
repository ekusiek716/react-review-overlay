import { forwardRef, type TextareaHTMLAttributes } from "react";
import { cn } from "../cn";

export type TextareaProps = TextareaHTMLAttributes<HTMLTextAreaElement>;

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaProps>(
  ({ className, ...props }, ref) => (
    <textarea
      ref={ref}
      className={cn(
        "w-full rounded-[var(--ro-radius-sm)] border border-[var(--ro-border-medium)] bg-[var(--ro-surface)] px-2.5 py-2 text-sm text-[var(--ro-text-high)] placeholder:text-[var(--ro-text-low)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ro-accent)] disabled:opacity-50",
        className,
      )}
      {...props}
    />
  ),
);
Textarea.displayName = "Textarea";
