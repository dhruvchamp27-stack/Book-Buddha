import { useEffect, useMemo, useRef, useState, type ReactElement } from "react";
import { useNavigate, useSearchParams } from "react-router";
import { AmountBox, checkAmount } from "@/components/ui/amount-box";
import { Button } from "@/components/ui/button";
import { DateInput } from "@/components/ui/date-input";
import { Input } from "@/components/ui/input";
import { useLeaveGuard } from "@/components/ui/leave-guard";
import { MoneyText } from "@/components/ui/money-text";
import { usePostingConfirm } from "@/components/ui/posting-confirm";
import { Select } from "@/components/ui/select";
import { StickyActionBar } from "@/components/ui/sticky-action-bar";
import { Textarea } from "@/components/ui/textarea";
import { useBusinessesQuery, useCurrentBusiness } from "../../../app/BusinessSwitcher.js";
import { formatDateShort } from "../../../lib/date-entry.js";
import { PlusIcon } from "../../../ui/icons.js";
import { useDebounced, usePaymentModes } from "../../invoices/editor/editor-api.js";
import { createVoucher, useLineAccounts, useMoneyAccounts, useRefreshMovements, useToday, useVoucherPreview, type VoucherBody, type VoucherPreviewBody, type VoucherKind } from "./api.js";
import { ConfirmPostDialog, Field, messageFor, MoneyAccountPicker } from "./parts.js";

interface LineForm { key: string; account: string; description: string; amount: string }
interface Form {
  businessId: string;
  date: string;
  moneyAccount: string;
  partyName: string;
  narration: string;
  paymentMode: string;
  paymentReference: string;
  lines: LineForm[];
}
type Errors = Record<string, string>;

let lineCounter = 0;
const newLine = (): LineForm => ({ key: `l${++lineCounter}`, account: "", description: "", amount: "" });

function validate(kind: VoucherKind, f: Form): { body: VoucherBody } | { errors: Errors } {
  const errors: Errors = {};
  if (f.businessId === "") errors["vch-business"] = "Choose a business.";
  if (f.moneyAccount === "") errors["vch-account"] = kind === "RECEIPT" ? "Choose the account the money came into." : "Choose the account the money went out of.";
  if (f.date === "") errors["vch-date"] = "Enter a date like 22/10/25.";
  const lines: VoucherBody["lines"] = [];
  f.lines.forEach((l, i) => {
    const n = i + 1;
    if (l.account === "") errors[`vch-line-${n}-account`] = "Choose an account for this line.";
    const amount = checkAmount(l.amount);
    if ("error" in amount) errors[`vch-line-${n}-amount`] = amount.error;
    if (l.account !== "" && !("error" in amount)) {
      const line: VoucherBody["lines"][number] = { account: l.account, amountPaise: amount.paise };
      if (l.description.trim() !== "") line.description = l.description.trim();
      lines.push(line);
    }
  });
  if (Object.keys(errors).length > 0) return { errors };
  const body: VoucherBody = { kind, businessId: f.businessId, date: f.date, moneyAccount: f.moneyAccount, lines };
  if (f.partyName.trim() !== "") body.partyName = f.partyName.trim();
  if (f.narration.trim() !== "") body.narration = f.narration.trim();
  if (f.paymentMode !== "") body.paymentMode = f.paymentMode;
  if (f.paymentReference.trim() !== "") body.paymentReference = f.paymentReference.trim();
  return { body };
}

/** What the server is asked to add up: only lines with a valid positive amount. null = nothing to ask. */
function previewBody(kind: VoucherKind, f: Form): VoucherPreviewBody | null {
  if (f.businessId === "") return null;
  const lines: VoucherPreviewBody["lines"] = [];
  for (const l of f.lines) {
    const amount = checkAmount(l.amount);
    if ("error" in amount) continue;
    lines.push(l.account !== "" ? { account: l.account, amountPaise: amount.paise } : { amountPaise: amount.paise });
  }
  if (lines.length === 0) return null;
  const body: VoucherPreviewBody = { kind, businessId: f.businessId, lines };
  if (f.moneyAccount !== "") body.moneyAccount = f.moneyAccount;
  return body;
}

/** /banking/vouchers/new?kind=RECEIPT|PAYMENT: a full page, the account and its balance on the left, the total from the server on the right. */
export function VoucherFormPage(): ReactElement {
  const today = useToday();
  const { businessId } = useCurrentBusiness();
  const [params] = useSearchParams();
  const kind: VoucherKind = params.get("kind") === "RECEIPT" ? "RECEIPT" : "PAYMENT";
  if (today.isPending) return <p role="status" className="text-body text-text-muted">Loading…</p>;
  return <VoucherForm key={kind} kind={kind} today={today.data?.today ?? ""} initialBusinessId={businessId ?? ""} />;
}

function VoucherForm({ kind, today, initialBusinessId }: { kind: VoucherKind; today: string; initialBusinessId: string }): ReactElement {
  const navigate = useNavigate();
  const { companyId, businessId: currentBusiness } = useCurrentBusiness();
  const receipt = kind === "RECEIPT";
  const title = receipt ? "Receipt voucher" : "Payment voucher";
  const [form, setForm] = useState<Form>(() => ({
    businessId: initialBusinessId, date: today, moneyAccount: "", partyName: "", narration: "", paymentMode: "", paymentReference: "", lines: [newLine()],
  }));
  const [baseline] = useState(() => JSON.stringify(form));
  const [errors, setErrors] = useState<Errors>({});
  const [top, setTop] = useState<string | undefined>(undefined);
  const [asking, setAsking] = useState<VoucherBody | null>(null);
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
  const lineAccounts = useLineAccounts(companyId).accounts;
  const modes = (usePaymentModes(companyId).data ?? []).filter((m) => m.active || m.code === form.paymentMode);
  const businesses = useBusinessesQuery(companyId).data ?? [];

  const wanted = useMemo(() => previewBody(kind, form), [kind, form]);
  const settled = useDebounced(wanted === null ? null : JSON.stringify(wanted), 300);
  const settledBody = useMemo(() => (settled === null ? null : (JSON.parse(settled) as VoucherPreviewBody)), [settled]);
  const preview = useVoucherPreview(wanted === null ? null : settledBody);
  // The last figure the server gave stays on screen if a later ask is refused (the post itself still checks everything).
  const [lastTotal, setLastTotal] = useState<number | null>(null);
  const gotTotal = preview.data?.totalPaise;
  useEffect(() => {
    if (gotTotal !== undefined) setLastTotal(gotTotal);
  }, [gotTotal]);
  const totalPaise = wanted === null ? null : (gotTotal ?? lastTotal);
  const totalCurrent = wanted !== null && settled === JSON.stringify(wanted) && !preview.isFetching && !preview.isError ? gotTotal : undefined;

  const patch = (p: Partial<Form>): void => setForm((f) => ({ ...f, ...p }));
  const patchLine = (key: string, p: Partial<LineForm>): void => setForm((f) => ({ ...f, lines: f.lines.map((l) => (l.key === key ? { ...l, ...p } : l)) }));
  useEffect(() => {
    if (form.businessId === "" && businesses.length === 1) patch({ businessId: businesses[0]!.id });
  }, [form.businessId, businesses]);

  function review(): void {
    setTop(undefined);
    const v = validate(kind, form);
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

  async function post(body: VoucherBody): Promise<void> {
    if (busyRef.current || postedRef.current) return;
    busyRef.current = true;
    setBusy(true);
    setAsking(null);
    setTop(undefined);
    try {
      const made = await confirm.run((flags) => createVoucher(body, flags));
      if (made === undefined) return; // the person went back from the back-dating question: nothing was posted
      postedRef.current = true;
      await refresh();
      setGoTo({ to: `/banking/vouchers/${encodeURIComponent(made.id)}`, state: { posted: made.number } });
    } catch (e) {
      setTop(messageFor(e));
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }

  const accountLabel = receipt ? "Paid into" : "Paid from";
  const partyLabel = receipt ? "Received from (optional)" : "Paid to (optional)";
  const accountName = accounts.find((a) => a.code === form.moneyAccount)?.name ?? form.moneyAccount;

  return (
    <div className="flex min-w-0 flex-col gap-ds-6" onSubmit={(e) => e.preventDefault()}>
      <header className="flex flex-col gap-0.5">
        <h1 className="text-h1">{title}</h1>
        <p className="text-small text-text-muted">Money in or out that is not on an invoice or bill.</p>
      </header>

      {top !== undefined && <p role="alert" className="rounded-md border border-danger bg-danger-tint px-ds-4 py-ds-2 text-body text-danger">{top}</p>}

      <div className="flex flex-wrap items-start justify-between gap-x-ds-6 gap-y-ds-4">
        <div className="flex min-w-0 flex-col gap-ds-4">
          {currentBusiness === null && businesses.length !== 1 && (
            <Field id="vch-business" label="Business" error={errors["vch-business"]}>
              <Select id="vch-business" value={form.businessId} aria-invalid={errors["vch-business"] !== undefined} onChange={(e) => patch({ businessId: e.target.value })}>
                <option value="">Choose a business</option>
                {businesses.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
              </Select>
            </Field>
          )}
          <MoneyAccountPicker id="vch-account" label={accountLabel} value={form.moneyAccount} accounts={accounts} error={errors["vch-account"]} onChange={(code) => patch({ moneyAccount: code })} />
          <DateInput id="vch-date" label="Date" value={form.date} today={today} error={errors["vch-date"]} onChange={(iso) => patch({ date: iso })} />
        </div>
        <section aria-label="Total" className="flex min-w-[240px] max-w-full flex-col items-end gap-1 rounded-md border border-border bg-surface-sunken p-ds-4 text-right">
          <span className="text-small text-text-muted">Total</span>
          <span className="text-h1" aria-live="polite" aria-atomic="true" data-testid="voucher-total">
            {totalPaise === null ? <span className="text-text-muted">—</span> : <MoneyText paise={totalPaise} withSign />}
          </span>
          <span className="max-w-[240px] text-small text-text-muted">Worked out by Book Buddha</span>
        </section>
      </div>

      <div className="flex flex-wrap items-start gap-x-ds-4 gap-y-ds-4">
        <Field id="vch-party" label={partyLabel} width="w-[300px]">
          <Input id="vch-party" value={form.partyName} onChange={(e) => patch({ partyName: e.target.value })} />
        </Field>
        <Field id="vch-mode" label="Mode (optional)" width="w-[160px]">
          <Select id="vch-mode" value={form.paymentMode} onChange={(e) => patch({ paymentMode: e.target.value })}>
            <option value="">Not stated</option>
            {modes.map((m) => <option key={m.code} value={m.code}>{m.label}</option>)}
          </Select>
        </Field>
        <Field id="vch-reference" label="Reference (optional)" width="w-[200px]">
          <Input id="vch-reference" value={form.paymentReference} onChange={(e) => patch({ paymentReference: e.target.value })} />
        </Field>
      </div>

      <fieldset className="m-0 flex min-w-0 flex-col gap-ds-2 border-0 p-0">
        <legend className="mb-1 text-small text-text-muted">{receipt ? "What the money was for" : "What the money was spent on"}</legend>
        <ul className="m-0 flex list-none flex-col gap-ds-2 p-0">
          {form.lines.map((l, i) => {
            const n = i + 1;
            return (
              <li key={l.key} className="flex flex-wrap items-start gap-ds-2">
                <span aria-hidden="true" className="flex h-9 w-6 items-center text-small text-text-muted">{n}</span>
                <div className="flex w-[260px] min-w-0 flex-col gap-1">
                  <label htmlFor={`vch-line-${n}-account`} className="sr-only">{`Line ${n} account`}</label>
                  <Select
                    id={`vch-line-${n}-account`} value={l.account} aria-invalid={errors[`vch-line-${n}-account`] !== undefined}
                    onChange={(e) => patchLine(l.key, { account: e.target.value })}
                  >
                    <option value="">Choose an account</option>
                    {lineAccounts.map((a) => <option key={a.code} value={a.code}>{a.name}</option>)}
                  </Select>
                  {errors[`vch-line-${n}-account`] !== undefined && <p className="text-small text-danger">{errors[`vch-line-${n}-account`]}</p>}
                </div>
                <div className="flex w-[260px] min-w-0 flex-col gap-1 max-[1200px]:w-[200px]">
                  <label htmlFor={`vch-line-${n}-description`} className="sr-only">{`Line ${n} description`}</label>
                  <Input id={`vch-line-${n}-description`} placeholder="Description (optional)" value={l.description} onChange={(e) => patchLine(l.key, { description: e.target.value })} />
                </div>
                <AmountBox
                  id={`vch-line-${n}-amount`} label={`Line ${n} amount`} hideLabel value={l.amount} className="w-[150px]"
                  error={errors[`vch-line-${n}-amount`]} onChange={(v) => patchLine(l.key, { amount: v })}
                />
                <Button
                  type="button" variant="ghost" disabled={form.lines.length === 1} aria-label={`Remove line ${n}`}
                  onClick={() => setForm((f) => ({ ...f, lines: f.lines.filter((x) => x.key !== l.key) }))}
                >
                  Remove
                </Button>
              </li>
            );
          })}
        </ul>
        <div>
          <Button type="button" variant="outline" size="sm" onClick={() => setForm((f) => ({ ...f, lines: [...f.lines, newLine()] }))}>
            <PlusIcon size={16} />
            Add line
          </Button>
        </div>
      </fieldset>

      <div className="flex max-w-[620px] flex-col gap-1">
        <label htmlFor="vch-memo" className="text-small text-text-muted">Memo (optional)</label>
        <Textarea id="vch-memo" rows={2} value={form.narration} onChange={(e) => patch({ narration: e.target.value })} />
      </div>

      <StickyActionBar start={<Button type="button" variant="ghost" onClick={() => void navigate("/banking/movements")}>Cancel</Button>}>
        <Button type="button" disabled={busy} className="min-w-[150px]" onClick={review}>
          {busy ? "Posting…" : "Save and post"}
        </Button>
      </StickyActionBar>

      <ConfirmPostDialog open={asking !== null} title={`Post this ${title.toLowerCase()}?`} busy={busy} onGoBack={() => setAsking(null)} onPost={() => { if (asking !== null) void post(asking); }}>
        {asking !== null && (
          <>
            <p className="m-0">{receipt ? "Into" : "From"}: {accountName}</p>
            <p className="m-0">Dated: {formatDateShort(asking.date)}</p>
            {totalCurrent !== undefined && <p className="m-0">Total: <MoneyText paise={totalCurrent} withSign /></p>}
            <p className="m-0">{asking.lines.length === 1 ? "1 line" : `${asking.lines.length} lines`}{asking.partyName !== undefined ? ` · ${receipt ? "From" : "To"} ${asking.partyName}` : ""}</p>
          </>
        )}
      </ConfirmPostDialog>
      {guard}
      {confirm.dialog}
    </div>
  );
}
