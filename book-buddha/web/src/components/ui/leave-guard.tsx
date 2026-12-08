import { useEffect, useRef, type ReactElement } from "react"
import { useBlocker } from "react-router"
import { Button } from "./button.js"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "./dialog.js"

/**
 * While `when` is true (the form has unsaved typing): leaving the screen inside the app asks first
 * (react-router `useBlocker`, needs a data router), and closing or reloading the tab triggers the
 * browser's own warning. Render the returned element once on the screen.
 */
export function useLeaveGuard(when: boolean): ReactElement {
  const blocker = useBlocker(when)
  const keepRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    if (!when) return
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault()
      e.returnValue = ""
    }
    window.addEventListener("beforeunload", onBeforeUnload)
    return () => window.removeEventListener("beforeunload", onBeforeUnload)
  }, [when])

  const blocked = blocker.state === "blocked"
  return (
    <Dialog open={blocked} onOpenChange={(o) => { if (!o && blocker.state === "blocked") blocker.reset() }}>
      <DialogContent
        onOpenAutoFocus={(e) => {
          e.preventDefault()
          keepRef.current?.focus()
        }}
      >
        <DialogHeader>
          <DialogTitle>Leave without saving?</DialogTitle>
          <DialogDescription>What you typed on this page will be lost.</DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button variant="outline" onClick={() => blocker.state === "blocked" && blocker.proceed()}>Leave</Button>
          <Button ref={keepRef} onClick={() => blocker.state === "blocked" && blocker.reset()}>Keep editing</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
