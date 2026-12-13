import { useQueryClient } from "@tanstack/react-query";
import { useRef, useState, type ReactElement } from "react";
import { toast } from "sonner";
import { AmountBox, checkAmount } from "@/components/ui/amount-box";
import { Button } from "@/components/ui/button";
import { DateInput } from "@/components/ui/date-input";
import { Input } from "@/components/ui/input";
import { usePostingConfirm } from "@/components/ui/posting-confirm";
import { Select } from "@/components/ui/select";
import { Sheet, SheetBody, SheetContent, SheetFooter, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { useCurrentBusiness } from "../../app/BusinessSwitcher.js";
import { formatRupees } from "../../lib/format.js";
import { plainError } from "../credit-notes/CreditNoteEditorPage.js";
import { useAppToday } from "../invoices/api.js";
import { useBankAccounts, usePaymentModes } from "../invoices/editor/editor-api.js";
import { OPENING_KEY, postOpeningMoney, type MoneyDirection } from "./api.js";

/** What the panel needs to know about one opening balance. `leftPaise` is the figure shown in the table. */
export interface MoneyTarget {
  id: string;
  /** The customer's or supplier's name. */
  partyName: string;
  leftPaise: number;
}

const WORDS = {
  receive: {
    verb: "Receive payment",
    title: (left: string, name: string): string => `Receive payment of ₹${left} from ${name}`,
    account: "Received into",
    dateLabel: "Date received",
    dateMissing: "Enter the date the money was received.",
    accountMissing: "Choose the account the money was received into.",
    submit: "Record payment received",
    busy: "Recording…",
    done: (amount: string): string => `Recorded ₹${amount} received.`,
  },
  pay: {
    verb: "Pay",
    title: (left: string, name: string): string => `Pay ₹${left} to ${name}`,
    account: "Paid from",
    dateLabel: "Date paid",
    dateMissing: "Enter the date the money was paid.",
    accountMissing: "Choose the account the money was paid from.",
    submit: "Record payment made",
    busy: "Recording…",
    done: (amount: string): string => `Recorded ₹${amount} paid.`,
  },
} as const;

/** Every screen that shows this money elsewhere is stale after a receipt or a payment. */
const REFRESH: Record<MoneyDirection, string[]> = {
  receive: ["payments", "customer-statement", "receivables", "invoices", "bank-accounts", "bank-register", "dashboard", "reports"],
  pay: ["supplier-payments", "supplier-statement", "payables", "purchase-bills", "bank-accounts", "bank-register", "dashboard", "reports"],
};

/**
 * Record money received against (or paid on) an opening balance. The account is ALWAYS chosen here, never
 * suggested; the date starts on the books' today. The amount starts as the server's outstanding figure and can be lowered.
 */
export function MoneyPanel(props: { direction: MoneyDirection; target: MoneyTarget; open: boolean; onOpenChange: (open: boolean) => void }): ReactElement {
  return (
    <Sheet open={props.open} onOpenChange={props.onOpenChange}>
      <SheetContent aria-describedby={undefined}>
        <Body direction={props.direction} target={props.target} close={() => props.onOpenChange(false)} />
      </SheetContent>
    </Sheet>
  );
}

function Body({ direction, target, close }: { direction: MoneyDirection; target: MoneyTarget; close: () => void }): ReactElement {
  const w = WORDS[direction];
  const queryClient = useQueryClient();
  const { companyId } = useCurrentBusiness();
  const today = useAppToday() ?? "";
  const banks = useBankAccounts(companyId).data ?? [];
  const modes = usePaymentModes(companyId).data ?? [];
  const confirm = usePostingConfirm();
  const left = formatRupees(target.leftPaise);
  const [amount, setAmount] = useState(left);
  const [typedDate, setDate] = useState<string | undefined>(undefined);
  const date = typedDate ?? today;
  const [account, setAccount] = useState("");
  const [mode, setMode] = useState("");
  const [reference, setReference] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [top, setTop] = useState<string | undefined>(undefined);
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);

  const accounts = banks.filter((b) => b.type === "ASSET" && b.active && b.code !== "CASH");
  const tooMuch = `Only ₹${left} is outstanding on this opening balance.`;
  const typed = checkAmount(amount);
  const overLimit = "paise" in typed && typed.paise > target.leftPaise ? tooMuch : undefined;

  async function submit(): Promise<void> {
    if (busyRef.current) return;
    const e: Record<string, string> = {};
    const checked = checkAmount(amount);
    if ("error" in checked) e["opmoney-amount"] = checked.error;
    else if (checked.paise > target.leftPaise) e["opmoney-amount"] = tooMuch;
    if (date === "") e["opmoney-date"] = w.dateMissing;
    if (account === "") e["opmoney-account"] = w.accountMissing;
    setErrors(e);
    const first = Object.keys(e)[0];
    if (first !== undefined) {
      setTop(`${Object.keys(e).length === 1 ? "One thing needs" : `${Object.keys(e).length} things need`} fixing before this can be saved.`);
      document.getElementById(first)?.focus();
      return;
    }
    if ("error" in checked) return;
    busyRef.current = true;
    setBusy(true);
    setTop(undefined);
    try {
      const body = {
        amountPaise: checked.paise,
        moneyAccount: account,
        ...(mode === "" ? {} : { paymentMode: mode }),
        ...(reference.trim() === "" ? {} : { paymentReference: reference.trim() }),
      };
      const done = await confirm.run((flags) => postOpeningMoney(direction, target.id, body, date, flags));
      if (done === undefined) return; // "Go back": nothing was posted
      void Promise.all([OPENING_KEY, ...REFRESH[direction]].map((key) => queryClient.invalidateQueries({ queryKey: [key] })));
      toast.success(w.done(formatRupees(checked.paise)));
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
        <SheetTitle>{w.title(left, target.partyName)}</SheetTitle>
        <Button type="button" variant="ghost" size="sm" onClick={close} disabled={busy}>Close</Button>
      </SheetHeader>
      <SheetBody className="flex flex-col gap-ds-4">
        {top !== undefined && (
          <p role="alert" className="m-0 rounded-md border border-danger bg-danger-tint px-ds-3 py-ds-2 text-small text-danger">{top}</p>
        )}
        <div className="flex flex-wrap items-start gap-ds-4">
          <AmountBox id="opmoney-amount" label="Amount" value={amount} error={overLimit ?? errors["opmoney-amount"]} onChange={setAmount} />
          <DateInput id="opmoney-date" label={w.dateLabel} required value={date} today={today} error={errors["opmoney-date"]} onChange={setDate} />
        </div>
        <div className="flex flex-wrap items-start gap-ds-3">
          <div className="flex w-[200px] flex-col gap-1">
            <label htmlFor="opmoney-account" className="text-small text-text-muted">
              {w.account} <span aria-hidden="true" className="text-danger">*</span>
            </label>
            <Select
              id="opmoney-account"
              required
              aria-required="true"
              aria-invalid={errors["opmoney-account"] !== undefined}
              aria-describedby={errors["opmoney-account"] !== undefined ? "opmoney-account-error" : undefined}
              value={account}
              onChange={(ev) => setAccount(ev.target.value)}
            >
              <option value="">Choose account</option>
              <option value="CASH">Cash</option>
              {accounts.map((b) => (
                <option key={b.code} value={b.code}>{b.name}</option>
              ))}
            </Select>
            {errors["opmoney-account"] !== undefined && <p id="opmoney-account-error" className="text-small text-danger">{errors["opmoney-account"]}</p>}
          </div>
          <div className="flex w-[160px] flex-col gap-1">
            <label htmlFor="opmoney-mode" className="text-small text-text-muted">Mode</label>
            <Select id="opmoney-mode" value={mode} onChange={(ev) => setMode(ev.target.value)}>
              <option value="">Not stated</option>
              {modes.filter((m) => m.active).map((m) => (
                <option key={m.code} value={m.code}>{m.label}</option>
              ))}
            </Select>
          </div>
          <div className="flex w-[200px] flex-col gap-1">
            <label htmlFor="opmoney-reference" className="text-small text-text-muted">Reference</label>
            <Input id="opmoney-reference" value={reference} onChange={(ev) => setReference(ev.target.value)} />
          </div>
        </div>
      </SheetBody>
      <SheetFooter className="flex-row items-center justify-end">
        <Button type="button" variant="outline" disabled={busy} onClick={close}>Cancel</Button>
        <Button type="button" disabled={busy} className="min-w-[150px]" onClick={() => void submit()}>
          {busy ? w.busy : w.submit}
        </Button>
      </SheetFooter>
      {confirm.dialog}
    </>
  );
}

export const MONEY_BUTTON_WORDS = { receive: WORDS.receive.verb, pay: WORDS.pay.verb } as const;
