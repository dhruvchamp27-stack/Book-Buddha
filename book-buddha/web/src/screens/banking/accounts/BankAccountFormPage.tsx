import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState, type ReactElement } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { toast } from "sonner";
import { AmountBox, checkAmount } from "@/components/ui/amount-box";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { useLeaveGuard } from "@/components/ui/leave-guard";
import { Select } from "@/components/ui/select";
import { StickyActionBar } from "@/components/ui/sticky-action-bar";
import { FOCUS_RING, useCurrentBusiness } from "../../../app/BusinessSwitcher.js";
import { formatRupees } from "../../../lib/format.js";
import { ApiError } from "../../../lib/api.js";
import {
  createBankAccount,
  setBankAccountActive,
  updateBankAccount,
  useBankAccountCards,
  type BankAccountCard,
  type BankKind,
  type CreateBankAccountBody,
  type UpdateBankAccountBody,
} from "./api.js";

const KINDS: { value: BankKind; label: string; hint: string }[] = [
  { value: "CURRENT", label: "Current", hint: "A normal business account. Money you hold with the bank." },
  { value: "SAVINGS", label: "Savings", hint: "A savings account. Money you hold with the bank." },
  { value: "OVERDRAFT", label: "Overdraft", hint: "The bank lets you spend more than you hold, up to a limit. What you use is a loan." },
  { value: "CASH_CREDIT", label: "Cash credit", hint: "A working-capital loan from the bank, up to a limit. What you use is a loan." },
];
const isCredit = (kind: string | null): boolean => kind === "OVERDRAFT" || kind === "CASH_CREDIT";

const LAST4_ERROR = "Enter only the last 4 digits, like 1234. The full number is never stored.";
const IFSC_ERROR = "An IFSC is 4 letters, a zero, then 6 letters or digits, like HDFC0001234.";
const IFSC_PATTERN = /^[A-Z]{4}0[A-Z0-9]{6}$/;

interface Form {
  name: string;
  kind: BankKind;
  bankName: string;
  branch: string;
  last4: string;
  ifsc: string;
  limit: string;
  cash: boolean;
}
type Errors = Record<string, string>;

function refusal(e: unknown): string {
  if (e instanceof ApiError) return e.status >= 500 || e.status === 0 ? "Something went wrong. Your typing is kept. Try again." : e.message;
  return "Something went wrong. Your typing is kept. Try again.";
}

function initialForm(a: BankAccountCard | undefined): Form {
  if (a === undefined) return { name: "", kind: "CURRENT", bankName: "", branch: "", last4: "", ifsc: "", limit: "", cash: true };
  return {
    name: a.name,
    kind: a.kind as BankKind,
    bankName: a.bankName ?? "",
    branch: a.branch ?? "",
    last4: a.accountNumberLast4 ?? "",
    ifsc: a.ifsc ?? "",
    limit: a.sanctionedLimitPaise === null || a.sanctionedLimitPaise === undefined ? "" : formatRupees(a.sanctionedLimitPaise),
    cash: a.partOfCashManagement ?? !isCredit(a.kind),
  };
}

type Checked = { errors: Errors } | { limitPaise: number | null };

/** Light shape checks, the same sentences the server uses; the server stays the judge. */
function check(f: Form): Checked {
  const errors: Errors = {};
  if (f.name.trim() === "") errors["ba-name"] = "Give the account a name, like HDFC Current.";
  const last4 = f.last4.trim();
  if (last4 !== "" && !/^[0-9]{4}$/.test(last4)) errors["ba-last4"] = LAST4_ERROR;
  const ifsc = f.ifsc.trim().toUpperCase();
  if (ifsc !== "" && !IFSC_PATTERN.test(ifsc)) errors["ba-ifsc"] = IFSC_ERROR;
  let limitPaise: number | null = null;
  if (isCredit(f.kind) && f.limit.trim() !== "") {
    const amount = checkAmount(f.limit);
    if ("error" in amount) errors["ba-limit"] = amount.error;
    else limitPaise = amount.paise;
  }
  return Object.keys(errors).length > 0 ? { errors } : { limitPaise };
}

/** An optional text field: the new value, or null to clear, or undefined when nothing changed. */
function textChange(now: string, before: string | null | undefined): string | null | undefined {
  const next = now.trim();
  const was = (before ?? "").trim();
  if (next === was) return undefined;
  return next === "" ? null : next;
}

function createBody(f: Form, limitPaise: number | null): CreateBankAccountBody {
  const body: CreateBankAccountBody = { name: f.name.trim(), kind: f.kind };
  if (f.bankName.trim() !== "") body.bankName = f.bankName.trim();
  if (f.branch.trim() !== "") body.branch = f.branch.trim();
  if (f.last4.trim() !== "") body.accountNumberLast4 = f.last4.trim();
  if (f.ifsc.trim() !== "") body.ifsc = f.ifsc.trim().toUpperCase();
  if (limitPaise !== null) body.sanctionedLimitPaise = limitPaise;
  // The server's own default (cash for a normal account, not for a loan-type one) is left alone unless changed.
  if (f.cash !== !isCredit(f.kind)) body.partOfCashManagement = f.cash;
  return body;
}

function updateBody(f: Form, a: BankAccountCard, limitPaise: number | null): UpdateBankAccountBody {
  const body: UpdateBankAccountBody = {};
  if (f.name.trim() !== a.name) body.name = f.name.trim();
  const bankName = textChange(f.bankName, a.bankName);
  if (bankName !== undefined) body.bankName = bankName;
  const branch = textChange(f.branch, a.branch);
  if (branch !== undefined) body.branch = branch;
  const last4 = textChange(f.last4, a.accountNumberLast4);
  if (last4 !== undefined) body.accountNumberLast4 = last4;
  const ifsc = textChange(f.ifsc.toUpperCase(), a.ifsc);
  if (ifsc !== undefined) body.ifsc = ifsc;
  if (isCredit(a.kind) && limitPaise !== (a.sanctionedLimitPaise ?? null)) body.sanctionedLimitPaise = limitPaise;
  if (f.cash !== (a.partOfCashManagement ?? !isCredit(a.kind))) body.partOfCashManagement = f.cash;
  return body;
}

/** One labelled box with its hint and its error both tied to it for a screen reader. */
function Row(props: {
  id: string;
  label: string;
  hint?: string | undefined;
  error?: string | undefined;
  children: (describedBy: string | undefined) => ReactElement;
}): ReactElement {
  const ids = [props.hint !== undefined ? `${props.id}-hint` : null, props.error !== undefined ? `${props.id}-error` : null].filter((x) => x !== null);
  return (
    <div className="flex min-w-0 flex-col gap-1">
      <label htmlFor={props.id} className="text-small text-text-muted">{props.label}</label>
      {props.children(ids.length > 0 ? ids.join(" ") : undefined)}
      {props.hint !== undefined && <p id={`${props.id}-hint`} className="text-small text-text-muted">{props.hint}</p>}
      {props.error !== undefined && <p id={`${props.id}-error`} className="text-small text-danger">{props.error}</p>}
    </div>
  );
}

/** /banking/accounts/new and /banking/accounts/:code/edit. */
export function BankAccountFormPage(): ReactElement {
  const { code } = useParams();
  const { companyId } = useCurrentBusiness();
  const accounts = useBankAccountCards(companyId);
  if (code === undefined) return <AccountForm key="new" companyId={companyId} account={undefined} />;

  const account = accounts.data?.find((a) => a.code === code);
  if (accounts.isPending) return <p role="status" className="text-body text-text-muted">Loading…</p>;
  if (accounts.data === undefined) {
    return (
      <div role="alert" className="flex max-w-[640px] flex-col gap-ds-3">
        <h1 className="text-h1">Couldn't load this bank account</h1>
        <p className="text-body text-text-muted">Your accounts are safe. Check that the app is still running on this computer, then try again.</p>
        <div><Button type="button" variant="outline" onClick={() => void accounts.refetch()}>Try again</Button></div>
      </div>
    );
  }
  if (account === undefined) {
    return (
      <div className="flex max-w-[640px] flex-col gap-ds-3">
        <h1 className="text-h1">Bank account not found</h1>
        <p className="text-body text-text-muted">There is no bank account with this code in your books.</p>
        <Link to="/banking" className={`w-fit text-body-medium text-primary ${FOCUS_RING}`}>Back to bank accounts</Link>
      </div>
    );
  }
  if (account.isSystem || account.kind === null) {
    return (
      <div className="flex max-w-[640px] flex-col gap-ds-3">
        <h1 className="text-h1">{account.name}</h1>
        <p className="text-body text-text-muted">This is a built-in account that comes with Book Buddha, so it cannot be changed or switched off here. To track a real bank account, add one of your own.</p>
        <Link to="/banking" className={`w-fit text-body-medium text-primary ${FOCUS_RING}`}>Back to bank accounts</Link>
      </div>
    );
  }
  return <AccountForm key={account.code} companyId={companyId} account={account} />;
}

function AccountForm({ companyId, account }: { companyId: string | null; account: BankAccountCard | undefined }): ReactElement {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const editing = account !== undefined;
  const [form, setForm] = useState<Form>(() => initialForm(account));
  const [baseline] = useState(() => JSON.stringify(form));
  const [errors, setErrors] = useState<Errors>({});
  const [top, setTop] = useState<string | undefined>(undefined);
  const [busy, setBusy] = useState(false);
  const [asking, setAsking] = useState(false);
  const [askError, setAskError] = useState<string | undefined>(undefined);
  const [done, setDone] = useState(false);
  const busyRef = useRef(false);

  const dirty = !done && JSON.stringify(form) !== baseline;
  const guard = useLeaveGuard(dirty);
  useEffect(() => {
    if (done) void navigate("/banking", { replace: true });
  }, [done, navigate]);

  const patch = (p: Partial<Form>): void => setForm((f) => ({ ...f, ...p }));
  const credit = isCredit(form.kind);

  async function afterWrite(message: string): Promise<void> {
    await qc.invalidateQueries({ queryKey: ["bank-accounts"] });
    toast.success(message);
    setDone(true);
  }

  async function save(): Promise<void> {
    if (busyRef.current || companyId === null) return;
    setTop(undefined);
    const checked = check(form);
    if ("errors" in checked) {
      setErrors(checked.errors);
      const n = Object.keys(checked.errors).length;
      setTop(`${n === 1 ? "One thing needs" : `${n} things need`} fixing before this can be saved.`);
      document.getElementById(Object.keys(checked.errors)[0]!)?.focus();
      return;
    }
    setErrors({});
    busyRef.current = true;
    setBusy(true);
    try {
      if (account === undefined) {
        await createBankAccount(companyId, createBody(form, checked.limitPaise));
        await afterWrite(`${form.name.trim()} added.`);
      } else {
        const body = updateBody(form, account, checked.limitPaise);
        if (Object.keys(body).length > 0) await updateBankAccount(companyId, account.code, body);
        await afterWrite(Object.keys(body).length > 0 ? `${form.name.trim()} saved.` : "Nothing was changed.");
      }
    } catch (e) {
      setTop(refusal(e));
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }

  async function setActive(active: boolean): Promise<void> {
    if (busyRef.current || companyId === null || account === undefined) return;
    busyRef.current = true;
    setBusy(true);
    setAskError(undefined);
    setTop(undefined);
    try {
      await setBankAccountActive(companyId, account.code, active);
      setAsking(false);
      await afterWrite(active ? `${account.name} is active again.` : `${account.name} deactivated.`);
    } catch (e) {
      if (active) setTop(refusal(e));
      else setAskError(refusal(e));
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }

  const kindHint = KINDS.find((k) => k.value === form.kind)?.hint;
  const kindLabel = KINDS.find((k) => k.value === form.kind)?.label ?? form.kind;
  const describe = (id: string, hasHint: boolean): string | undefined => {
    const ids = [hasHint ? `${id}-hint` : null, errors[id] !== undefined ? `${id}-error` : null].filter((x) => x !== null);
    return ids.length > 0 ? ids.join(" ") : undefined;
  };

  return (
    <form className="flex min-w-0 flex-col gap-ds-6" noValidate onSubmit={(e) => { e.preventDefault(); void save(); }}>
      <div className="flex max-w-[640px] flex-col gap-ds-6">
        <header className="flex flex-col gap-0.5">
          <h1 className="text-h1">{editing ? "Edit bank account" : "Add bank account"}</h1>
          <p className="text-small text-text-muted">
            {editing ? "Change the details of this account. Your entries and balance stay as they are." : "Add an account you keep money in, or borrow from, at a bank."}
          </p>
        </header>

        {editing && !account.active && (
          <p role="status" className="rounded-md border border-border bg-surface-sunken px-ds-4 py-ds-2 text-body">
            This account is switched off, so it is not offered for new entries. Use "Reactivate" below to bring it back.
          </p>
        )}
        {top !== undefined && <p role="alert" className="rounded-md border border-danger bg-danger-tint px-ds-4 py-ds-2 text-body text-danger">{top}</p>}

        <Row id="ba-name" label="Account name" hint="How you will see it in Book Buddha, like HDFC Current." error={errors["ba-name"]}>
          {(d) => <Input id="ba-name" value={form.name} aria-required="true" aria-invalid={errors["ba-name"] !== undefined} aria-describedby={d} onChange={(e) => patch({ name: e.target.value })} />}
        </Row>

        {editing ? (
          <div className="flex flex-col gap-1">
            <span className="text-small text-text-muted">Kind</span>
            <p className="m-0 text-body">{kindLabel}</p>
            <p className="text-small text-text-muted">The kind cannot be changed after the account is created, because it decides how the account sits in your books. To use a different kind, add a new account.</p>
          </div>
        ) : (
          <Row id="ba-kind" label="Kind" hint={kindHint}>
            {(d) => (
              <Select id="ba-kind" value={form.kind} aria-describedby={d} onChange={(e) => { const kind = e.target.value as BankKind; patch({ kind, cash: !isCredit(kind) }); }}>
                {KINDS.map((k) => <option key={k.value} value={k.value}>{k.label}</option>)}
              </Select>
            )}
          </Row>
        )}

        {credit && (
          <div className="w-[240px] max-w-full">
            <AmountBox id="ba-limit" label="Sanctioned limit (₹)" value={form.limit} className="w-[220px]" error={errors["ba-limit"]} onChange={(v) => patch({ limit: v })} />
            <p className="mt-1 text-small text-text-muted">The most the bank allows you to use. Leave blank if you do not know it.</p>
          </div>
        )}

        <Row id="ba-bank" label="Bank name (optional)" hint="Like HDFC Bank.">
          {(d) => <Input id="ba-bank" value={form.bankName} aria-describedby={d} onChange={(e) => patch({ bankName: e.target.value })} />}
        </Row>
        <Row id="ba-branch" label="Branch (optional)">
          {(d) => <Input id="ba-branch" value={form.branch} aria-describedby={d} onChange={(e) => patch({ branch: e.target.value })} />}
        </Row>
        <div className="flex flex-wrap items-start gap-x-ds-4 gap-y-ds-4">
          <div className="w-[240px] max-w-full">
            <Row id="ba-last4" label="Last 4 digits of the account number (optional)" hint="Only the last 4. The full number is never stored." error={errors["ba-last4"]}>
              {(d) => <Input id="ba-last4" inputMode="numeric" maxLength={4} value={form.last4} aria-invalid={errors["ba-last4"] !== undefined} aria-describedby={d} onChange={(e) => patch({ last4: e.target.value })} />}
            </Row>
          </div>
          <div className="w-[240px] max-w-full">
            <Row id="ba-ifsc" label="IFSC (optional)" hint="11 characters, on your cheque book." error={errors["ba-ifsc"]}>
              {(d) => <Input id="ba-ifsc" maxLength={11} autoCapitalize="characters" value={form.ifsc} aria-invalid={errors["ba-ifsc"] !== undefined} aria-describedby={d} onChange={(e) => patch({ ifsc: e.target.value.toUpperCase() })} />}
            </Row>
          </div>
        </div>

        <div className="flex flex-col gap-1">
          <label htmlFor="ba-cash" className="flex min-h-6 items-center gap-ds-2 text-body">
            <Checkbox id="ba-cash" checked={form.cash} aria-describedby={describe("ba-cash", true)} onCheckedChange={(v) => patch({ cash: v === true })} />
            Count this account as cash
          </label>
          <p id="ba-cash-hint" className="text-small text-text-muted">
            Your cash flow statement counts the money here as cash you hold. Turn it off for a loan-type account such as an overdraft, so what you borrow shows as financing.
          </p>
        </div>

        {editing && (
          <section aria-label={account.active ? "Deactivate" : "Reactivate"} className="flex flex-col gap-ds-2 border-t border-border pt-ds-4">
            <h2 className="text-h3">{account.active ? "Deactivate this account" : "Reactivate this account"}</h2>
            <p className="text-small text-text-muted">
              {account.active
                ? "Switch it off when you no longer use it. It stops being offered for new entries and leaves the bank accounts page, but your past entries stay. You can switch it back on any time. Book Buddha refuses while the account still has a balance."
                : "Switch it back on so it is offered for new entries and shows on the bank accounts page again."}
            </p>
            <div>
              {account.active ? (
                <Button type="button" variant="outline" disabled={busy} onClick={() => { setAskError(undefined); setAsking(true); }}>Deactivate</Button>
              ) : (
                <Button type="button" variant="outline" disabled={busy} onClick={() => void setActive(true)}>Reactivate</Button>
              )}
            </div>
          </section>
        )}
      </div>

      <StickyActionBar start={<Button type="button" variant="ghost" onClick={() => void navigate("/banking")}>Cancel</Button>}>
        <Button type="submit" disabled={busy} className="min-w-[150px]">{busy ? "Saving…" : editing ? "Save changes" : "Add account"}</Button>
      </StickyActionBar>

      {editing && (
        <Dialog open={asking} onOpenChange={(o) => { if (!o && !busy) setAsking(false); }}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Deactivate {account.name}?</DialogTitle>
              <DialogDescription>It will stop being offered for new entries and leave the bank accounts page. Past entries stay, and you can reactivate it later.</DialogDescription>
            </DialogHeader>
            {askError !== undefined && <p role="alert" className="text-body text-danger">{askError}</p>}
            <DialogFooter>
              <Button type="button" variant="outline" disabled={busy} onClick={() => setAsking(false)}>Keep it active</Button>
              <Button type="button" disabled={busy} onClick={() => void setActive(false)}>{busy ? "Deactivating…" : "Deactivate"}</Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}
      {guard}
    </form>
  );
}
