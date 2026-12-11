import * as React from "react"
import { cn } from "cn"

/**
 * True when this element is (or sits inside) a select whose picker list is open. With customizable selects
 * the list lives in the page, so Escape reaches dialogs too; they use this to let Escape close only the list.
 * While the list is open Chrome focuses the highlighted <option>, not the <select>, hence `closest`.
 * `:open` throws in jsdom and older browsers, which means "not open".
 */
function isOpenSelect(el: Element | null): boolean {
  const select = el?.closest("select") ?? null
  if (select === null) return false
  try {
    return select.matches(":open")
  } catch {
    return false
  }
}

/**
 * While a select's list is open, Escape belongs to the list. Radix dialogs and drawers listen for Escape on the
 * document, so this stops the key on the window first (capture phase). It does NOT preventDefault: Chrome must
 * still close the list. Checked live in Chrome (S47): 1st Escape closes the list, 2nd closes the drawer.
 */
function stopEscapeForOpenSelect(event: KeyboardEvent): void {
  if (event.key === "Escape" && isOpenSelect(document.activeElement)) event.stopPropagation()
}

if (typeof window !== "undefined") window.addEventListener("keydown", stopEscapeForOpenSelect, { capture: true })

/**
 * A plain (native) select in the shadcn input style. Native on purpose: it works with the keyboard,
 * screen readers and on every browser without extra code. The first option is usually a blank "Select…".
 * In Chrome 135+ it opens in the app's own style (`appearance: base-select`, styles/app.css; S47-3).
 */
function Select({ className, ...props }: React.ComponentProps<"select">) {
  return (
    <select
      data-slot="select"
      className={cn(
        "h-9 w-full min-w-0 rounded-md border border-input bg-transparent px-3 py-1 text-base shadow-xs transition-[color,box-shadow] outline-none md:text-sm dark:bg-input/30",
        "focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50",
        "disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-50",
        "aria-invalid:border-destructive aria-invalid:ring-destructive/20 dark:aria-invalid:ring-destructive/40",
        className
      )}
      {...props}
    />
  )
}

export { Select, isOpenSelect, stopEscapeForOpenSelect }
