import {
  forwardRef,
  type ComponentPropsWithoutRef,
  type ElementRef,
} from "react";
import * as PopoverPrimitive from "@radix-ui/react-popover";
import { cn } from "../cn";

export const Popover = PopoverPrimitive.Root;
export const PopoverTrigger = PopoverPrimitive.Trigger;
export const PopoverAnchor = PopoverPrimitive.Anchor;

export const PopoverContent = forwardRef<
  ElementRef<typeof PopoverPrimitive.Content>,
  ComponentPropsWithoutRef<typeof PopoverPrimitive.Content>
>(({ className, align = "center", sideOffset = 4, ...props }, ref) => (
  <PopoverPrimitive.Portal>
    <PopoverPrimitive.Content
      ref={ref}
      align={align}
      sideOffset={sideOffset}
      // ポータル先（body 直下）でもオーバーレイ UI として除外判定できるようにする。
      data-comment-ui=""
      className={cn(
        "z-[var(--ro-z-panel)] rounded-[var(--ro-radius-md)] border border-[var(--ro-border-low)] bg-[var(--ro-surface)] p-3 text-[var(--ro-text-high)] shadow-[var(--ro-shadow-md)] outline-none",
        className,
      )}
      {...props}
    />
  </PopoverPrimitive.Portal>
));
PopoverContent.displayName = "PopoverContent";
