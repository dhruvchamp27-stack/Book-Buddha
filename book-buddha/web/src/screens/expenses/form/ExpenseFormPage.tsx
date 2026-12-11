import { useEffect, useMemo, useRef, useState, type ReactElement } from "react";
import { useNavigate, useSearchParams } from "react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { AmountBox } from "@/components/ui/amount-box";
import { Button } from "@/components/ui/button";
import { DateInput } from "@/components/ui/date-input";
import { Input } from "@/components/ui/input";
import { useLeaveGuard } from "@/components/ui/leave-guard";
import { usePostingConfirm } from "@/components/ui/posting-confirm";
import { Select } from "@/components/ui/select";
import { StickyActionBar } from "@/components/ui/sticky-action-bar";
import { useBusinessesQuery, useCurrentBusiness } from "../../../app/BusinessSwitcher.js";
import { ApiError, apiGet } from "../../../lib/api.js";
import { useBankAccounts, useDebounced, useProjects, usePaymentModes, type InvoiceTotals } from "../../invoices/editor/editor-api.js";
import { projectKeys } from "../../projects/api.js";
import { createExpense, finalizeExpense, useExpenseCategories, useExpensePreview, useSuppliers } from "../api.js";
import { ProjectPicker } from "../../invoices/editor/ProjectPicker.js";
import { TAX_TYPE_LABELS, type TaxType } from "../../invoices/editor/form-state.js";
import { TotalsPanel } from "../../invoices/editor/TotalsPanel.js";
import { newExpenseForm, previewBody, validate, type Errors, type ExpenseForm } from "./form-state.js";

function messageFor(e: unknown): string {
  if (e instanceof ApiError) return e.status >= 500 || e.status === 0 ? "Something went wrong. Your typing is kept. Try again." : e.message;
  return "Something went wrong. Your typing is kept. Try again.";
}

function Field(props: { id: string; label: string; error?: string | undefined; hint?: string | undefined; width?: string; children: ReactElement }): ReactElement {
  return (
    <div className={`flex flex-col gap-1 ${props.width ?? "w-[200px]"}`}>
      <label htmlFor={props.id} className="text-small text-text-muted">{props.label}</label>
      {props.children}
      {props.hint !== undefined && props.error === undefined && <p id={`${props.id}-hint`} className="text-small text-text-muted">{props.hint}</p>}
      {props.error !== undefined && <p id={`${props.id}-error`} className="text-small text-danger">{props.error}</p>}
    </div>
  );
}

/** /expenses/new: one compact form, one button ("Save and post"). */
export function ExpenseFormPage(): ReactElement {
  const today = useQuery({
    queryKey: ["settings", "today"],
    queryFn: () => apiGet<{ today: string; source: string }>("/settings/today"),
  });
  const { businessId } = useCurrentBusiness();
  if (today.isPending) return <p role="status" className="text-body text-text-muted">Loading…</p>;
  return <ExpenseForm_ today={today.data?.today ?? ""} initialBusinessId={businessId ?? ""} />;
}

function ExpenseForm_({ today, initialBusinessId }: { today: string; initialBusinessId: string }): ReactElement {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [params] = useSearchParams();
  const { companyId, businessId: currentBusiness } = useCurrentBusiness();
  const [form, setForm] = useState<ExpenseForm>(() => ({
    ...newExpenseForm({ businessId: initialBusinessId, today }),
    supplierId: params.get("supplierId") ?? "",
    projectId: params.get("projectId") ?? "",
  }));
  const [baseline] = useState(() => JSON.stringify(form));
  const [errors, setErrors] = useState<Errors>({});
  const [top, setTop] = useState<string | undefined>(undefined);
  const [busy, setBusy] = useState(false);
  const [focusId, setFocusId] = useState<{ id: string } | null>(null);
  const [goTo, setGoTo] = useState<{ to: string; state: Record<string, string> } | null>(null);
  const busyRef = useRef(false);
  // Set once the post has gone through: a late second click (before the page moves on) must do nothing.
  const postedRef = useRef(false);
  // The draft this form made. Set by the first save and reused, so a second click can only post it, never make a second one.
  const target = useRef<{ id?: string; number?: string; clientId: string }>({ clientId: crypto.randomUUID() });
  const [draftMade, setDraftMade] = useState(false);
  const confirm = usePostingConfirm();

  const dirty = goTo === null && JSON.stringify(form) !== baseline;
  const guard = useLeaveGuard(dirty);
  useEffect(() => {
    if (goTo !== null) void navigate(goTo.to, { replace: true, state: goTo.state });
  }, [goTo, navigate]);
  useEffect(() => {
    if (focusId !== null) document.getElementById(focusId.id)?.focus();
  }, [focusId]);

  const suppliers = (useSuppliers(companyId).data ?? []).filter((s) => s.active !== false || s.id === form.supplierId);
  const categories = (useExpenseCategories(companyId).data ?? []).filter((c) => c.active !== false || c.id === form.categoryId);
  const projects = useProjects(companyId).data ?? [];
  const banks = useBankAccounts(companyId).data ?? [];
  const modes = usePaymentModes(companyId).data ?? [];
  const businesses = useBusinessesQuery(companyId).data ?? [];

  const patch = (p: Partial<ExpenseForm>): void => setForm((f) => ({ ...f, ...p }));
  // No business chosen in the top bar: use the only business there is.
  useEffect(() => {
    if (form.businessId === "" && businesses.length === 1) patch({ businessId: businesses[0]!.id });
  }, [form.businessId, businesses]);

  // Totals: the server works them out; here they are only asked for and shown.
  const wanted = useMemo(() => previewBody(form), [form]);
  const settled = useDebounced(wanted, 400);
  const preview = useExpensePreview(settled);
  const previewError = preview.error instanceof ApiError ? preview.error : null;
  const loading = preview.isFetching || settled !== wanted;

  async function submit(): Promise<void> {
    if (busyRef.current || postedRef.current) return;
    busyRef.current = true;
    setBusy(true);
    setTop(undefined);
    try {
      const v = validate(form);
      if ("errors" in v) {
        setErrors(v.errors);
        const n = Object.keys(v.errors).length;
        setTop(`${n === 1 ? "One thing needs" : `${n} things need`} fixing before this can be posted.`);
        setFocusId({ id: Object.keys(v.errors)[0]! });
        return;
      }
      setErrors({});
      if (target.current.id === undefined) {
        try {
          const made = await createExpense({ ...v.body, id: target.current.clientId });
          target.current.id = made.id;
          target.current.number = made.number;
          setDraftMade(true);
        } catch (e) {
          setTop(messageFor(e));
          return;
        }
      }
      const id = target.current.id;
      const number = target.current.number ?? form.number.trim();
      try {
        const done = await confirm.run((flags) => finalizeExpense(id, flags));
        if (done === undefined) {
          setTop(`${number} is saved as a draft but not posted yet. Press Save and post to try again.`);
          return;
        }
      } catch (e) {
        setTop(`${messageFor(e)} ${number} is saved as a draft but not posted. Press Save and post to try again.`);
        return;
      }
      postedRef.current = true;
      void queryClient.invalidateQueries({ queryKey: projectKeys.all });
      setGoTo({ to: `/expenses/${id}`, state: { posted: number } });
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }

  const accounts = banks.filter((b) => b.type === "ASSET" && b.code !== "CASH" && (b.active || b.code === form.moneyAccount));
  const modeList = modes.filter((m) => m.active || m.code === form.paymentMode);
  const supplierRequired = !form.payNow;

  return (
    <div className="flex min-w-0 flex-col gap-ds-6" onSubmit={(e) => e.preventDefault()}>
      <header className="flex flex-col gap-0.5">
        <h1 className="text-h1">New expense</h1>
        <p className="text-small text-text-muted">Not posted yet. Nothing reaches your books until you post it.</p>
      </header>

      {top !== undefined && <p role="alert" className="rounded-md border border-danger bg-danger-tint px-ds-4 py-ds-2 text-body text-danger">{top}</p>}

      <fieldset disabled={draftMade} className="m-0 flex min-w-0 flex-col gap-ds-6 border-0 p-0">
        <legend className="sr-only">Expense details</legend>
        <div className="flex flex-wrap items-start gap-x-ds-4 gap-y-ds-4">
          {currentBusiness === null && businesses.length !== 1 && (
            <Field id="exp-business" label="Business" error={errors["exp-business"]}>
              <Select id="exp-business" value={form.businessId} aria-invalid={errors["exp-business"] !== undefined} onChange={(e) => patch({ businessId: e.target.value })}>
                <option value="">Choose a business</option>
                {businesses.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
              </Select>
            </Field>
          )}
          <Field id="exp-number" label="Expense no." hint="The number on the receipt or your own reference" error={errors["exp-number"]} width="w-[260px]">
            <Input
              id="exp-number" value={form.number} required aria-required={true} aria-invalid={errors["exp-number"] !== undefined}
              aria-describedby={errors["exp-number"] !== undefined ? "exp-number-error" : "exp-number-hint"}
              onChange={(e) => patch({ number: e.target.value })}
            />
          </Field>
          <DateInput id="exp-date" label="Date" value={form.expenseDate} today={today} error={errors["exp-date"]} onChange={(iso) => patch({ expenseDate: iso })} />
          <Field id="exp-description" label="What was it for?" error={errors["exp-description"]} width="w-[320px]">
            <Input
              id="exp-description" value={form.description} required aria-required={true} aria-invalid={errors["exp-description"] !== undefined}
              aria-describedby={errors["exp-description"] !== undefined ? "exp-description-error" : undefined}
              onChange={(e) => patch({ description: e.target.value })}
            />
          </Field>
        </div>

        <div className="flex flex-wrap items-start gap-x-ds-4 gap-y-ds-4">
          <Field id="exp-supplier" label={supplierRequired ? "Supplier (needed when on credit)" : "Supplier (optional)"} error={errors["exp-supplier"]} width="w-[260px]">
            <Select
              id="exp-supplier" value={form.supplierId} aria-invalid={errors["exp-supplier"] !== undefined}
              aria-describedby={errors["exp-supplier"] !== undefined ? "exp-supplier-error" : undefined}
              onChange={(e) => patch({ supplierId: e.target.value })}
            >
              <option value="">{supplierRequired ? "Choose a supplier" : "No supplier"}</option>
              {suppliers.map((s) => <option key={s.id} value={s.id}>{s.name}{s.active === false ? " (inactive)" : ""}</option>)}
            </Select>
          </Field>
          <Field id="exp-category" label="Category (optional)">
            <Select id="exp-category" value={form.categoryId} onChange={(e) => patch({ categoryId: e.target.value })}>
              <option value="">No category</option>
              {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </Select>
          </Field>
          <ProjectPicker id="exp-project" projects={projects} value={form.projectId} onChange={(projectId) => patch({ projectId })} />
        </div>

        <div className="flex flex-wrap items-start gap-x-ds-4 gap-y-ds-4">
          <AmountBox id="exp-amount" label="Amount (₹), before GST" value={form.amount} error={errors["exp-amount"]} className="w-[180px]" onChange={(v) => patch({ amount: v })} />
          <Field id="exp-tax-type" label="GST">
            <Select id="exp-tax-type" value={form.taxType} onChange={(e) => patch({ taxType: e.target.value as TaxType })}>
              {TAX_TYPE_LABELS.map(([k, label]) => <option key={k} value={k}>{label}</option>)}
            </Select>
          </Field>
          {form.taxType !== "NONE" && (
            <Field id="exp-rate" label="GST %" error={errors["exp-rate"]} width="w-[110px]">
              <Input
                id="exp-rate" inputMode="decimal" className="text-right tabular-nums" value={form.rate}
                aria-invalid={errors["exp-rate"] !== undefined} aria-describedby={errors["exp-rate"] !== undefined ? "exp-rate-error" : undefined}
                onChange={(e) => patch({ rate: e.target.value })}
              />
            </Field>
          )}
        </div>

        <div className="grid items-start gap-ds-6 lg:grid-cols-[minmax(0,2fr)_minmax(280px,1fr)]">
          <fieldset className="m-0 flex min-w-0 flex-col gap-ds-2 border-0 p-0">
            <legend className="mb-1 text-small text-text-muted">Payment</legend>
            <div className="flex gap-ds-4">
              <label className="flex items-center gap-2 text-body">
                <input type="radio" name="exp-payment" value="now" checked={form.payNow} onChange={() => patch({ payNow: true })} />
                Paid now
              </label>
              <label className="flex items-center gap-2 text-body">
                <input type="radio" name="exp-payment" value="credit" checked={!form.payNow} onChange={() => patch({ payNow: false })} />
                On credit
              </label>
            </div>
            {form.payNow ? (
              <div className="flex flex-wrap items-start gap-ds-3">
                <Field id="exp-pay-account" label="Paid from">
                  <Select id="exp-pay-account" value={form.moneyAccount} onChange={(e) => patch({ moneyAccount: e.target.value })}>
                    <option value="CASH">Cash</option>
                    {accounts.map((b) => <option key={b.code} value={b.code}>{b.name}</option>)}
                  </Select>
                </Field>
                <Field id="exp-pay-mode" label="Mode" width="w-[160px]">
                  <Select id="exp-pay-mode" value={form.paymentMode} onChange={(e) => patch({ paymentMode: e.target.value })}>
                    <option value="">Not stated</option>
                    {modeList.map((m) => <option key={m.code} value={m.code}>{m.label}</option>)}
                  </Select>
                </Field>
                <Field id="exp-pay-reference" label="Reference" error={errors["exp-reference"]}>
                  <Input
                    id="exp-pay-reference" value={form.paymentReference} aria-invalid={errors["exp-reference"] !== undefined}
                    onChange={(e) => patch({ paymentReference: e.target.value })}
                  />
                </Field>
              </div>
            ) : (
              <p className="m-0 text-small text-text-muted">It will show as owed to the supplier until you pay it.</p>
            )}
          </fieldset>
          <ExpenseTotals preview={preview.data} wanted={settled !== null} loading={loading} error={previewError} />
        </div>
      </fieldset>

      <StickyActionBar start={<Button type="button" variant="ghost" onClick={() => void navigate("/expenses")}>Cancel</Button>}>
        <Button type="button" disabled={busy} className="min-w-[150px]" onClick={() => void submit()}>
          {busy ? "Posting…" : "Save and post"}
        </Button>
      </StickyActionBar>
      {guard}
      {confirm.dialog}
    </div>
  );
}

/** The server's totals; when there are none yet, one plain sentence in the same box. */
function ExpenseTotals(props: {
  preview: InvoiceTotals | undefined;
  wanted: boolean;
  loading: boolean;
  error: ApiError | null;
}): ReactElement {
  const { preview, error } = props;
  if (error?.status === 404 || (preview === undefined && error?.status === 0)) return <Note>Figures appear after posting.</Note>;
  if (preview === undefined && error === null) return <Note>{props.wanted ? "Working out the figures…" : "Enter the amount to see the totals."}</Note>;
  return <TotalsPanel totals={preview} loading={props.loading} state={error !== null ? "error" : "ok"} message={error?.message} />;
}

function Note({ children }: { children: string }): ReactElement {
  return (
    <section aria-label="Totals" className="flex min-w-[280px] flex-col gap-ds-2 rounded-md border border-border bg-surface-sunken p-ds-4">
      <p role="status" className="m-0 text-small text-text-muted">{children}</p>
    </section>
  );
}
