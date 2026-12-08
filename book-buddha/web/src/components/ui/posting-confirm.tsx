import { useCallback, useRef, useState, type ReactElement } from "react"
import { Button } from "./button.js"
import { Checkbox } from "./checkbox.js"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "./dialog.js"
import { formatDateShort } from "../../lib/date-entry.js"
import { confirmNeedsOf, type PostingFlags, type PostingNeed } from "../../lib/posting.js"

type Ask = { needs: PostingNeed[]; openingDate?: string }

function flagsFor(needs: PostingNeed[]): PostingFlags {
  const f: PostingFlags = {}
  if (needs.includes("BACKDATED_MONTH")) f.confirmBackdatedMonth = true
  if (needs.includes("BEFORE_OPENING")) f.confirmBeforeOpening = true
  return f
}

function wordsFor(need: PostingNeed, openingDate?: string): string {
  if (need === "BACKDATED_MONTH") return "This is dated in an earlier month than today."
  return openingDate
    ? `This is dated on or before your opening date (${formatDateShort(openingDate)}).`
    : "This is dated on or before your opening date."
}

/**
 * Wrap any posting call: `run(flags => api(..., flags))`. It is sent once with no flags. If the server
 * answers CONFIRMATION_REQUIRED, ONE dialog lists a tick box per thing it named; "Post anyway" stays off
 * until all are ticked, then the same call is sent once more with the matching flags. "Go back" (or Esc)
 * posts nothing and resolves undefined. Any other error is thrown to the caller. Render `dialog` once.
 */
export function usePostingConfirm(): {
  run: <T>(send: (flags: PostingFlags) => Promise<T>) => Promise<T | undefined>
  dialog: ReactElement
} {
  const [ask, setAsk] = useState<Ask | null>(null)
  const [ticked, setTicked] = useState<Set<PostingNeed>>(new Set())
  const resolver = useRef<((flags: PostingFlags | null) => void) | null>(null)

  const settle = useCallback((flags: PostingFlags | null) => {
    const r = resolver.current
    resolver.current = null // set at once so a fast double click settles only once
    setAsk(null)
    r?.(flags)
  }, [])

  const run = useCallback(
    async <T,>(send: (flags: PostingFlags) => Promise<T>): Promise<T | undefined> => {
      try {
        return await send({})
      } catch (e) {
        const n = confirmNeedsOf(e)
        if (!n) throw e
        resolver.current?.(null)
        const flags = await new Promise<PostingFlags | null>((resolve) => {
          resolver.current = resolve
          setTicked(new Set())
          setAsk(n)
        })
        if (!flags) return undefined
        return await send(flags)
      }
    },
    []
  )

  const allTicked = ask !== null && ask.needs.every((n) => ticked.has(n))

  const dialog = (
    <Dialog open={ask !== null} onOpenChange={(o) => { if (!o) settle(null) }}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Post with this date?</DialogTitle>
          <DialogDescription>Tick each line to confirm you meant it. Nothing is posted until you do.</DialogDescription>
        </DialogHeader>
        <div className="grid gap-ds-2">
          {ask?.needs.map((n) => {
            const id = `posting-confirm-${n}`
            return (
              <label key={n} htmlFor={id} className="flex min-h-6 cursor-pointer items-start gap-ds-2 text-body">
                <Checkbox
                  id={id}
                  className="mt-0.5"
                  checked={ticked.has(n)}
                  onCheckedChange={(c) =>
                    setTicked((prev) => {
                      const next = new Set(prev)
                      if (c === true) next.add(n)
                      else next.delete(n)
                      return next
                    })
                  }
                />
                <span>{wordsFor(n, ask.openingDate)}</span>
              </label>
            )
          })}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => settle(null)}>Go back</Button>
          <Button disabled={!allTicked} onClick={() => ask && settle(flagsFor(ask.needs))}>Post anyway</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )

  return { run, dialog }
}
