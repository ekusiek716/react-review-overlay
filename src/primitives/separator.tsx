import type { HTMLAttributes } from "react";
import { cn } from "../cn";

/** 水平の区切り線。単純な装飾なので Radix には依存しない。 */
export function Separator({
  className,
  ...props
}: HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      role="separator"
      aria-orientation="horizontal"
      className={cn(
        "h-px w-full shrink-0 bg-[var(--ro-border-low)]",
        className,
      )}
      {...props}
    />
  );
}
