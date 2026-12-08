import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { useState, type ReactElement } from "react"
import { ApiError, apiDelete, apiGet } from "../../lib/api.js"
import { formatDateShort } from "../../lib/date-entry.js"
import { authHeaders } from "../../session.js"
import { attachmentsKey, type AttachmentEntityType, type AttachmentRow } from "./attachment-drop.js"
import { Button } from "./button.js"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "./dialog.js"

/** The attachments of one document. Shared by the list and by any tab that wants the count. */
export function useAttachments(entityType: AttachmentEntityType, entityId: string) {
  return useQuery({
    queryKey: attachmentsKey(entityType, entityId),
    queryFn: () => apiGet<AttachmentRow[]>("/attachments", { entityType, entityId }),
  })
}

/** "120 KB" under a megabyte, "1.4 MB" above. Display only. */
export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return "—"
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

/** Fetch the file with the session's sign-in and hand it to the browser as a download. */
async function download(row: AttachmentRow): Promise<void> {
  let response: Response
  try {
    response = await fetch(`/api/attachments/${encodeURIComponent(row.id)}/content`, { headers: authHeaders() })
  } catch {
    throw new Error("Can't reach Book Buddha. Is it running?")
  }
  if (!response.ok) throw new Error("This file could not be downloaded. Try again.")
  const url = URL.createObjectURL(await response.blob())
  const link = document.createElement("a")
  link.href = url
  link.download = row.originalFilename
  document.body.appendChild(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}

/** Files attached to one document: name, size, date, Download and Remove (Remove asks first; allowed on any status). */
export function AttachmentList({ entityType, entityId }: { entityType: AttachmentEntityType; entityId: string }): ReactElement {
  const client = useQueryClient()
  const list = useAttachments(entityType, entityId)
  const [asking, setAsking] = useState<AttachmentRow | null>(null)
  const [problem, setProblem] = useState<string | null>(null)
  const [removeError, setRemoveError] = useState<string | null>(null)

  const remove = useMutation({
    mutationFn: (row: AttachmentRow) => apiDelete(`/attachments/${encodeURIComponent(row.id)}`),
    onSuccess: async () => {
      setAsking(null)
      setRemoveError(null)
      await client.invalidateQueries({ queryKey: attachmentsKey(entityType, entityId) })
    },
    onError: (error) => setRemoveError(error instanceof ApiError && error.status < 500 ? error.message : "Something went wrong. Try again."),
  })

  if (list.isPending) {
    return (
      <p role="status" className="text-small text-text-muted">
        Loading attachments…
      </p>
    )
  }
  if (list.isError) {
    return (
      <p role="alert" className="text-small text-danger">
        Could not load the attachments. Try again.
      </p>
    )
  }
  const rows = list.data
  return (
    <div data-slot="attachment-list" className="flex flex-col gap-ds-2">
      {problem !== null && (
        <p role="alert" className="m-0 text-small text-danger">
          {problem}
        </p>
      )}
      {rows.length === 0 ? (
        <p className="m-0 text-small text-text-muted">Nothing attached yet.</p>
      ) : (
        <ul className="m-0 flex list-none flex-col p-0">
          {rows.map((row) => (
            <li key={row.id} className="flex h-9 items-center gap-ds-4 border-b border-border text-body">
              <span className="min-w-0 flex-1 truncate" title={row.originalFilename}>
                {row.originalFilename}
              </span>
              <span className="w-[72px] text-right text-small text-text-muted tabular-nums">{formatFileSize(row.sizeBytes)}</span>
              <span className="w-[72px] text-small text-text-muted tabular-nums">{formatDateShort(row.createdAt)}</span>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                aria-label={`Download ${row.originalFilename}`}
                onClick={() => {
                  setProblem(null)
                  download(row).catch((e: unknown) => setProblem(e instanceof Error ? e.message : "This file could not be downloaded."))
                }}
              >
                Download
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                aria-label={`Remove ${row.originalFilename}`}
                onClick={() => {
                  setRemoveError(null)
                  setAsking(row)
                }}
              >
                Remove
              </Button>
            </li>
          ))}
        </ul>
      )}
      <Dialog open={asking !== null} onOpenChange={(open) => !open && !remove.isPending && setAsking(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Remove {asking?.originalFilename}?</DialogTitle>
            <DialogDescription>This deletes the file.</DialogDescription>
          </DialogHeader>
          {removeError !== null && (
            <p role="alert" className="m-0 text-small text-danger">
              {removeError}
            </p>
          )}
          <DialogFooter>
            <Button type="button" variant="outline" disabled={remove.isPending} onClick={() => setAsking(null)}>
              Keep file
            </Button>
            <Button type="button" variant="destructive" disabled={remove.isPending} onClick={() => asking !== null && remove.mutate(asking)}>
              {remove.isPending ? "Removing…" : "Remove file"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
