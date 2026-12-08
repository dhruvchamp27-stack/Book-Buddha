import type { ReactNode } from "react"
import { cn } from "cn"

/**
 * The bar that stays at the bottom of a long form: Cancel (or similar) on the left, the other
 * buttons on the right, secondary first and the main one last.
 */
export function StickyActionBar({
  start,
  children,
  className,
}: {
  start?: ReactNode
  children?: ReactNode
  className?: string
}) {
  return (
    <div
      role="region"
      aria-label="Actions"
      data-slot="sticky-action-bar"
      className={cn(
        "sticky bottom-0 z-10 flex flex-wrap items-center justify-between gap-x-ds-4 gap-y-ds-2 border-t border-border bg-surface px-ds-6 py-ds-3",
        className
      )}
    >
      <div className="flex flex-wrap items-center gap-ds-2">{start}</div>
      <div className="flex flex-wrap items-center justify-end gap-ds-2">{children}</div>
    </div>
  )
}
