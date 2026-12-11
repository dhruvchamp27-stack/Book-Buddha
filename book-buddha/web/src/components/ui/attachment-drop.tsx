import { useMutation, useQueryClient } from "@tanstack/react-query"
import { useId, useRef, useState, type DragEvent, type ReactElement } from "react"
import { ApiError, apiPost } from "../../lib/api.js"
import { Button } from "./button.js"

/** What a file can be attached to. Matches the server's list (src/attachments/attachments.ts). */
export type AttachmentEntityType = "INVOICE" | "CREDIT_NOTE" | "PURCHASE_BILL" | "EXPENSE" | "CUSTOMER" | "SUPPLIER" | "PROJECT" | "VOUCHER" | "INTERNAL_TRANSFER"

/** One row of GET /attachments. */
export interface AttachmentRow {
  id: string
  entityType: AttachmentEntityType
  entityId: string
  originalFilename: string
  mimeType: string
  sizeBytes: number
  createdAt: string
}

/** The server's cap: 10 MiB (DEFAULT_MAX_ATTACHMENT_BYTES). */
export const MAX_ATTACHMENT_BYTES = 10 * 1024 * 1024

/** The types the server accepts: extension -> MIME type (ALLOWED_TYPES in src/attachments/attachments.ts). */
const MIME_BY_EXTENSION: Readonly<Record<string, string>> = {
  pdf: "application/pdf",
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  webp: "image/webp",
  csv: "text/csv",
  txt: "text/plain",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
}
const ALLOWED_MIMES = new Set(Object.values(MIME_BY_EXTENSION))

/** The words shown under the drop zone. */
export const ALLOWED_TYPES_TEXT = "PDF, JPG, PNG, WebP, CSV, TXT, XLSX, DOCX"
export const TOO_BIG_TEXT = "File is bigger than 10 MB"
export const WRONG_TYPE_TEXT = `This file type can't be attached. Use ${ALLOWED_TYPES_TEXT.replace(/, ([^,]*)$/, " or $1")}.`
const ACCEPT = [...Object.keys(MIME_BY_EXTENSION).map((e) => `.${e}`), ...ALLOWED_MIMES].join(",")

export const attachmentsKey = (entityType: string, entityId: string) => ["attachments", entityType, entityId] as const

/** The MIME type to send, or null when the file is not an allowed kind. A blank or odd browser type falls back to the extension. */
export function mimeFor(file: { name: string; type: string }): string | null {
  const type = file.type.split(";")[0]?.trim().toLowerCase() ?? ""
  if (ALLOWED_MIMES.has(type)) return type
  const ext = /\.([A-Za-z0-9]+)$/.exec(file.name)?.[1]?.toLowerCase()
  return ext !== undefined ? (MIME_BY_EXTENSION[ext] ?? null) : null
}

/** A plain refusal, decided in the browser before anything is sent; null when the file is fine. */
export function checkFile(file: { name: string; type: string; size: number }): string | null {
  if (file.size > MAX_ATTACHMENT_BYTES) return TOO_BIG_TEXT
  if (mimeFor(file) === null) return WRONG_TYPE_TEXT
  return null
}

function readBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onerror = () => reject(new Error("This file could not be read."))
    reader.onload = () => {
      const text = typeof reader.result === "string" ? reader.result : ""
      resolve(text.slice(text.indexOf(",") + 1))
    }
    reader.readAsDataURL(file)
  })
}

/**
 * "Choose file" and a drop zone for one document. Wrong type or too big is refused here, before upload, in plain words;
 * anything the server refuses is shown as the server wrote it. Files go up one at a time.
 */
export function AttachmentDrop({
  entityType,
  entityId,
  disabled = false,
}: {
  entityType: AttachmentEntityType
  entityId: string
  disabled?: boolean
}): ReactElement {
  const client = useQueryClient()
  const input = useRef<HTMLInputElement>(null)
  const hintId = useId()
  const [over, setOver] = useState(false)
  const [errors, setErrors] = useState<string[]>([])
  const upload = useMutation({
    mutationFn: async (file: File) => {
      const mimeType = mimeFor(file) ?? file.type
      const contentBase64 = await readBase64(file)
      return apiPost("/attachments", { entityType, entityId, fileName: file.name, mimeType, contentBase64 })
    },
  })
  const busy = upload.isPending

  async function take(files: FileList | File[]): Promise<void> {
    const list = Array.from(files)
    if (list.length === 0 || busy || disabled) return
    const problems: string[] = []
    for (const file of list) {
      const refusal = checkFile(file)
      if (refusal !== null) {
        problems.push(list.length > 1 ? `${file.name}: ${refusal}` : refusal)
        continue
      }
      try {
        await upload.mutateAsync(file)
      } catch (error) {
        const text = error instanceof ApiError && error.status < 500 ? error.message : "Something went wrong. Try again."
        problems.push(list.length > 1 ? `${file.name}: ${text}` : text)
      }
    }
    setErrors(problems)
    await client.invalidateQueries({ queryKey: attachmentsKey(entityType, entityId) })
    if (input.current) input.current.value = ""
  }

  const onDrop = (e: DragEvent<HTMLDivElement>): void => {
    e.preventDefault()
    setOver(false)
    void take(e.dataTransfer.files)
  }

  return (
    <div
      data-slot="attachment-drop"
      onDragOver={(e) => {
        e.preventDefault()
        if (!disabled) setOver(true)
      }}
      onDragLeave={() => setOver(false)}
      onDrop={onDrop}
      className={`flex flex-col gap-ds-2 rounded-md border border-dashed p-ds-4 ${over ? "border-primary bg-primary-tint" : "border-border-strong bg-surface-sunken"}`}
    >
      <div className="flex flex-wrap items-center gap-ds-3">
        <Button type="button" variant="outline" size="sm" disabled={busy || disabled} onClick={() => input.current?.click()}>
          {busy ? "Uploading…" : "Choose file"}
        </Button>
        <span className="text-small text-text-muted">or drop a file here</span>
        <input
          ref={input}
          type="file"
          multiple
          accept={ACCEPT}
          aria-label="Choose a file to attach"
          aria-describedby={hintId}
          className="sr-only"
          tabIndex={-1}
          disabled={busy || disabled}
          onChange={(e) => {
            if (e.target.files) void take(e.target.files)
          }}
        />
      </div>
      <p id={hintId} className="m-0 text-small text-text-muted">
        Allowed: {ALLOWED_TYPES_TEXT} · up to 10 MB
      </p>
      {busy && (
        <p role="status" className="m-0 text-small text-text-muted">
          Uploading…
        </p>
      )}
      {errors.length > 0 && (
        <ul role="alert" className="m-0 flex list-none flex-col gap-1 p-0 text-small text-danger">
          {errors.map((message) => (
            <li key={message}>{message}</li>
          ))}
        </ul>
      )}
    </div>
  )
}
