import { useQueryClient } from "@tanstack/react-query";
import { useRef, useState, type ReactElement } from "react";
import { toast } from "sonner";
import { AmountBox, checkAmount } from "@/components/ui/amount-box";
import { Button } from "@/components/ui/button";
import { DateInput } from "@/components/ui/date-input";
import { Input } from "@/components/ui/input";
import { usePostingConfirm } from "@/components/ui/posting-confirm";
import { Select } from "@/components/ui/select";
import { Sheet, SheetBody, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { useCurrentBusiness } from "../../app/BusinessSwitcher.js";
import { formatRupees } from "../../lib/format.js";
import { plainError } from "../credit-notes/CreditNoteEditorPage.js";
import { useAppToday } from "../invoices/api.js";
import { useBankAccounts, usePaymentModes } from "../invoices/editor/editor-api.js";
import { postRefund, refreshAfterCredit, type CreditSource, type RefundBody } from "./api.js";

/**
 * Pay a credit back to the customer. The account it is paid from is ALWAYS chosen here, never suggested,
 * and the date starts empty: nothing is filled in on the person's behalf.
 */
export function RefundPanel(props: { source: CreditSource; open: boolean; onOpenChange: (open: boolean) => void }): ReactElement {
  return (
    <Sheet open={props.open} onOpenChange={props.onOpenChange}>
      <SheetContent aria-describedby="refund-intro">
        <Body source={props.source} close={() => props.onOpenChange(false)} />
      </SheetContent>
    </Sheet>
  );
}

function Body({ source, close }: { source: CreditSource; close: () => void }): ReactElement {
  const queryClient = useQueryClient();
  const { companyId } = useCurrentBusiness();
  const today = useAppToday() ?? "";
  const banks = useBankAccounts(companyId).data ?? [];
  const modes = usePaymentModes(companyId).data ?? [];
  const confirm = usePostingConfirm();
  const [amount, setAmount] = useState("");
  const [date, setDate] = useState("");
  const [account, setAccount] = useState("");
  const [mode, setMode] = useState("");
  const [reference, setReference] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [top, setTop] = useState<string | undefined>(undefined);
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);

  const accounts = banks.filter((b) => b.type === "ASSET" && b.active && b.code !== "CASH");
  const left = `₹${formatRupees(source.leftPaise)}`;

  function amountProblem(text: string): string | undefined {
    const checked = checkAmount(text);
    if ("error" in checked) return checked.error;
    if (checked.paise > source.leftPaise) return `Only ${left} is left on this credit.`;
    return undefined;
  }

  const typed = checkAmount(amount);
  const overLimit = "paise" in typed && typed.paise > source.leftPaise ? `Only ${left} is left on this credit.` : undefined;

  async function submit(): Promise<void> {
    if (busyRef.current) return;
    const e: Record<string, string> = {};
    const a = amountProblem(amount);
    if (a !== undefined) e["refund-amount"] = a;
    if (date === "") e["refund-date"] = "Enter the date the refund was paid.";
    if (account === "") e["refund-account"] = "Choose the account the refund is paid from.";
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
      const body: RefundBody = {
        amountPaise: checked.paise,
        refundedOn: date,
        moneyAccount: account,
        ...(mode === "" ? {} : { paymentMode: mode }),
        ...(reference.trim() === "" ? {} : { paymentReference: reference.trim() }),
      };
      const done = await confirm.run((flags) => postRefund(source, body, flags));
      if (done === undefined) return; // "Go back": nothing was posted
      void refreshAfterCredit(queryClient, { noteId: source.kind === "CREDIT_NOTE" ? source.id : undefined, customerId: source.customerId });
      toast.success(`Refunded ₹${formatRupees(checked.paise)} to the customer.`);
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
          <SheetTitle>Refund {left} from {source.label}</SheetTitle>
          <SheetDescription id="refund-intro">Pay the customer back. Money leaves the account you choose.</SheetDescription>
        </div>
        <Button type="button" variant="ghost" size="sm" onClick={close} disabled={busy}>Close</Button>
      </SheetHeader>
      <SheetBody className="flex flex-col gap-ds-4">
        {top !== undefined && (
          <p role="alert" className="m-0 rounded-md border border-danger bg-danger-tint px-ds-3 py-ds-2 text-small text-danger">{top}</p>
        )}
        <div className="flex flex-wrap items-start gap-ds-4">
          <AmountBox id="refund-amount" label="Amount" value={amount} error={overLimit ?? errors["refund-amount"]} onChange={setAmount} />
          <DateInput id="refund-date" label="Date" required value={date} today={today} error={errors["refund-date"]} onChange={setDate} />
        </div>
        <div className="flex flex-wrap items-start gap-ds-3">
          <div className="flex w-[200px] flex-col gap-1">
            <label htmlFor="refund-account" className="text-small text-text-muted">
              Paid from <span aria-hidden="true" className="text-danger">*</span>
            </label>
            <Select
              id="refund-account"
              required
              aria-required="true"
              aria-invalid={errors["refund-account"] !== undefined}
              aria-describedby={errors["refund-account"] !== undefined ? "refund-account-error" : undefined}
              value={account}
              onChange={(ev) => setAccount(ev.target.value)}
            >
              <option value="">Choose account</option>
              <option value="CASH">Cash</option>
              {accounts.map((b) => (
                <option key={b.code} value={b.code}>{b.name}</option>
              ))}
            </Select>
            {errors["refund-account"] !== undefined && <p id="refund-account-error" className="text-small text-danger">{errors["refund-account"]}</p>}
          </div>
          <div className="flex w-[160px] flex-col gap-1">
            <label htmlFor="refund-mode" className="text-small text-text-muted">Mode</label>
            <Select id="refund-mode" value={mode} onChange={(ev) => setMode(ev.target.value)}>
              <option value="">Not stated</option>
              {modes.filter((m) => m.active).map((m) => (
                <option key={m.code} value={m.code}>{m.label}</option>
              ))}
            </Select>
          </div>
          <div className="flex w-[200px] flex-col gap-1">
            <label htmlFor="refund-reference" className="text-small text-text-muted">Reference</label>
            <Input id="refund-reference" value={reference} onChange={(ev) => setReference(ev.target.value)} />
          </div>
        </div>
      </SheetBody>
      <SheetFooter className="flex-row items-center justify-end">
        <Button type="button" variant="outline" disabled={busy} onClick={close}>Cancel</Button>
        <Button type="button" disabled={busy} className="min-w-[150px]" onClick={() => void submit()}>
          {busy ? "Refunding…" : "Refund customer"}
        </Button>
      </SheetFooter>
      {confirm.dialog}
    </>
  );
}
