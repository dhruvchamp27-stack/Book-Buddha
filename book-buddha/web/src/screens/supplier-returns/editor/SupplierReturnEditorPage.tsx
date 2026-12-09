import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useRef, useState, type ReactElement } from "react";
import { Link, Navigate, useNavigate, useParams } from "react-router";
import { Button } from "@/components/ui/button";
import { DateInput } from "@/components/ui/date-input";
import { useLeaveGuard } from "@/components/ui/leave-guard";
import { usePostingConfirm } from "@/components/ui/posting-confirm";
import { DocumentStatusChip } from "@/components/ui/status-chip";
import { StickyActionBar } from "@/components/ui/sticky-action-bar";
import { Textarea } from "@/components/ui/textarea";
import { ApiError } from "../../../lib/api.js";
import { useAppToday } from "../../invoices/api.js";
import {
  createReturn,
  finalizeReturn,
  plainError,
  refreshAfterReturn,
  useBill,
  useBillReturns,
  useReturnPreview,
  type BillForReturn,
  type PurchaseReturn,
} from "../api.js";
import { useDebounced } from "../../invoices/editor/editor-api.js";
import { anyQtyProblem, chosenLines, effectWords, returnableRows } from "../form.js";
import { SupplierReturnBand, useSupplierNames } from "../SupplierReturnBand.js";
import { SupplierReturnLinesTable } from "../SupplierReturnLinesTable.js";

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

/** /bills/:id/return. */
export function SupplierReturnEditorPage(): ReactElement {
  const { id } = useParams();
  const bill = useBill(id);
  const returns = useBillReturns(id);
  const today = useAppToday();
  if (id === undefined || id === "") return <Navigate to="/bills" replace />;
  if (bill.isError) {
    const gone = bill.error instanceof ApiError && (bill.error.status === 404 || bill.error.status === 400);
    return <Message to="/bills" link="Back to Bills">{gone ? "This bill was not found." : "Could not open this bill. Try again."}</Message>;
  }
  if (returns.isError) return <Message to={`/bills/${id}`} link="Back to the bill">Could not load what has already been returned. Try again.</Message>;
  if (bill.data === undefined || returns.data === undefined || today === undefined) {
    return <p role="status" className="text-body text-text-muted">Loading…</p>;
  }
  if (bill.data.status !== "FINALIZED") {
    return <Message to={`/bills/${bill.data.id}`} link="Open this bill">Only a posted bill can have goods returned against it.</Message>;
  }
  return <Editor bill={bill.data} returns={returns.data} today={today} />;
}

function Editor(props: { bill: BillForReturn; returns: PurchaseReturn[]; today: string }): ReactElement {
  const { bill, returns, today } = props;
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const suppliers = useSupplierNames();
  const confirm = usePostingConfirm();
  const rows = useMemo(() => returnableRows(bill, returns), [bill, returns]);
  const supplier = suppliers.get(bill.supplierId);
  const [reason, setReason] = useState("");
  const [returnDate, setReturnDate] = useState(today);
  const [qty, setQty] = useState<Record<string, string>>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [top, setTop] = useState<string | undefined>(undefined);
  const [busy, setBusy] = useState(false);
  const [goTo, setGoTo] = useState<{ to: string; state?: Record<string, string> } | null>(null);
  const busyRef = useRef(false);
  const baseline = useRef(JSON.stringify({ reason: "", returnDate: today, qty: {} }));
  const dirty = goTo === null && JSON.stringify({ reason, returnDate, qty }) !== baseline.current;
  const guard = useLeaveGuard(dirty);

  useEffect(() => {
    if (goTo !== null) void navigate(goTo.to, { replace: true, ...(goTo.state ? { state: goTo.state } : {}) });
  }, [goTo, navigate]);

  // What this return does, as the server works it out: asked for once the typing settles, shown as it comes.
  const wanted = useMemo(() => {
    const lines = chosenLines(rows, qty);
    return returnDate === "" || lines.length === 0 || anyQtyProblem(rows, qty) ? null : { billId: bill.id, returnDate, lines };
  }, [rows, qty, returnDate, bill.id]);
  const settled = useDebounced(wanted, 400);
  const preview = useReturnPreview(settled);
  const previewRefusal = settled === wanted && preview.error instanceof ApiError && preview.error.status === 400 ? preview.error.message : undefined;

  function check(): Record<string, string> {
    const e: Record<string, string> = {};
    if (reason.trim() === "") e["sr-reason"] = "Say why the goods went back.";
    if (returnDate === "") e["sr-date"] = "Enter the return date.";
    if (anyQtyProblem(rows, qty)) e["sr-lines"] = "Fix the quantities marked above.";
    else if (chosenLines(rows, qty).length === 0) e["sr-lines"] = "Enter a return quantity for at least one line.";
    return e;
  }

  async function submit(): Promise<void> {
    if (busyRef.current) return;
    const e = check();
    setErrors(e);
    const first = Object.keys(e)[0];
    if (first !== undefined) {
      setTop(`${Object.keys(e).length === 1 ? "One thing needs" : `${Object.keys(e).length} things need`} fixing before this can be saved.`);
      document.getElementById(first === "sr-lines" ? "sr-lines-error" : first)?.focus();
      return;
    }
    busyRef.current = true;
    setBusy(true);
    setTop(undefined);
    try {
      let created: { id: string; number: string };
      try {
        created = await createReturn({ billId: bill.id, reason: reason.trim(), returnDate, lines: chosenLines(rows, qty) });
      } catch (error) {
        setTop(plainError(error)); // includes the server's over-return message, in its own words
        return;
      }
      void refreshAfterReturn(queryClient);
      const to = `/supplier-returns/${created.id}`;
      try {
        const done = await confirm.run((flags) => finalizeReturn(created.id, flags));
        void refreshAfterReturn(queryClient);
        if (done === undefined) return setGoTo({ to, state: { error: `Saved as ${created.number}. It has not been posted.` } });
        return setGoTo({ to, state: { posted: created.number } });
      } catch (error) {
        return setGoTo({ to, state: { error: `Saved as ${created.number}, but it was not posted. ${plainError(error)}` } });
      }
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }

  return (
    <div className="flex min-w-0 flex-col gap-ds-6" onSubmit={(e) => e.preventDefault()}>
      <SupplierReturnBand chip={<DocumentStatusChip status="DRAFT" />} note="Not posted yet" />
      <p className="m-0 text-body">
        Against{" "}
        <Link to={`/bills/${bill.id}`} className="text-primary underline">
          {bill.number}
        </Link>{" "}
        · {supplier ?? "—"}
      </p>
      {top !== undefined && (
        <p role="alert" className="m-0 rounded-md border border-danger bg-danger-tint px-ds-4 py-ds-2 text-body text-danger">
          {top}
        </p>
      )}

      <div className="flex flex-wrap items-start gap-ds-4">
        <DateInput id="sr-date" label="Return date" value={returnDate} today={today} required error={errors["sr-date"]} onChange={setReturnDate} />
        <div className="flex min-w-[320px] flex-1 flex-col gap-1">
          <label htmlFor="sr-reason" className="text-small text-text-muted">
            Reason <span aria-hidden="true" className="text-danger">*</span>
          </label>
          <Textarea
            id="sr-reason"
            rows={2}
            required
            aria-required="true"
            aria-invalid={errors["sr-reason"] !== undefined}
            aria-describedby={errors["sr-reason"] !== undefined ? "sr-reason-error" : undefined}
            value={reason}
            onChange={(ev) => setReason(ev.target.value)}
          />
          {errors["sr-reason"] !== undefined && (
            <p id="sr-reason-error" className="text-small text-danger">
              {errors["sr-reason"]}
            </p>
          )}
        </div>
      </div>

      {rows.every((r) => r.returnableQuantity === 0) ? (
        <p role="status" className="m-0 rounded-md border border-border bg-surface-sunken px-ds-4 py-ds-3 text-body">
          Everything on this bill has already been returned.
        </p>
      ) : (
        <SupplierReturnLinesTable idPrefix="sr" rows={rows} qty={qty} onQty={(key, text) => setQty((q) => ({ ...q, [key]: text }))} />
      )}
      {errors["sr-lines"] !== undefined && (
        <p id="sr-lines-error" tabIndex={-1} role="alert" className="m-0 text-small text-danger">
          {errors["sr-lines"]}
        </p>
      )}

      <p role="status" className="m-0 rounded-md bg-surface-sunken px-ds-4 py-ds-3 text-body">
        {previewRefusal !== undefined ? (
          <span className="text-danger">{previewRefusal}</span>
        ) : wanted !== null && settled === wanted && preview.data !== undefined ? (
          effectWords(preview.data, supplier ?? "the supplier")
        ) : (
          <>This reduces what you owe {supplier ?? "the supplier"}. The exact amount, with GST, is worked out by the server when you save and post, and is shown on the next screen.</>
        )}
      </p>

      <StickyActionBar start={<Button type="button" variant="ghost" onClick={() => void navigate(`/bills/${bill.id}`)}>Cancel</Button>}>
        <Button type="button" disabled={busy} className="min-w-[150px]" onClick={() => void submit()}>
          {busy ? "Saving…" : "Save and post"}
        </Button>
      </StickyActionBar>
      {guard}
      {confirm.dialog}
    </div>
  );
}
