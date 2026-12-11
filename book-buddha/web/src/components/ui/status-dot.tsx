import type { ReactElement, ReactNode } from "react";

export type StatusTone = "neutral" | "info" | "warning" | "success" | "danger" | "primary";

// Full class names so Tailwind can see them.
const FILL: Record<StatusTone, string> = {
  neutral: "bg-neutral",
  info: "bg-info",
  warning: "bg-warning",
  success: "bg-success",
  danger: "bg-danger",
  primary: "bg-primary",
};
const RING: Record<StatusTone, string> = {
  neutral: "text-neutral",
  info: "text-info",
  warning: "text-warning",
  success: "text-success",
  danger: "text-danger",
  primary: "text-primary",
};
const WORD: Record<StatusTone, string> = {
  neutral: "text-text-muted",
  info: "text-text",
  warning: "text-text",
  success: "text-text",
  danger: "text-danger",
  primary: "text-text",
};

/** A status as a small coloured dot plus the plain word; no fill behind it. The word is the meaning, the dot is decoration. */
export function StatusDot({ tone, hollow, children }: { tone: StatusTone; hollow?: boolean; children: ReactNode }): ReactElement {
  return (
    <span data-slot="status" className={`inline-flex items-center gap-ds-2 whitespace-nowrap text-small ${WORD[tone]}`}>
      <span
        aria-hidden="true"
        className={`size-2 shrink-0 rounded-full ${hollow === true ? `border-[1.5px] border-current ${RING[tone]}` : FILL[tone]}`}
      />
      {children}
    </span>
  );
}
