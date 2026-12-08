import * as React from "react"
import { cn } from "cn"
import { Tooltip as TooltipPrimitive } from "radix-ui"

function TooltipProvider({
  delayDuration = 300,
  ...props
}: React.ComponentProps<typeof TooltipPrimitive.Provider>) {
  return <TooltipPrimitive.Provider data-slot="tooltip-provider" delayDuration={delayDuration} {...props} />
}

/** Self-contained: owns its provider, so no app-level or test-level provider is needed. */
function Tooltip(props: React.ComponentProps<typeof TooltipPrimitive.Root>) {
  return (
    <TooltipProvider>
      <TooltipPrimitive.Root data-slot="tooltip" {...props} />
    </TooltipProvider>
  )
}

function TooltipTrigger(props: React.ComponentProps<typeof TooltipPrimitive.Trigger>) {
  return <TooltipPrimitive.Trigger data-slot="tooltip-trigger" {...props} />
}

function TooltipContent({
  className,
  side = "top",
  sideOffset = 6,
  children,
  ...props
}: React.ComponentProps<typeof TooltipPrimitive.Content>) {
  return (
    <TooltipPrimitive.Portal>
      <TooltipPrimitive.Content
        data-slot="tooltip-content"
        side={side}
        sideOffset={sideOffset}
        className={cn(
          "text-small z-50 max-w-[280px] rounded-sm bg-text px-ds-2 py-ds-1 break-words text-surface shadow-lg",
          className
        )}
        {...props}
      >
        {children}
      </TooltipPrimitive.Content>
    </TooltipPrimitive.Portal>
  )
}

function isCutOff(trigger: HTMLElement | null): boolean {
  if (!trigger) return false
  const target = trigger.matches(".truncate") ? trigger : (trigger.querySelector<HTMLElement>(".truncate") ?? trigger)
  return target.scrollWidth > target.clientWidth
}

function setRef<T>(ref: React.Ref<T> | undefined, value: T | null) {
  if (typeof ref === "function") ref(value)
  else if (ref) (ref as React.MutableRefObject<T | null>).current = value
}

/**
 * Wraps a single ref-able element with a tooltip. Empty label returns children unchanged.
 * `whenTruncated`: the tooltip opens only when the text is really cut off (checked as it would open).
 */
function Tip({
  label,
  side,
  whenTruncated,
  children,
}: {
  label?: React.ReactNode
  side?: React.ComponentProps<typeof TooltipPrimitive.Content>["side"]
  whenTruncated?: boolean
  children: React.ReactElement
}) {
  const triggerRef = React.useRef<HTMLElement | null>(null)
  const [open, setOpen] = React.useState(false)
  if (label === undefined || label === null || label === false || label === "") return children

  const childRef = (children.props as { ref?: React.Ref<HTMLElement> }).ref
  const child = whenTruncated
    ? React.cloneElement(children, {
        ref: (node: HTMLElement | null) => {
          triggerRef.current = node
          setRef(childRef, node)
        },
      } as Record<string, unknown>)
    : children

  const controlled = whenTruncated
    ? { open, onOpenChange: (next: boolean) => setOpen(next && isCutOff(triggerRef.current)) }
    : {}

  return (
    <Tooltip {...controlled}>
      <TooltipTrigger asChild>{child}</TooltipTrigger>
      <TooltipContent side={side}>{label}</TooltipContent>
    </Tooltip>
  )
}

export { Tip, Tooltip, TooltipContent, TooltipProvider, TooltipTrigger }
