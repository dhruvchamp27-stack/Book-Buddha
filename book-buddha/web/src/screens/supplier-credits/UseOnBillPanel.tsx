import { useQueryClient } from "@tanstack/react-query";
import { useRef, useState, type ReactElement } from "react";
import { toast } from "sonner";
import { AmountBox, checkAmount } from "@/components/ui/amount-box";
import { Button } from "@/components/ui/button";
import { DateInput } from "@/components/ui/date-input";
import { usePostingConfirm } from "@/components/ui/posting-confirm";
import { Select } from "@/components/ui/select";
import { Sheet, SheetBody, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { useCurrentBusiness } from "../../app/BusinessSwitcher.js";
import { formatRupees } from "../../lib/format.js";
import { plainError } from "../credit-notes/CreditNoteEditorPage.js";
import { useAppToday } from "../invoices/api.js";
import { postUse, refreshAfterSupplierCredit, useOpenBills, type OpeningCreditSource } from "./api.js";

/** Set an opening credit against one of the SAME supplier's posted, unpaid bills. Nothing is applied on its own. */
export function UseOnBillPanel(props: { source: OpeningCreditSource; open: boolean; onOpenChange: (open: boolean) => void }): ReactElement {
  return (
    <Sheet open={props.open} onOpenChange={props.onOpenChange}>
      <SheetContent aria-describedby="scuse-intro">
        <Body source={props.source} close={() => props.onOpenChange(false)} />
      </SheetContent>
    </Sheet>
  );
}

function Body({ source, close }: { source: OpeningCreditSource; close: () => void }): ReactElement {
  const queryClient = useQueryClient();
  const { businessId } = useCurrentBusiness();
  const today = useAppToday() ?? "";
  const bills = useOpenBills(source.supplierId, businessId);
  const confirm = usePostingConfirm();
  const [billId, setBillId] = useState("");
  const [amount, setAmount] = useState("");
  const [dateText, setDateText] = useState<string | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [top, setTop] = useState<string | undefined>(undefined);
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);

  const date = dateText ?? today;
  const open = bills.data ?? [];
  const chosen = open.find((b) => b.id === billId);
  const left = `₹${formatRupees(source.leftPaise)}`;

  const tooMuchCredit = `Only ${left} of credit is left.`;
  const tooMuchBill = (number: string, owed: number): string => `${number} owes only ₹${formatRupees(owed)}.`;

  function problemOf(text: string): string | undefined {
    const checked = checkAmount(text);
    if ("error" in checked) return checked.error;
    if (checked.paise > source.leftPaise) return tooMuchCredit;
    if (chosen !== undefined && checked.paise > chosen.balanceDuePaise) return tooMuchBill(chosen.number, chosen.balanceDuePaise);
    return undefined;
  }
  const typed = checkAmount(amount);
  const live =
    "paise" in typed
      ? typed.paise > source.leftPaise
        ? tooMuchCredit
        : chosen !== undefined && typed.paise > chosen.balanceDuePaise
          ? tooMuchBill(chosen.number, chosen.balanceDuePaise)
          : undefined
      : undefined;

  /** Choosing a bill fills the amount with the smaller of the credit left and the bill's balance, both the server's. */
  function choose(id: string): void {
    setBillId(id);
    const bill = open.find((b) => b.id === id);
    if (bill !== undefined) setAmount(formatRupees(Math.min(source.leftPaise, bill.balanceDuePaise)));
  }

  async function submit(): Promise<void> {
    if (busyRef.current) return;
    const e: Record<string, string> = {};
    if (billId === "" || chosen === undefined) e["scuse-bill"] = "Choose the bill to use this credit on.";
    const a = problemOf(amount);
    if (a !== undefined) e["scuse-amount"] = a;
    if (date === "") e["scuse-date"] = "Enter the date the credit is used.";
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
      const done = await confirm.run((flags) => postUse(source.id, { billId, amountPaise: checked.paise, appliedOn: date }, flags));
      if (done === undefined) return;
      void refreshAfterSupplierCredit(queryClient, { billId });
      toast.success(`Used ₹${formatRupees(checked.paise)} of credit on ${chosen?.number ?? "the bill"}.`);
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
          <SheetTitle>Use credit on a bill</SheetTitle>
          <SheetDescription id="scuse-intro">{source.label} has {left} left. It can only be used on this supplier's bills.</SheetDescription>
        </div>
        <Button type="button" variant="ghost" size="sm" onClick={close} disabled={busy}>Close</Button>
      </SheetHeader>
      <SheetBody className="flex flex-col gap-ds-4">
        {top !== undefined && (
          <p role="alert" className="m-0 rounded-md border border-danger bg-danger-tint px-ds-3 py-ds-2 text-small text-danger">{top}</p>
        )}
        {bills.isError ? (
          <p role="alert" className="m-0 text-small text-danger">Could not load this supplier's bills. Try again.</p>
        ) : bills.isPending ? (
          <p role="status" className="m-0 text-small text-text-muted">Loading bills…</p>
        ) : open.length === 0 ? (
          <p role="status" className="m-0 text-body">This supplier has no posted bill that still owes money.</p>
        ) : null}
        <div className="flex w-[320px] flex-col gap-1">
          <label htmlFor="scuse-bill" className="text-small text-text-muted">
            Bill <span aria-hidden="true" className="text-danger">*</span>
          </label>
          <Select
            id="scuse-bill"
            required
            aria-required="true"
            aria-invalid={errors["scuse-bill"] !== undefined}
            aria-describedby={errors["scuse-bill"] !== undefined ? "scuse-bill-error" : undefined}
            value={billId}
            onChange={(ev) => choose(ev.target.value)}
          >
            <option value="">Choose bill</option>
            {open.map((b) => (
              <option key={b.id} value={b.id}>{`${b.number} (owes ₹${formatRupees(b.balanceDuePaise)})`}</option>
            ))}
          </Select>
          {errors["scuse-bill"] !== undefined && <p id="scuse-bill-error" className="text-small text-danger">{errors["scuse-bill"]}</p>}
        </div>
        <div className="flex flex-wrap items-start gap-ds-4">
          <AmountBox id="scuse-amount" label="Amount" value={amount} error={live ?? errors["scuse-amount"]} onChange={setAmount} />
          <DateInput id="scuse-date" label="Date" required value={date} today={today} error={errors["scuse-date"]} onChange={setDateText} />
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
