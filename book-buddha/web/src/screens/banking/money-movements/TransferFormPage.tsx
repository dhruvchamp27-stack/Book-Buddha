import { useEffect, useRef, useState, type ReactElement } from "react";
import { useNavigate } from "react-router";
import { AmountBox, checkAmount } from "@/components/ui/amount-box";
import { Button } from "@/components/ui/button";
import { DateInput } from "@/components/ui/date-input";
import { Input } from "@/components/ui/input";
import { useLeaveGuard } from "@/components/ui/leave-guard";
import { usePostingConfirm } from "@/components/ui/posting-confirm";
import { Select } from "@/components/ui/select";
import { StickyActionBar } from "@/components/ui/sticky-action-bar";
import { Textarea } from "@/components/ui/textarea";
import { useBusinessesQuery, useCurrentBusiness } from "../../../app/BusinessSwitcher.js";
import { formatDateShort } from "../../../lib/date-entry.js";
import { formatRupees } from "../../../lib/format.js";
import { usePaymentModes } from "../../invoices/editor/editor-api.js";
import { createTransfer, useMoneyAccounts, useRefreshMovements, useToday, type TransferBody } from "./api.js";
import { ConfirmPostDialog, Field, messageFor, MoneyAccountPicker } from "./parts.js";

interface Form {
  businessId: string;
  date: string;
  fromAccount: string;
  toAccount: string;
  amount: string;
  memo: string;
  paymentMode: string;
  paymentReference: string;
}
type Errors = Record<string, string>;

export const SAME_ACCOUNT = "Choose two different accounts. Money cannot be moved from an account to itself.";

function validate(f: Form): { body: TransferBody } | { errors: Errors } {
  const errors: Errors = {};
  if (f.businessId === "") errors["trf-business"] = "Choose a business.";
  if (f.fromAccount === "") errors["trf-from"] = "Choose the account the money leaves.";
  if (f.toAccount === "") errors["trf-to"] = "Choose the account the money goes to.";
  if (f.fromAccount !== "" && f.fromAccount === f.toAccount) errors["trf-to"] = SAME_ACCOUNT;
  const amount = checkAmount(f.amount);
  if ("error" in amount) errors["trf-amount"] = amount.error;
  if (f.date === "") errors["trf-date"] = "Enter a date like 22/10/25.";
  if (Object.keys(errors).length > 0 || "error" in amount) return { errors };
  const body: TransferBody = { businessId: f.businessId, date: f.date, fromAccount: f.fromAccount, toAccount: f.toAccount, amountPaise: amount.paise };
  if (f.memo.trim() !== "") body.memo = f.memo.trim();
  if (f.paymentMode !== "") body.paymentMode = f.paymentMode;
  if (f.paymentReference.trim() !== "") body.paymentReference = f.paymentReference.trim();
  return { body };
}

/** /banking/transfers/new: From account → To account, amount, date, memo. */
export function TransferFormPage(): ReactElement {
  const today = useToday();
  const { businessId } = useCurrentBusiness();
  if (today.isPending) return <p role="status" className="text-body text-text-muted">Loading…</p>;
  return <TransferForm today={today.data?.today ?? ""} initialBusinessId={businessId ?? ""} />;
}

function TransferForm({ today, initialBusinessId }: { today: string; initialBusinessId: string }): ReactElement {
  const navigate = useNavigate();
  const { companyId, businessId: currentBusiness } = useCurrentBusiness();
  const [form, setForm] = useState<Form>(() => ({
    businessId: initialBusinessId, date: today, fromAccount: "", toAccount: "", amount: "", memo: "", paymentMode: "", paymentReference: "",
  }));
  const [baseline] = useState(() => JSON.stringify(form));
  const [errors, setErrors] = useState<Errors>({});
  const [top, setTop] = useState<string | undefined>(undefined);
  const [asking, setAsking] = useState<TransferBody | null>(null);
  const [busy, setBusy] = useState(false);
  const [goTo, setGoTo] = useState<{ to: string; state: Record<string, string> } | null>(null);
  const busyRef = useRef(false);
  const postedRef = useRef(false);
  const confirm = usePostingConfirm();
  const refresh = useRefreshMovements();

  const dirty = goTo === null && JSON.stringify(form) !== baseline;
  const guard = useLeaveGuard(dirty);
  useEffect(() => {
    if (goTo !== null) void navigate(goTo.to, { replace: true, state: goTo.state });
  }, [goTo, navigate]);

  const accounts = useMoneyAccounts(companyId).data ?? [];
  const modes = (usePaymentModes(companyId).data ?? []).filter((m) => m.active || m.code === form.paymentMode);
  const businesses = useBusinessesQuery(companyId).data ?? [];

  const patch = (p: Partial<Form>): void => setForm((f) => ({ ...f, ...p }));
  useEffect(() => {
    if (form.businessId === "" && businesses.length === 1) patch({ businessId: businesses[0]!.id });
  }, [form.businessId, businesses]);

  // The sentence shows as soon as both are the same, not only on save.
  const same = form.fromAccount !== "" && form.fromAccount === form.toAccount;
  const toError = same ? SAME_ACCOUNT : errors["trf-to"];

  function review(): void {
    setTop(undefined);
    const v = validate(form);
    if ("errors" in v) {
      setErrors(v.errors);
      const n = Object.keys(v.errors).length;
      setTop(`${n === 1 ? "One thing needs" : `${n} things need`} fixing before this can be posted.`);
      document.getElementById(Object.keys(v.errors)[0]!)?.focus();
      return;
    }
    setErrors({});
    setAsking(v.body);
  }

  async function post(body: TransferBody): Promise<void> {
    if (busyRef.current || postedRef.current) return;
    busyRef.current = true;
    setBusy(true);
    setAsking(null);
    setTop(undefined);
    try {
      const made = await confirm.run((flags) => createTransfer(body, flags));
      if (made === undefined) return;
      postedRef.current = true;
      await refresh();
      setGoTo({ to: `/banking/transfers/${encodeURIComponent(made.id)}`, state: { posted: made.number } });
    } catch (e) {
      setTop(messageFor(e));
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }

  const nameOf = (code: string): string => accounts.find((a) => a.code === code)?.name ?? code;

  return (
    <div className="flex min-w-0 flex-col gap-ds-6" onSubmit={(e) => e.preventDefault()}>
      <header className="flex flex-col gap-0.5">
        <h1 className="text-h1">Transfer</h1>
        <p className="text-small text-text-muted">Move money between your own bank and cash accounts. It does not change your profit.</p>
      </header>

      {top !== undefined && <p role="alert" className="rounded-md border border-danger bg-danger-tint px-ds-4 py-ds-2 text-body text-danger">{top}</p>}

      <div className="flex flex-wrap items-start justify-between gap-x-ds-6 gap-y-ds-4">
        <div className="flex min-w-0 flex-col gap-ds-4">
          {currentBusiness === null && businesses.length !== 1 && (
            <Field id="trf-business" label="Business" error={errors["trf-business"]}>
              <Select id="trf-business" value={form.businessId} aria-invalid={errors["trf-business"] !== undefined} onChange={(e) => patch({ businessId: e.target.value })}>
                <option value="">Choose a business</option>
                {businesses.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
              </Select>
            </Field>
          )}
          <MoneyAccountPicker id="trf-from" label="From account" value={form.fromAccount} accounts={accounts} error={errors["trf-from"]} onChange={(code) => patch({ fromAccount: code })} />
          <MoneyAccountPicker id="trf-to" label="To account" value={form.toAccount} accounts={accounts} error={toError} onChange={(code) => patch({ toAccount: code })} />
          <DateInput id="trf-date" label="Date" value={form.date} today={today} error={errors["trf-date"]} onChange={(iso) => patch({ date: iso })} />
        </div>
        <section aria-label="Amount" className="flex min-w-[240px] max-w-full flex-col items-end gap-1 rounded-md border border-border bg-surface-sunken p-ds-4">
          <AmountBox id="trf-amount" label="Amount to move (₹)" value={form.amount} className="w-[220px]" error={errors["trf-amount"]} onChange={(v) => patch({ amount: v })} />
        </section>
      </div>

      <div className="flex flex-wrap items-start gap-x-ds-4 gap-y-ds-4">
        <Field id="trf-mode" label="Mode (optional)" width="w-[160px]">
          <Select id="trf-mode" value={form.paymentMode} onChange={(e) => patch({ paymentMode: e.target.value })}>
            <option value="">Not stated</option>
            {modes.map((m) => <option key={m.code} value={m.code}>{m.label}</option>)}
          </Select>
        </Field>
        <Field id="trf-reference" label="Reference (optional)" width="w-[200px]">
          <Input id="trf-reference" value={form.paymentReference} onChange={(e) => patch({ paymentReference: e.target.value })} />
        </Field>
      </div>

      <div className="flex max-w-[620px] flex-col gap-1">
        <label htmlFor="trf-memo" className="text-small text-text-muted">Memo (optional)</label>
        <Textarea id="trf-memo" rows={2} value={form.memo} onChange={(e) => patch({ memo: e.target.value })} />
      </div>

      <StickyActionBar start={<Button type="button" variant="ghost" onClick={() => void navigate("/banking/movements?tab=transfers")}>Cancel</Button>}>
        <Button type="button" disabled={busy || same} className="min-w-[150px]" onClick={review}>
          {busy ? "Posting…" : "Save and post"}
        </Button>
      </StickyActionBar>

      <ConfirmPostDialog open={asking !== null} title="Post this transfer?" busy={busy} onGoBack={() => setAsking(null)} onPost={() => { if (asking !== null) void post(asking); }}>
        {asking !== null && (
          <>
            <p className="m-0">From {nameOf(asking.fromAccount)} to {nameOf(asking.toAccount)}</p>
            <p className="m-0">Amount: ₹ {formatRupees(asking.amountPaise)} (as you typed it)</p>
            <p className="m-0">Dated: {formatDateShort(asking.date)}</p>
          </>
        )}
      </ConfirmPostDialog>
      {guard}
      {confirm.dialog}
    </div>
  );
}
