import type { ReactElement, ReactNode } from "react";
import { Tip } from "../components/ui/tooltip.js";

/**
 * A greyed item for a feature that does not exist yet: not clickable, not a link,
 * with a visible "Coming soon" tag. `aria-disabled` tells screen readers it is unavailable.
 */
export function ComingSoon({
  label,
  icon,
  compact = false,
  className = "",
}: {
  label: string;
  icon?: ReactNode;
  /** Icon-only (the collapsed menu rail): the text stays available to screen readers. */
  compact?: boolean;
  className?: string;
}): ReactElement {
  return (
    <Tip label={`${label} (Coming soon)`} side={compact ? "right" : "top"}>
      {/* data-icon-host: the icon still plays its hover motion (Dhruv asked to see the Challans lorry drive). */}
      <span
        data-icon-host=""
        aria-disabled="true"
        className={`flex h-9 cursor-not-allowed items-center gap-3 rounded-md px-3 text-body text-text-muted ${compact ? "justify-center px-0" : ""} ${className}`}
      >
        {icon}
        <span className={compact ? "sr-only" : "min-w-0 flex-1 truncate"}>{label}</span>
        {compact && <span className="sr-only">Coming soon</span>}
        {/* The visible tag always says "Coming soon" (Dhruv, 5 Dec); a long label truncates and keeps its tooltip. */}
        {!compact && (
          <span aria-hidden="true" className="shrink-0 text-caption text-text-muted">
            Coming soon
          </span>
        )}
      </span>
    </Tip>
  );
}

/** The page a not-yet-built nav item leads to. */
export function ComingNextPage(): ReactElement {
  return (
    <div className="flex max-w-xl flex-col gap-2">
      <h1 className="text-h1">This screen comes next</h1>
      <p className="text-body text-text-muted">
        This part of Book Buddha is planned but not built yet. Invoices is the screen to use for now.
      </p>
    </div>
  );
}
