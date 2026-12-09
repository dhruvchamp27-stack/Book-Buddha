import { useQueryClient } from "@tanstack/react-query";
import { useMemo, useRef, useState, type ReactElement } from "react";
import { useNavigate } from "react-router";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { DateInput } from "@/components/ui/date-input";
import { Input } from "@/components/ui/input";
import { usePostingConfirm } from "@/components/ui/posting-confirm";
import { Select } from "@/components/ui/select";
import { Sheet, SheetBody, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Textarea } from "@/components/ui/textarea";
import { useCurrentBusiness } from "../../app/BusinessSwitcher.js";
import { formatRupees } from "../../lib/format.js";
import { useAppToday } from "../invoices/api.js";
import { useBankAccounts, usePaymentModes } from "../invoices/editor/editor-api.js";
import { ApiError } from "../../lib/api.js";
import { useDebounced } from "../invoices/editor/editor-api.js";
import { plainError, refreshAfterReturn, returnAndRefund, useBill, useBillReturns, useReturnPreview } from "./api.js";
import { anyQtyProblem, chosenLines, returnableRows } from "./form.js";
import { SupplierReturnLinesTable } from "./SupplierReturnLinesTable.js";

/**
 * "Return goods and get the money back now": one action on a bill that was paid at once. The return and the
 * supplier's refund are made together on the date typed here, all or nothing. The account the money
 * arrives in is always picked, never suggested. The refund is the full worth of the return, as the server works it out.
 */
export function ReturnAndRefundPanel(props: { billId: string; open: boolean; onOpenChange: (open: boolean) => void }): ReactElement {
  return (
    <Sheet open={props.open} onOpenChange={props.onOpenChange}>
      <SheetContent aria-describedby="srr-intro">
        <PanelBody billId={props.billId} close={() => props.onOpenChange(false)} />
      </SheetContent>
    </Sheet>
  );
}

function PanelBody({ billId, close }: { billId: string; close: () => void }): ReactElement {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { companyId } = useCurrentBusiness();
  const today = useAppToday() ?? "";
  const bill = useBill(billId);
  const returns = useBillReturns(billId);
  const banks = useBankAccounts(companyId).data ?? [];
  const modes = usePaymentModes(companyId).data ?? [];
  const confirm = usePostingConfirm();
  const [reason, setReason] = useState("");
  const [returnDate, setReturnDate] = useState("");
  const [account, setAccount] = useState("");
  const [mode, setMode] = useState("");
  const [reference, setReference] = useState("");
  const [qty, setQty] = useState<Record<string, string>>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [top, setTop] = useState<string | undefined>(undefined);
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);

  const rows = useMemo(() => (bill.data === undefined || returns.data === undefined ? [] : returnableRows(bill.data, returns.data)), [bill.data, returns.data]);
  const accounts = banks.filter((b) => b.type === "ASSET" && b.active && b.code !== "CASH");
  const accountName = account === "CASH" ? "Cash" : (banks.find((b) => b.code === account)?.name ?? account);
  const loaded = bill.data !== undefined && returns.data !== undefined;

  // The refund is the whole worth of the return: the server's own total, asked for once the typing settles.
  const wanted = useMemo(() => {
    const lines = chosenLines(rows, qty);
    return returnDate === "" || lines.length === 0 || anyQtyProblem(rows, qty) ? null : { billId, returnDate, lines };
  }, [rows, qty, returnDate, billId]);
  const settled = useDebounced(wanted, 400);
  const preview = useReturnPreview(settled);
  const current = wanted !== null && settled === wanted;
  const refusal = current && preview.error instanceof ApiError && preview.error.status === 400 ? preview.error.message : undefined;
  const worth = current && preview.data !== undefined ? `₹${formatRupees(preview.data.totalPaise)}` : "the full worth of this return, with GST";

  function check(): Record<string, string> {
    const e: Record<string, string> = {};
    if (reason.trim() === "") e["srr-reason"] = "Say why the goods went back.";
    if (returnDate === "") e["srr-date"] = "Enter the date of the return.";
    if (anyQtyProblem(rows, qty)) e["srr-lines"] = "Fix the quantities marked above.";
    else if (chosenLines(rows, qty).length === 0) e["srr-lines"] = "Enter a return quantity for at least one line.";
    if (account === "") e["srr-account"] = "Choose the account the refund is received into.";
    return e;
  }

  async function submit(): Promise<void> {
    if (busyRef.current) return;
    const e = check();
    setErrors(e);
    const first = Object.keys(e)[0];
    if (first !== undefined) {
      setTop(`${Object.keys(e).length === 1 ? "One thing needs" : `${Object.keys(e).length} things need`} fixing before this can be saved.`);
      document.getElementById(first === "srr-lines" ? "srr-lines-error" : first)?.focus();
      return;
    }
    busyRef.current = true;
    setBusy(true);
    setTop(undefined);
    try {
      const body = {
        billId,
        reason: reason.trim(),
        returnDate,
        lines: chosenLines(rows, qty),
        moneyAccount: account,
        ...(mode === "" ? {} : { paymentMode: mode }),
        ...(reference.trim() === "" ? {} : { paymentReference: reference.trim() }),
      };
      const done = await confirm.run((flags) => returnAndRefund(body, flags));
      if (done === undefined) return; // "Go back": nothing was posted
      void refreshAfterReturn(queryClient);
      const refunded = done.balance?.refundedPaise;
      toast.success(refunded === undefined ? "Returned and refunded." : `Returned and refunded ₹${formatRupees(refunded)}`, {
        action: { label: "Open debit note", onClick: () => void navigate(`/supplier-returns/${done.purchaseReturnId}`) },
      });
      close();
    } catch (error) {
      setTop(plainError(error));
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }

  const empty = loaded && rows.every((r) => r.returnableQuantity === 0);
  return (
    <>
      <SheetHeader>
        <div className="flex flex-col gap-1">
          <SheetTitle>Return goods and get the money back now</SheetTitle>
          <SheetDescription id="srr-intro">{bill.data === undefined ? "Bill" : `Bill ${bill.data.number}`} (paid at the time)</SheetDescription>
        </div>
        <Button type="button" variant="ghost" size="sm" onClick={close} disabled={busy}>
          Close
        </Button>
      </SheetHeader>
      <SheetBody className="flex flex-col gap-ds-4">
        {top !== undefined && (
          <p role="alert" className="m-0 rounded-md border border-danger bg-danger-tint px-ds-3 py-ds-2 text-small text-danger">
            {top}
          </p>
        )}
        <div className="flex flex-wrap items-start gap-ds-4">
          <div className="flex min-w-[240px] flex-1 flex-col gap-1">
            <label htmlFor="srr-reason" className="text-small text-text-muted">
              Reason <span aria-hidden="true" className="text-danger">*</span>
            </label>
            <Textarea
              id="srr-reason"
              rows={2}
              required
              aria-required="true"
              aria-invalid={errors["srr-reason"] !== undefined}
              aria-describedby={errors["srr-reason"] !== undefined ? "srr-reason-error" : undefined}
              value={reason}
              onChange={(ev) => setReason(ev.target.value)}
            />
            {errors["srr-reason"] !== undefined && <p id="srr-reason-error" className="text-small text-danger">{errors["srr-reason"]}</p>}
          </div>
          <DateInput id="srr-date" label="Date" required value={returnDate} today={today} error={errors["srr-date"]} onChange={setReturnDate} />
        </div>

        {bill.isError || returns.isError ? (
          <p role="alert" className="m-0 text-small text-danger">Could not load what can be returned. Try again.</p>
        ) : !loaded ? (
          <p role="status" className="m-0 text-small text-text-muted">Loading…</p>
        ) : empty ? (
          <p role="status" className="m-0 text-body">Everything on this bill has already been returned.</p>
        ) : (
          <SupplierReturnLinesTable idPrefix="srr" rows={rows} qty={qty} compact onQty={(key, text) => setQty((q) => ({ ...q, [key]: text }))} />
        )}
        {errors["srr-lines"] !== undefined && (
          <p id="srr-lines-error" tabIndex={-1} role="alert" className="m-0 text-small text-danger">{errors["srr-lines"]}</p>
        )}

        <div className="flex flex-wrap items-start gap-ds-3">
          <div className="flex w-[200px] flex-col gap-1">
            <label htmlFor="srr-account" className="text-small text-text-muted">
              Refund received into <span aria-hidden="true" className="text-danger">*</span>
            </label>
            <Select
              id="srr-account"
              required
              aria-required="true"
              aria-invalid={errors["srr-account"] !== undefined}
              aria-describedby={errors["srr-account"] !== undefined ? "srr-account-error" : undefined}
              value={account}
              onChange={(ev) => setAccount(ev.target.value)}
            >
              <option value="">Choose account</option>
              <option value="CASH">Cash</option>
              {accounts.map((b) => (
                <option key={b.code} value={b.code}>{b.name}</option>
              ))}
            </Select>
            {errors["srr-account"] !== undefined && <p id="srr-account-error" className="text-small text-danger">{errors["srr-account"]}</p>}
          </div>
          <div className="flex w-[160px] flex-col gap-1">
            <label htmlFor="srr-mode" className="text-small text-text-muted">Mode</label>
            <Select id="srr-mode" value={mode} onChange={(ev) => setMode(ev.target.value)}>
              <option value="">Not stated</option>
              {modes.filter((m) => m.active).map((m) => (
                <option key={m.code} value={m.code}>{m.label}</option>
              ))}
            </Select>
          </div>
          <div className="flex w-[200px] flex-col gap-1">
            <label htmlFor="srr-reference" className="text-small text-text-muted">Reference</label>
            <Input id="srr-reference" value={reference} onChange={(ev) => setReference(ev.target.value)} />
          </div>
        </div>

        <p role="status" className="m-0 rounded-md bg-surface-sunken px-ds-3 py-ds-2 text-body">
          {refusal !== undefined ? (
            <span className="text-danger">{refusal}</span>
          ) : account === "" ? (
            `The supplier pays back ${worth}. Choose the account it is received into.`
          ) : (
            `The supplier pays back ${worth} into ${accountName}.`
          )}
        </p>
      </SheetBody>
      <SheetFooter className="flex-row items-center justify-end">
        <Button type="button" variant="outline" disabled={busy} onClick={close}>
          Cancel
        </Button>
        <Button type="button" disabled={busy || !loaded} className="min-w-[150px]" onClick={() => void submit()}>
          {busy ? "Returning…" : "Return and refund"}
        </Button>
      </SheetFooter>
      {confirm.dialog}
    </>
  );
}
