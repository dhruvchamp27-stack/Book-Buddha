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
import { apiPost } from "../../lib/api.js";
import { formatRupees } from "../../lib/format.js";
import { useAppToday } from "../invoices/api.js";
import { useBankAccounts, useDebounced, usePaymentModes } from "../invoices/editor/editor-api.js";
import { plainError } from "./CreditNoteEditorPage.js";
import { refreshAfterPosting, useNotePreview, useReturnable, type CreditBalance } from "./api.js";
import { anyQtyProblem, chosenLines, noteBody } from "./form.js";
import { ReturnLinesTable } from "./ReturnLinesTable.js";

/**
 * "Return goods and refund now": one action on a paid-at-once (cash) sale. The credit note and its refund
 * are made together on the date typed here, all or nothing. The refund account is always picked, never suggested.
 */
export function ReturnRefundPanel(props: {
  invoice: { id: string; number: string };
  open: boolean;
  onOpenChange: (open: boolean) => void;
}): ReactElement {
  return (
    <Sheet open={props.open} onOpenChange={props.onOpenChange}>
      <SheetContent aria-describedby="rr-intro">
        <PanelBody invoice={props.invoice} close={() => props.onOpenChange(false)} />
      </SheetContent>
    </Sheet>
  );
}

function PanelBody({ invoice, close }: { invoice: { id: string; number: string }; close: () => void }): ReactElement {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { companyId } = useCurrentBusiness();
  const today = useAppToday() ?? "";
  const returnable = useReturnable(invoice.id);
  const banks = useBankAccounts(companyId).data ?? [];
  const modes = usePaymentModes(companyId).data ?? [];
  const confirm = usePostingConfirm();
  const [reason, setReason] = useState("");
  const [typedNotedate, setNoteDate] = useState<string | undefined>(undefined);
  const noteDate = typedNotedate ?? today;
  const [account, setAccount] = useState("");
  const [mode, setMode] = useState("");
  const [reference, setReference] = useState("");
  const [qty, setQty] = useState<Record<string, string>>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [top, setTop] = useState<string | undefined>(undefined);
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);

  const lines = useMemo(() => returnable.data ?? [], [returnable.data]);
  const accounts = banks.filter((b) => b.type === "ASSET" && b.active && b.code !== "CASH");
  const accountName = account === "CASH" ? "Cash" : (banks.find((b) => b.code === account)?.name ?? account);

  const wanted = useMemo(() => {
    if (anyQtyProblem(lines, qty)) return null;
    const { body, keys } = noteBody({ invoiceId: invoice.id, reason: "", noteDate: "", returnable: lines, qty, forPreview: true });
    return body.lines.length === 0 ? null : { body, keys };
  }, [lines, qty, invoice.id]);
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
  const total = wanted === null ? undefined : preview.data?.totalPaise;
  const loading = preview.isFetching || settled !== wanted;

  function check(): Record<string, string> {
    const e: Record<string, string> = {};
    if (reason.trim() === "") e["rr-reason"] = "Say why the goods came back.";
    if (noteDate === "") e["rr-date"] = "Enter the date of the return.";
    if (anyQtyProblem(lines, qty)) e["rr-lines"] = "Fix the quantities marked above.";
    else if (chosenLines(lines, qty).length === 0) e["rr-lines"] = "Enter a return quantity for at least one line.";
    if (account === "") e["rr-account"] = "Choose the account the refund is paid from.";
    return e;
  }

  async function submit(): Promise<void> {
    if (busyRef.current) return;
    const e = check();
    setErrors(e);
    const first = Object.keys(e)[0];
    if (first !== undefined) {
      setTop(`${Object.keys(e).length === 1 ? "One thing needs" : `${Object.keys(e).length} things need`} fixing before this can be saved.`);
      document.getElementById(first === "rr-lines" ? "rr-lines-error" : first)?.focus();
      return;
    }
    busyRef.current = true;
    setBusy(true);
    setTop(undefined);
    try {
      const { body } = noteBody({ invoiceId: invoice.id, reason, noteDate, returnable: lines, qty });
      const request = {
        ...body,
        moneyAccount: account,
        ...(mode === "" ? {} : { paymentMode: mode }),
        ...(reference.trim() === "" ? {} : { paymentReference: reference.trim() }),
      };
      const done = await confirm.run((flags) =>
        apiPost<{ creditNoteId: string; balance?: CreditBalance }>("/credit-notes/return-and-refund", { ...request, ...flags }),
      );
      if (done === undefined) return; // "Go back": nothing was posted
      void refreshAfterPosting(queryClient, invoice.id, done.creditNoteId);
      const refunded = done.balance?.dischargedPaise ?? total;
      toast.success(`Returned and refunded ₹${formatRupees(refunded)}`, {
        action: { label: "Open credit note", onClick: () => void navigate(`/credit-notes/${done.creditNoteId}`) },
      });
      close();
    } catch (error) {
      setTop(plainError(error));
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }

  const empty = returnable.data !== undefined && lines.every((l) => l.returnableQuantity === 0);
  return (
    <>
      <SheetHeader>
        <div className="flex flex-col gap-1">
          <SheetTitle>Return goods and refund now</SheetTitle>
          <SheetDescription id="rr-intro">Invoice {invoice.number} (paid at the time)</SheetDescription>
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
            <label htmlFor="rr-reason" className="text-small text-text-muted">
              Reason <span aria-hidden="true" className="text-danger">*</span>
            </label>
            <Textarea
              id="rr-reason"
              rows={2}
              required
              aria-required="true"
              aria-invalid={errors["rr-reason"] !== undefined}
              aria-describedby={errors["rr-reason"] !== undefined ? "rr-reason-error" : undefined}
              value={reason}
              onChange={(ev) => setReason(ev.target.value)}
            />
            {errors["rr-reason"] !== undefined && <p id="rr-reason-error" className="text-small text-danger">{errors["rr-reason"]}</p>}
          </div>
          <DateInput id="rr-date" label="Date" required value={noteDate} today={today} error={errors["rr-date"]} onChange={setNoteDate} />
        </div>

        {returnable.isError ? (
          <p role="alert" className="m-0 text-small text-danger">Could not load what can be returned. Try again.</p>
        ) : returnable.isPending ? (
          <p role="status" className="m-0 text-small text-text-muted">Loading…</p>
        ) : empty ? (
          <p role="status" className="m-0 text-body">Everything on this invoice has already been returned.</p>
        ) : (
          <ReturnLinesTable idPrefix="rr" returnable={lines} qty={qty} amounts={amounts} dimmed={loading} compact onQty={(key, text) => setQty((q) => ({ ...q, [key]: text }))} />
        )}
        {errors["rr-lines"] !== undefined && (
          <p id="rr-lines-error" tabIndex={-1} role="alert" className="m-0 text-small text-danger">{errors["rr-lines"]}</p>
        )}

        <div className="flex flex-wrap items-start gap-ds-3">
          <div className="flex w-[200px] flex-col gap-1">
            <label htmlFor="rr-account" className="text-small text-text-muted">
              Refund from <span aria-hidden="true" className="text-danger">*</span>
            </label>
            <Select
              id="rr-account"
              required
              aria-required="true"
              aria-invalid={errors["rr-account"] !== undefined}
              aria-describedby={errors["rr-account"] !== undefined ? "rr-account-error" : undefined}
              value={account}
              onChange={(ev) => setAccount(ev.target.value)}
            >
              <option value="">Choose account</option>
              <option value="CASH">Cash</option>
              {accounts.map((b) => (
                <option key={b.code} value={b.code}>{b.name}</option>
              ))}
            </Select>
            {errors["rr-account"] !== undefined && <p id="rr-account-error" className="text-small text-danger">{errors["rr-account"]}</p>}
          </div>
          <div className="flex w-[160px] flex-col gap-1">
            <label htmlFor="rr-mode" className="text-small text-text-muted">Mode</label>
            <Select id="rr-mode" value={mode} onChange={(ev) => setMode(ev.target.value)}>
              <option value="">Not stated</option>
              {modes.filter((m) => m.active).map((m) => (
                <option key={m.code} value={m.code}>{m.label}</option>
              ))}
            </Select>
          </div>
          <div className="flex w-[200px] flex-col gap-1">
            <label htmlFor="rr-reference" className="text-small text-text-muted">Reference</label>
            <Input id="rr-reference" value={reference} onChange={(ev) => setReference(ev.target.value)} />
          </div>
        </div>

        {total !== undefined && (
          <p role="status" className="m-0 rounded-md bg-surface-sunken px-ds-3 py-ds-2 text-body">
            {account === ""
              ? `This returns goods worth ₹${formatRupees(total)}. Choose the account the refund is paid from.`
              : `This returns goods worth ₹${formatRupees(total)} and pays ₹${formatRupees(total)} back from ${accountName}.`}
          </p>
        )}
      </SheetBody>
      <SheetFooter className="flex-row items-center justify-end">
        <Button type="button" variant="outline" disabled={busy} onClick={close}>
          Cancel
        </Button>
        <Button type="button" disabled={busy} className="min-w-[150px]" onClick={() => void submit()}>
          {busy ? "Returning…" : "Return and refund"}
        </Button>
      </SheetFooter>
      {confirm.dialog}
    </>
  );
}
