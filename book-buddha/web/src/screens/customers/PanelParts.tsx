import { useState, type FormEvent, type ReactElement, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Sheet, SheetBody, SheetContent, SheetFooter, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Textarea } from "@/components/ui/textarea";
import { FOCUS_RING } from "../../app/BusinessSwitcher.js";
import { gstStateName } from "../../lib/gstin.js";
import { CloseIcon } from "../../ui/icons.js";

/** Shared by the customer and supplier side panels. */

export function TextField(props: {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  error?: string | undefined;
  required?: boolean;
  type?: string;
  readOnly?: boolean;
  hint?: string;
}): ReactElement {
  const errorId = `${props.id}-error`;
  return (
    <Field data-invalid={props.error !== undefined}>
      <FieldLabel htmlFor={props.id}>
        {props.label}
        {props.required === true && <span aria-hidden="true">*</span>}
      </FieldLabel>
      <Input
        id={props.id}
        type={props.type ?? "text"}
        value={props.value}
        readOnly={props.readOnly}
        onChange={(e) => props.onChange(e.target.value)}
        aria-invalid={props.error !== undefined}
        aria-describedby={props.error !== undefined ? errorId : undefined}
      />
      {props.hint !== undefined && <FieldDescription>{props.hint}</FieldDescription>}
      {props.error !== undefined && <FieldError id={errorId}>{props.error}</FieldError>}
    </Field>
  );
}

/** A small text-link button that reveals an optional field. */
function RevealLink({ onClick, children }: { onClick: () => void; children: ReactNode }): ReactElement {
  return (
    <button type="button" onClick={onClick} className={`rounded-sm text-small text-primary hover:underline ${FOCUS_RING}`}>
      {children}
    </button>
  );
}

/** A box that can be put on its own row of the panel. */
export function Row({ children }: { children: ReactNode }): ReactElement {
  return <div className="grid gap-ds-4 sm:grid-cols-2">{children}</div>;
}

/** The panel: header (title and ×), scrolling body, fixed footer. Asks before throwing away typing. */
export function PartyPanel(props: {
  title: string;
  dirty: boolean;
  saving: boolean;
  onClose: () => void;
  onSubmit: (event: FormEvent) => void;
  /** Sits at the top of the body (for example the inactive banner). */
  banner?: ReactNode;
  /** Sits in the footer, above Save and Cancel (duplicate warning, server error). */
  notices?: ReactNode;
  children: ReactNode;
}): ReactElement {
  const [asking, setAsking] = useState(false);
  const requestClose = (): void => {
    if (props.saving) return;
    if (props.dirty) setAsking(true);
    else props.onClose();
  };
  return (
    <>
      <Sheet open onOpenChange={(open) => !open && requestClose()}>
        <SheetContent
          aria-describedby={undefined}
          // A stray click on the dimmed list must not lose what was typed.
          onInteractOutside={(e) => e.preventDefault()}
        >
          <SheetHeader>
            <SheetTitle>{props.title}</SheetTitle>
            <button
              type="button"
              aria-label="Close"
              onClick={requestClose}
              className={`inline-flex size-8 items-center justify-center rounded-sm text-text-muted hover:bg-surface-sunken hover:text-text ${FOCUS_RING}`}
            >
              <CloseIcon size={16} />
            </button>
          </SheetHeader>
          <form onSubmit={props.onSubmit} noValidate className="flex min-h-0 flex-1 flex-col">
            <SheetBody className="flex flex-col gap-ds-6">
              {props.banner}
              {props.children}
            </SheetBody>
            <SheetFooter>
              {props.notices}
              <div className="flex items-center gap-ds-3">
                <Button type="submit" disabled={props.saving}>
                  {props.saving ? "Saving…" : "Save"}
                </Button>
                <Button type="button" variant="outline" onClick={requestClose} disabled={props.saving}>
                  Cancel
                </Button>
              </div>
            </SheetFooter>
          </form>
        </SheetContent>
      </Sheet>
      <Dialog open={asking} onOpenChange={setAsking}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Discard changes?</DialogTitle>
            <DialogDescription>What you typed has not been saved.</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setAsking(false)}>
              Keep editing
            </Button>
            <Button
              type="button"
              variant="destructive"
              onClick={() => {
                setAsking(false);
                props.onClose();
              }}
            >
              Discard
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

/** A panel with only a title and a message (loading, not found, load failed). */
export function PanelMessage(props: { title: string; onClose: () => void; children: ReactNode }): ReactElement {
  return (
    <Sheet open onOpenChange={(open) => !open && props.onClose()}>
      <SheetContent aria-describedby={undefined} onInteractOutside={(e) => e.preventDefault()}>
        <SheetHeader>
          <SheetTitle>{props.title}</SheetTitle>
          <button
            type="button"
            aria-label="Close"
            onClick={props.onClose}
            className={`inline-flex size-8 items-center justify-center rounded-sm text-text-muted hover:bg-surface-sunken hover:text-text ${FOCUS_RING}`}
          >
            <CloseIcon size={16} />
          </button>
        </SheetHeader>
        <SheetBody className="flex flex-col items-start gap-ds-3">{props.children}</SheetBody>
      </SheetContent>
    </Sheet>
  );
}

export function InactiveBanner(props: { what: string; busy: boolean; onMarkActive: () => void }): ReactElement {
  return (
    <div role="status" className="flex flex-wrap items-center gap-ds-3 rounded-md border border-border bg-surface-sunken px-ds-4 py-ds-3 text-body">
      <span>{`This ${props.what} is inactive.`}</span>
      <Button type="button" variant="outline" size="sm" onClick={props.onMarkActive} disabled={props.busy}>
        {props.busy ? "Working…" : "Mark active"}
      </Button>
    </div>
  );
}

/** Ship to starts "same as Bill to" on a new record, and on an old one whose Ship to is empty or the same. */
export function initialSameShip(existing: { billingAddress: string | null; shippingAddress: string | null } | undefined): boolean {
  if (existing === undefined) return true;
  const ship = (existing.shippingAddress ?? "").trim();
  return ship === "" || ship === (existing.billingAddress ?? "").trim();
}

/** The Ship to text to save. Ticked copies Bill to; an old record with no Ship to and an untouched Bill to stays as it was. */
export function shippingToSend(
  same: boolean,
  values: { billingAddress: string; shippingAddress: string },
  existing: { billingAddress: string | null; shippingAddress: string | null } | undefined,
): string {
  if (!same) return values.shippingAddress;
  if (
    existing !== undefined &&
    (existing.shippingAddress ?? "").trim() === "" &&
    values.billingAddress.trim() === (existing.billingAddress ?? "").trim()
  ) {
    return "";
  }
  return values.billingAddress;
}

export type PartyKey = "email" | "phone" | "phone2" | "website" | "gstin" | "billingAddress" | "shippingAddress" | "internalNotes";

/** Rows 3 to 8: email and phone, optional extras, GSTIN, addresses, internal note. */
export function PartyFields(props: {
  prefix: "customer" | "supplier";
  values: Record<PartyKey, string>;
  set: (key: PartyKey, value: string) => void;
  emailError: string | undefined;
  billingLabel: string;
  shippingLabel: string;
  sameShipLabel: string;
  sameShip: boolean;
  onSameShip: (same: boolean) => void;
}): ReactElement {
  const { prefix, values, set } = props;
  const [showPhone2, setShowPhone2] = useState(values.phone2 !== "");
  const [showWebsite, setShowWebsite] = useState(values.website !== "");
  const [showNotes, setShowNotes] = useState(values.internalNotes !== "");
  const state = gstStateName(values.gstin);

  const toggleSame = (same: boolean): void => {
    // Unticking with an empty Ship to starts it from the Bill to text, ready to adjust.
    if (!same && values.shippingAddress.trim() === "") set("shippingAddress", values.billingAddress);
    props.onSameShip(same);
  };

  return (
    <FieldGroup className="gap-ds-6">
      <Row>
        <TextField id={`${prefix}-email`} label="Email" type="email" value={values.email} onChange={(v) => set("email", v)} error={props.emailError} />
        <TextField id={`${prefix}-phone`} label="Phone" value={values.phone} onChange={(v) => set("phone", v)} />
      </Row>

      {(showPhone2 || showWebsite) && (
        <Row>
          {showPhone2 && <TextField id={`${prefix}-phone2`} label="Second phone" value={values.phone2} onChange={(v) => set("phone2", v)} />}
          {showWebsite && <TextField id={`${prefix}-website`} label="Website" value={values.website} onChange={(v) => set("website", v)} />}
        </Row>
      )}
      {(!showPhone2 || !showWebsite) && (
        <div className="flex flex-wrap gap-ds-4">
          {!showPhone2 && <RevealLink onClick={() => setShowPhone2(true)}>+ Add second phone</RevealLink>}
          {!showWebsite && <RevealLink onClick={() => setShowWebsite(true)}>+ Add website</RevealLink>}
        </div>
      )}

      <Field>
        <FieldLabel htmlFor={`${prefix}-gstin`}>GSTIN</FieldLabel>
        <div className="flex flex-wrap items-center gap-x-ds-4 gap-y-ds-2">
          <Input
            id={`${prefix}-gstin`}
            value={values.gstin}
            maxLength={15}
            onChange={(e) => set("gstin", e.target.value.toUpperCase())}
            aria-describedby={state !== null ? `${prefix}-gstin-state` : undefined}
            className="w-[200px] font-mono tabular-nums"
          />
          {state !== null && (
            <span id={`${prefix}-gstin-state`} className="text-small text-text-muted">
              {`${values.gstin.trim().slice(0, 2)} · ${state}`}
            </span>
          )}
        </div>
      </Field>

      <Field>
        <FieldLabel htmlFor={`${prefix}-billing`}>{props.billingLabel}</FieldLabel>
        <Textarea id={`${prefix}-billing`} rows={3} value={values.billingAddress} onChange={(e) => set("billingAddress", e.target.value)} />
      </Field>

      <label className="flex items-center gap-ds-2 text-body">
        <input
          type="checkbox"
          checked={props.sameShip}
          onChange={(e) => toggleSame(e.target.checked)}
          className={`size-4 accent-primary ${FOCUS_RING}`}
        />
        {props.sameShipLabel}
      </label>
      {!props.sameShip && (
        <Field>
          <FieldLabel htmlFor={`${prefix}-shipping`}>{props.shippingLabel}</FieldLabel>
          <Textarea id={`${prefix}-shipping`} rows={3} value={values.shippingAddress} onChange={(e) => set("shippingAddress", e.target.value)} />
        </Field>
      )}

      {showNotes ? (
        <Field>
          <FieldLabel htmlFor={`${prefix}-notes`}>Internal note</FieldLabel>
          <Textarea id={`${prefix}-notes`} rows={3} value={values.internalNotes} onChange={(e) => set("internalNotes", e.target.value)} />
          <FieldDescription>For your own use. These are never printed.</FieldDescription>
        </Field>
      ) : (
        <div>
          <RevealLink onClick={() => setShowNotes(true)}>+ Add internal note</RevealLink>
        </div>
      )}
    </FieldGroup>
  );
}
