import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useRef, useState, type ReactElement } from "react";
import { Link, Navigate, useNavigate, useSearchParams } from "react-router";
import { Button } from "@/components/ui/button";
import { DateInput } from "@/components/ui/date-input";
import { DocumentStatusChip } from "@/components/ui/status-chip";
import { Textarea } from "@/components/ui/textarea";
import { useLeaveGuard } from "@/components/ui/leave-guard";
import { usePostingConfirm } from "@/components/ui/posting-confirm";
import { StickyActionBar } from "@/components/ui/sticky-action-bar";
import { useCurrentBusiness } from "../../app/BusinessSwitcher.js";
import { ApiError } from "../../lib/api.js";
import { useAppToday, useCustomerNames } from "../invoices/api.js";
import { useDebounced } from "../invoices/editor/editor-api.js";
import { useInvoiceDetail, type InvoiceDetail } from "../invoices/view/api.js";
import { createNote, finalizeNote, refreshAfterPosting, useNotePreview, useReturnable, type ReturnableLine } from "./api.js";
import { anyQtyProblem, chosenLines, noteBody } from "./form.js";
import { SettlementSection } from "../invoices/editor/SettlementSection.js";
import { newSettlementRow, settlementErrors, useSubscriptionLines, usableSettlements, type SettlementRow } from "../invoices/editor/settlements.js";
import { NoteTotalsPanel } from "./NoteTotalsPanel.js";
import { ReturnLinesTable } from "./ReturnLinesTable.js";

export const plainError = (e: unknown): string =>
  e instanceof ApiError && e.status < 500 ? e.message : "Something went wrong. Your typing is kept. Try again.";

function Message(props: { children: string; to: string; link: string }): ReactElement {
  return (
    <div className="flex flex-col items-start gap-ds-3">
      <p role="status" className="m-0 rounded-md border border-border bg-surface-sunken px-ds-4 py-ds-3 text-body">
        {props.children}
      </p>
      <Link to={props.to} className="text-primary underline">
        {props.link}
      </Link>
    </div>
  );
}

/** The lotus band that marks a credit note (lotus is the credit-note colour and nothing else). */
export function CreditNoteBand(props: { title?: string; number?: string | undefined; chip?: ReactElement; note?: string }): ReactElement {
  return (
    <header
      data-slot="document-band"
      className="flex flex-wrap items-center justify-between gap-ds-3 rounded-md border-l-4 border-lotus bg-lotus-tint px-ds-4 py-ds-3"
    >
      <div className="flex flex-col gap-0.5">
        <h1 className="text-h1 text-lotus-strong">{props.title ?? "CREDIT NOTE"}</h1>
        <p className="m-0 text-small text-text-muted">{props.number ? `Number: ${props.number}` : "Number: given when you first save"}</p>
      </div>
      <div className="flex items-center gap-ds-2">
        {props.chip}
        {props.note !== undefined && <span className="text-small text-text-muted">{props.note}</span>}
      </div>
    </header>
  );
}

/** /credit-notes/new?invoiceId= . */
export function CreditNoteEditorPage(): ReactElement {
  const [params] = useSearchParams();
  const invoiceId = params.get("invoiceId");
  const invoice = useInvoiceDetail(invoiceId ?? undefined);
  const returnable = useReturnable(invoiceId ?? undefined);
  const today = useAppToday();
  if (invoiceId === null || invoiceId === "") return <Navigate to="/credit-notes" replace />;
  if (invoice.isError) {
    const gone = invoice.error instanceof ApiError && (invoice.error.status === 404 || invoice.error.status === 400);
    return <Message to="/credit-notes" link="Back to Credit notes">{gone ? "This invoice was not found." : "Could not open this invoice. Try again."}</Message>;
  }
  if (returnable.isError) return <Message to="/credit-notes" link="Back to Credit notes">Could not load what can be returned. Try again.</Message>;
  if (invoice.data === undefined || returnable.data === undefined || today === undefined) {
    return <p role="status" className="text-body text-text-muted">Loading…</p>;
  }
  if (invoice.data.status !== "FINALIZED") {
    return <Message to={`/invoices/${invoice.data.id}`} link="Open this invoice">Only an issued invoice can have a credit note.</Message>;
  }
  return <Editor invoice={invoice.data} returnable={returnable.data} today={today} />;
}

function Editor(props: { invoice: InvoiceDetail; returnable: ReturnableLine[]; today: string }): ReactElement {
  const { invoice, returnable, today } = props;
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { companyId } = useCurrentBusiness();
  const customers = useCustomerNames(companyId);
  // A credit note settles lines of the invoice it is raised against, and no other.
  const subLines = useSubscriptionLines(invoice.customerId, invoice.businessId ?? "");
  const settleOptions = (subLines.data ?? []).filter((o) => o.invoiceId === invoice.id);
  const confirm = usePostingConfirm();
  const [reason, setReason] = useState("");
  const [noteDate, setNoteDate] = useState(today);
  const [qty, setQty] = useState<Record<string, string>>({});
  const [settlements, setSettlements] = useState<SettlementRow[]>([]);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [top, setTop] = useState<string | undefined>(undefined);
  const [busy, setBusy] = useState<"draft" | "issue" | null>(null);
  const [goTo, setGoTo] = useState<{ to: string; state?: Record<string, string> } | null>(null);
  const busyRef = useRef(false);
  const baseline = useRef(JSON.stringify({ reason: "", noteDate: today, qty: {}, settlements: [] }));
  const dirty = goTo === null && JSON.stringify({ reason, noteDate, qty, settlements }) !== baseline.current;
  const guard = useLeaveGuard(dirty);

  useEffect(() => {
    if (goTo !== null) void navigate(goTo.to, { replace: true, ...(goTo.state ? { state: goTo.state } : {}) });
  }, [goTo, navigate]);

  // Totals: asked from the server, never worked out here. Nothing is asked while a quantity is too high or nothing is chosen.
  const ready = useMemo(() => usableSettlements(settlements, "credit-note"), [settlements]);
  const wanted = useMemo(() => {
    if (anyQtyProblem(returnable, qty)) return null;
    const { body, keys } = noteBody({ invoiceId: invoice.id, reason: "", noteDate: "", returnable, qty, forPreview: true, settlements: ready });
    return body.lines.length === 0 && ready.length === 0 ? null : { body, keys };
  }, [returnable, qty, invoice.id, ready]);
  const settled = useDebounced(wanted, 400);
  const preview = useNotePreview(settled?.body ?? null);
  const lastGood = useRef<{ keys: string[]; amounts: number[] } | null>(null);
  if (preview.data?.lines !== undefined && !preview.isPlaceholderData && settled !== null) {
    lastGood.current = { keys: settled.keys, amounts: preview.data.lines.map((l) => l.amountPaise) };
  }
  const amounts = new Map<string, number>();
  if (wanted !== null) {
    lastGood.current?.keys.forEach((k, i) => {
      const a = lastGood.current?.amounts[i];
      if (a !== undefined) amounts.set(k, a);
    });
  }
  const previewError = preview.error instanceof ApiError ? preview.error.message : undefined;
  const loading = preview.isFetching || settled !== wanted;

  function check(): Record<string, string> {
    const e: Record<string, string> = {};
    if (reason.trim() === "") e["cn-reason"] = "Say why the goods came back.";
    if (noteDate === "") e["cn-date"] = "Enter the note date.";
    if (anyQtyProblem(returnable, qty)) e["cn-lines"] = "Fix the quantities marked above.";
    else if (chosenLines(returnable, qty).length === 0 && settlements.length === 0) e["cn-lines"] = "Enter a return quantity for at least one line.";
    return { ...e, ...settlementErrors(settlements, "credit-note") };
  }

  async function submit(kind: "draft" | "issue"): Promise<void> {
    if (busyRef.current) return;
    const e = check();
    setErrors(e);
    const first = Object.keys(e)[0];
    if (first !== undefined) {
      setTop(`${Object.keys(e).length === 1 ? "One thing needs" : `${Object.keys(e).length} things need`} fixing before this can be saved.`);
      document.getElementById(first === "cn-lines" ? "cn-lines-error" : first)?.focus();
      return;
    }
    busyRef.current = true;
    setBusy(kind);
    setTop(undefined);
    try {
      const { body } = noteBody({ invoiceId: invoice.id, reason, noteDate, returnable, qty, settlements: ready });
      let created: { id: string; number: string };
      try {
        created = await createNote(body);
      } catch (error) {
        setTop(plainError(error));
        return;
      }
      void refreshAfterPosting(queryClient, invoice.id, created.id);
      const to = `/credit-notes/${created.id}`;
      if (kind === "draft") return setGoTo({ to, state: { saved: created.number } });
      try {
        const done = await confirm.run((flags) => finalizeNote(created.id, flags));
        void refreshAfterPosting(queryClient, invoice.id, created.id);
        if (done === undefined) return setGoTo({ to, state: { error: `Saved as ${created.number}. It has not been issued.` } });
        return setGoTo({ to, state: { issued: created.number } });
      } catch (error) {
        return setGoTo({ to, state: { error: `Saved as ${created.number}, but it was not issued. ${plainError(error)}` } });
      }
    } finally {
      busyRef.current = false;
      setBusy(null);
    }
  }

  return (
    <div className="flex min-w-0 flex-col gap-ds-6" onSubmit={(e) => e.preventDefault()}>
      <CreditNoteBand chip={<DocumentStatusChip status="DRAFT" />} note="Not posted yet" />
      <p className="m-0 text-body">
        Against{" "}
        <Link to={`/invoices/${invoice.id}`} className="text-primary underline">
          {invoice.number}
        </Link>{" "}
        · {customers.get(invoice.customerId) ?? "—"}
      </p>
      {top !== undefined && (
        <p role="alert" className="m-0 rounded-md border border-danger bg-danger-tint px-ds-4 py-ds-2 text-body text-danger">
          {top}
        </p>
      )}

      <div className="flex flex-wrap items-start gap-ds-4">
        <DateInput id="cn-date" label="Note date" value={noteDate} today={today} required error={errors["cn-date"]} onChange={setNoteDate} />
        <div className="flex min-w-[320px] flex-1 flex-col gap-1">
          <label htmlFor="cn-reason" className="text-small text-text-muted">
            Reason <span aria-hidden="true" className="text-danger">*</span>
          </label>
          <Textarea
            id="cn-reason"
            rows={2}
            required
            aria-required="true"
            aria-invalid={errors["cn-reason"] !== undefined}
            aria-describedby={errors["cn-reason"] !== undefined ? "cn-reason-error" : undefined}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
          />
          {errors["cn-reason"] !== undefined && (
            <p id="cn-reason-error" className="text-small text-danger">
              {errors["cn-reason"]}
            </p>
          )}
        </div>
      </div>

      {returnable.length === 0 || returnable.every((r) => r.returnableQuantity === 0) ? (
        <p role="status" className="m-0 rounded-md border border-border bg-surface-sunken px-ds-4 py-ds-3 text-body">
          Everything on this invoice has already been returned.
        </p>
      ) : (
        <ReturnLinesTable
          idPrefix="cn"
          returnable={returnable}
          qty={qty}
          amounts={amounts}
          dimmed={loading}
          onQty={(key, text) => setQty((q) => ({ ...q, [key]: text }))}
        />
      )}
      {errors["cn-lines"] !== undefined && (
        <p id="cn-lines-error" tabIndex={-1} role="alert" className="m-0 text-small text-danger">
          {errors["cn-lines"]}
        </p>
      )}

      <SettlementSection
        mode="credit-note" rows={settlements} options={settleOptions} loaded={subLines.isSuccess} customerName={customers.get(invoice.customerId) ?? "—"} errors={errors}
        onAdd={() => setSettlements((r) => [...r, newSettlementRow()])}
        onChange={(key, p) => setSettlements((r) => r.map((x) => (x.key === key ? { ...x, ...p } : x)))}
        onRemove={(key) => setSettlements((r) => r.filter((x) => x.key !== key))}
      />

      <div className="flex justify-end">
        <NoteTotalsPanel totals={preview.data} loading={loading} message={previewError} />
      </div>

      <StickyActionBar start={<Button type="button" variant="ghost" onClick={() => void navigate("/credit-notes")}>Cancel</Button>}>
        <Button type="button" variant="secondary" disabled={busy !== null} className="min-w-[120px]" onClick={() => void submit("draft")}>
          {busy === "draft" ? "Saving…" : "Save draft"}
        </Button>
        <Button type="button" disabled={busy !== null} className="min-w-[170px]" onClick={() => void submit("issue")}>
          {busy === "issue" ? "Issuing…" : "Issue credit note"}
        </Button>
      </StickyActionBar>
      {guard}
      {confirm.dialog}
    </div>
  );
}
