import type { ReactElement, ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { MoneyText } from "@/components/ui/money-text";
import { Select } from "@/components/ui/select";
import { ApiError } from "../../../lib/api.js";
import type { MoneyAccount, MovementStatus } from "./api.js";

export const TH = "h-9 border-b border-border bg-surface-sunken px-ds-2 text-left text-caption font-semibold text-text-muted";
export const TD = "h-9 border-b border-border px-ds-2 text-body";
export const BAR = "rounded-sm bg-surface-sunken motion-safe:animate-pulse";

/** The server's own words for a refusal; one plain sentence for anything else. */
export function messageFor(e: unknown): string {
  if (e instanceof ApiError) return e.status >= 500 || e.status === 0 ? "Something went wrong. Your typing is kept. Try again." : e.message;
  return "Something went wrong. Your typing is kept. Try again.";
}

export function Field(props: { id: string; label: string; error?: string | undefined; hint?: string | undefined; width?: string; children: ReactElement }): ReactElement {
  return (
    <div className={`flex min-w-0 flex-col gap-1 ${props.width ?? "w-[200px]"}`}>
      <label htmlFor={props.id} className="text-small text-text-muted">{props.label}</label>
      {props.children}
      {props.hint !== undefined && props.error === undefined && <p id={`${props.id}-hint`} className="text-small text-text-muted">{props.hint}</p>}
      {props.error !== undefined && <p id={`${props.id}-error`} className="text-small text-danger">{props.error}</p>}
    </div>
  );
}

/** Posted or Cancelled, in words (never colour alone). */
export function StatusChip({ status }: { status: MovementStatus }): ReactElement {
  const cancelled = status === "CANCELLED";
  return (
    <span className={`inline-flex h-6 items-center rounded-pill px-2 text-caption ${cancelled ? "bg-surface-sunken text-text-muted" : "bg-primary-tint text-primary"}`}>
      {cancelled ? "Cancelled" : "Posted"}
    </span>
  );
}

/** An account picker with the account's book balance (the server's figure) beside it once one is chosen. */
export function MoneyAccountPicker(props: {
  id: string;
  label: string;
  value: string;
  onChange: (code: string) => void;
  accounts: MoneyAccount[];
  error?: string | undefined;
  /** Shown as the first, empty option. */
  placeholder?: string;
}): ReactElement {
  const picked = props.accounts.find((a) => a.code === props.value);
  const options = props.accounts.filter((a) => a.active || a.code === props.value);
  return (
    <div className="flex min-w-0 flex-wrap items-end gap-x-ds-3 gap-y-1">
      <Field id={props.id} label={props.label} error={props.error} width="w-[240px]">
        <Select
          id={props.id} value={props.value} aria-invalid={props.error !== undefined}
          aria-describedby={props.error !== undefined ? `${props.id}-error` : undefined}
          onChange={(e) => props.onChange(e.target.value)}
        >
          <option value="">{props.placeholder ?? "Choose an account"}</option>
          {options.map((a) => <option key={a.code} value={a.code}>{a.name}</option>)}
        </Select>
      </Field>
      <p role="status" aria-live="polite" className="m-0 flex h-9 items-center text-small text-text-muted">
        {picked !== undefined && picked.balancePaise !== undefined && (
          <span>Balance in your books: <MoneyText paise={picked.balancePaise} className="text-body-medium text-text" /></span>
        )}
      </p>
    </div>
  );
}

/** The last look before something that goes into the books at once. */
export function ConfirmPostDialog(props: {
  open: boolean;
  title: string;
  busy: boolean;
  onGoBack: () => void;
  onPost: () => void;
  children: ReactNode;
}): ReactElement {
  return (
    <Dialog open={props.open} onOpenChange={(o) => { if (!o && !props.busy) props.onGoBack(); }}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{props.title}</DialogTitle>
          <DialogDescription>It goes into your books at once. You cannot edit it afterwards; you can cancel it, which posts a reversal.</DialogDescription>
        </DialogHeader>
        <div className="flex flex-col gap-1 text-body">{props.children}</div>
        <DialogFooter>
          <Button type="button" variant="outline" disabled={props.busy} onClick={props.onGoBack}>Go back</Button>
          <Button type="button" disabled={props.busy} onClick={props.onPost}>{props.busy ? "Posting…" : "Post now"}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function Fact({ label, children }: { label: string; children: ReactNode }): ReactElement {
  return (
    <div className="flex flex-col">
      <dt className="text-caption text-text-muted">{label}</dt>
      <dd className="m-0 text-body">{children}</dd>
    </div>
  );
}
