import { useQueryClient } from "@tanstack/react-query";
import { useRef, useState, type ReactElement } from "react";
import { toast } from "sonner";
import { AmountBox, checkAmount } from "@/components/ui/amount-box";
import { Button } from "@/components/ui/button";
import { DateInput } from "@/components/ui/date-input";
import { usePostingConfirm } from "@/components/ui/posting-confirm";
import { Select } from "@/components/ui/select";
import { Sheet, SheetBody, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { formatRupees } from "../../lib/format.js";
import { plainError } from "../credit-notes/CreditNoteEditorPage.js";
import { useAppToday } from "../invoices/api.js";
import { postUse, refreshAfterCredit, useOpenInvoices, type CreditSource } from "./api.js";

/** Set a credit against one of the SAME customer's open invoices. Nothing is applied on its own. */
export function UseCreditPanel(props: { source: CreditSource; open: boolean; onOpenChange: (open: boolean) => void }): ReactElement {
  return (
    <Sheet open={props.open} onOpenChange={props.onOpenChange}>
      <SheetContent aria-describedby="use-intro">
        <Body source={props.source} close={() => props.onOpenChange(false)} />
      </SheetContent>
    </Sheet>
  );
}

function Body({ source, close }: { source: CreditSource; close: () => void }): ReactElement {
  const queryClient = useQueryClient();
  const today = useAppToday() ?? "";
  const invoices = useOpenInvoices(source.customerId);
  const confirm = usePostingConfirm();
  const [invoiceId, setInvoiceId] = useState("");
  const [amount, setAmount] = useState("");
  const [dateText, setDateText] = useState<string | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [top, setTop] = useState<string | undefined>(undefined);
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);

  const date = dateText ?? today;
  const open = invoices.data ?? [];
  const chosen = open.find((i) => i.id === invoiceId);
  const left = `₹${formatRupees(source.leftPaise)}`;

  function problemOf(text: string): string | undefined {
    const checked = checkAmount(text);
    if ("error" in checked) return checked.error;
    if (checked.paise > source.leftPaise) return `Only ${left} of credit is left.`;
    if (chosen !== undefined && chosen.balanceDuePaise !== undefined && checked.paise > chosen.balanceDuePaise) {
      return `${chosen.number} owes only ₹${formatRupees(chosen.balanceDuePaise)}.`;
    }
    return undefined;
  }
  const typed = checkAmount(amount);
  const live =
    "paise" in typed
      ? typed.paise > source.leftPaise
        ? `Only ${left} of credit is left.`
        : chosen?.balanceDuePaise !== undefined && typed.paise > chosen.balanceDuePaise
          ? `${chosen.number} owes only ₹${formatRupees(chosen.balanceDuePaise)}.`
          : undefined
      : undefined;

  async function submit(): Promise<void> {
    if (busyRef.current) return;
    const e: Record<string, string> = {};
    if (invoiceId === "" || chosen === undefined) e["use-invoice"] = "Choose the invoice to use this credit on.";
    const a = problemOf(amount);
    if (a !== undefined) e["use-amount"] = a;
    if (date === "") e["use-date"] = "Enter the date the credit is used.";
    setErrors(e);
    const first = Object.keys(e)[0];
    if (first !== undefined) {
      setTop(`${Object.keys(e).length === 1 ? "One thing needs" : `${Object.keys(e).length} things need`} fixing before this can be saved.`);
      document.getElementById(first)?.focus();
      return;
    }
    const checked = checkAmount(amount);
    if ("error" in checked) return;
    busyRef.current = true;
    setBusy(true);
    setTop(undefined);
    try {
      const done = await confirm.run((flags) => postUse(source, { invoiceId, amountPaise: checked.paise, appliedOn: date }, flags));
      if (done === undefined) return;
      void refreshAfterCredit(queryClient, { noteId: source.kind === "CREDIT_NOTE" ? source.id : undefined, customerId: source.customerId, invoiceId });
      toast.success(`Used ₹${formatRupees(checked.paise)} of credit on ${chosen?.number ?? "the invoice"}.`);
      close();
    } catch (error) {
      setTop(plainError(error));
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }

  return (
    <>
      <SheetHeader>
        <div className="flex flex-col gap-1">
          <SheetTitle>Use credit</SheetTitle>
          <SheetDescription id="use-intro">{source.label} has {left} left. It can only be used on this customer's invoices.</SheetDescription>
        </div>
        <Button type="button" variant="ghost" size="sm" onClick={close} disabled={busy}>Close</Button>
      </SheetHeader>
      <SheetBody className="flex flex-col gap-ds-4">
        {top !== undefined && (
          <p role="alert" className="m-0 rounded-md border border-danger bg-danger-tint px-ds-3 py-ds-2 text-small text-danger">{top}</p>
        )}
        {invoices.isError ? (
          <p role="alert" className="m-0 text-small text-danger">Could not load this customer's invoices. Try again.</p>
        ) : invoices.isPending ? (
          <p role="status" className="m-0 text-small text-text-muted">Loading invoices…</p>
        ) : open.length === 0 ? (
          <p role="status" className="m-0 text-body">This customer has no invoice that still owes money.</p>
        ) : null}
        <div className="flex w-[320px] flex-col gap-1">
          <label htmlFor="use-invoice" className="text-small text-text-muted">
            Invoice <span aria-hidden="true" className="text-danger">*</span>
          </label>
          <Select
            id="use-invoice"
            required
            aria-required="true"
            aria-invalid={errors["use-invoice"] !== undefined}
            aria-describedby={errors["use-invoice"] !== undefined ? "use-invoice-error" : undefined}
            value={invoiceId}
            onChange={(ev) => setInvoiceId(ev.target.value)}
          >
            <option value="">Choose invoice</option>
            {open.map((i) => (
              <option key={i.id} value={i.id}>{`${i.number} (owes ₹${formatRupees(i.balanceDuePaise)})`}</option>
            ))}
          </Select>
          {errors["use-invoice"] !== undefined && <p id="use-invoice-error" className="text-small text-danger">{errors["use-invoice"]}</p>}
        </div>
        <div className="flex flex-wrap items-start gap-ds-4">
          <AmountBox id="use-amount" label="Amount" value={amount} error={live ?? errors["use-amount"]} onChange={setAmount} />
          <DateInput id="use-date" label="Date" required value={date} today={today} error={errors["use-date"]} onChange={setDateText} />
        </div>
      </SheetBody>
      <SheetFooter className="flex-row items-center justify-end">
        <Button type="button" variant="outline" disabled={busy} onClick={close}>Cancel</Button>
        <Button type="button" disabled={busy} className="min-w-[150px]" onClick={() => void submit()}>
          {busy ? "Using credit…" : "Use credit"}
        </Button>
      </SheetFooter>
      {confirm.dialog}
    </>
  );
}
