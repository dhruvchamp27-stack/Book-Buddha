import { forwardRef, type ButtonHTMLAttributes } from "react";
import { cn } from "cn";
import { FOCUS_RING } from "../../../app/BusinessSwitcher.js";

/** A square, QuickBooks-style icon button for the report toolbar. Give it an aria-label; wrap it in <Tip> for the hover text. */
export const ToolbarButton = forwardRef<HTMLButtonElement, ButtonHTMLAttributes<HTMLButtonElement>>(function ToolbarButton(
  { className, type = "button", ...props },
  ref,
) {
  return (
    <button
      ref={ref}
      type={type}
      className={cn(
        "inline-flex size-8 items-center justify-center rounded-md text-text-muted hover:bg-hover-tint hover:text-text disabled:pointer-events-none disabled:opacity-50 aria-disabled:cursor-default aria-disabled:opacity-50 aria-disabled:hover:bg-transparent aria-disabled:hover:text-text-muted [&_svg]:size-4",
        FOCUS_RING,
        className,
      )}
      {...props}
    />
  );
});
