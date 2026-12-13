import { useQuery } from "@tanstack/react-query";
import { useEffect, useMemo, useRef, useState, type ReactElement } from "react";
import { useNavigate, useSearchParams } from "react-router";
import { AmountBox } from "@/components/ui/amount-box";
import { Button } from "@/components/ui/button";
import { DateInput } from "@/components/ui/date-input";
import { Input } from "@/components/ui/input";
import { useLeaveGuard } from "@/components/ui/leave-guard";
import { usePostingConfirm } from "@/components/ui/posting-confirm";
import { Select } from "@/components/ui/select";
import { DocumentStatusChip } from "@/components/ui/status-chip";
import { StickyActionBar } from "@/components/ui/sticky-action-bar";
import { Textarea } from "@/components/ui/textarea";
import { useBusinessesQuery, useCurrentBusiness } from "../../../app/BusinessSwitcher.js";
import { ApiError, apiGet } from "../../../lib/api.js";
import { useBankAccounts, useDebounced, useProjects, useItemOptions, usePaymentModes } from "../../invoices/editor/editor-api.js";
import { ProjectPicker } from "../../invoices/editor/ProjectPicker.js";
import { TAX_TYPE_LABELS, type LineState, type TaxType } from "../../invoices/editor/form-state.js";
import { LineItemsGrid } from "../../invoices/editor/LineItemsGrid.js";
import { PartyPicker } from "../../invoices/editor/PartyPicker.js";
import { PaymentBlock } from "../../invoices/editor/PaymentBlock.js";
import { TotalsPanel } from "../../invoices/editor/TotalsPanel.js";
import { useSuppliers } from "../../suppliers/api.js";
import { finalizeBill, refreshAfterBillChange } from "../api.js";
import { createBill, useBillPreview } from "./editor-api.js";
import { blankLine, newBillForm, previewBody, unreadableRate, validate, type BillForm, type Errors } from "./form-state.js";
import { useQueryClient } from "@tanstack/react-query";

function messageFor(e: unknown): string {
  if (e instanceof ApiError) return e.status >= 500 || e.status === 0 ? "Something went wrong. Your typing is kept. Try again." : e.message;
  return "Something went wrong. Your typing is kept. Try again.";
}

function Field(props: { id: string; label: string; required?: boolean; error?: string | undefined; hint?: string | undefined; width?: string; children: ReactElement }): ReactElement {
  return (
    <div className={`flex flex-col gap-1 ${props.width ?? "w-[200px]"}`}>
      <label htmlFor={props.id} className="text-small text-text-muted">
        {props.label}
        {props.required === true && <span aria-hidden="true" className="text-danger"> *</span>}
      </label>
      {props.children}
      {props.hint !== undefined && props.error === undefined && <p id={`${props.id}-hint`} className="text-small text-text-muted">{props.hint}</p>}
      {props.error !== undefined && <p id={`${props.id}-error`} className="text-small text-danger">{props.error}</p>}
    </div>
  );
}

/** /bills/new: one form, one button ("Save and post"). Every total is the server's. */
export function BillEditorPage(): ReactElement {
  const today = useQuery({
    queryKey: ["settings", "today"],
    queryFn: () => apiGet<{ today: string; source: string }>("/settings/today"),
  });
  const { businessId } = useCurrentBusiness();
  if (today.isPending) return <p role="status" className="text-body text-text-muted">Loading…</p>;
  return <BillEditor today={today.data?.today ?? ""} initialBusinessId={businessId ?? ""} />;
}

function BillEditor({ today, initialBusinessId }: { today: string; initialBusinessId: string }): ReactElement {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [params] = useSearchParams();
  const { companyId, businessId: currentBusiness } = useCurrentBusiness();
  const [form, setForm] = useState<BillForm>(() =>
    newBillForm({ businessId: initialBusinessId, today, supplierId: params.get("supplierId") ?? "", projectId: params.get("projectId") ?? "" }),
  );
  const [baseline, setBaseline] = useState(() => JSON.stringify(form));
  const [errors, setErrors] = useState<Errors>({});
  const [top, setTop] = useState<string | undefined>(undefined);
  const [taxNote, setTaxNote] = useState(false);
  const [busy, setBusy] = useState(false);
  const [focusId, setFocusId] = useState<{ id: string } | null>(null);
  const [goTo, setGoTo] = useState<{ to: string; state: Record<string, string> } | null>(null);
  const busyRef = useRef(false);
  // Set once the post has gone through: a late second click (before the page moves on) must do nothing.
  const postedRef = useRef(false);
  // The draft this form made. Set by the first save and reused, so a retry can only post it, never make a second bill.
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

  const suppliers = useSuppliers(companyId).data ?? [];
  const projects = useProjects(companyId).data ?? [];
  const items = useItemOptions(companyId).data ?? [];
  const banks = useBankAccounts(companyId).data ?? [];
  const modes = usePaymentModes(companyId).data ?? [];
  const businesses = useBusinessesQuery(companyId).data ?? [];

  const patch = (p: Partial<BillForm>): void => setForm((f) => ({ ...f, ...p }));
  const patchLine = (key: string, p: Partial<LineState>): void =>
    setForm((f) => ({ ...f, lines: f.lines.map((l) => (l.key === key ? { ...l, ...p } : l)) }));
  useEffect(() => {
    // The only business is filled in for the user once it loads: that is a default, not a change they made.
    if (form.businessId === "" && businesses.length === 1) {
      const only = businesses[0]!.id;
      if (JSON.stringify(form) === baseline) setBaseline(JSON.stringify({ ...form, businessId: only }));
      patch({ businessId: only });
    }
  }, [form, baseline, businesses]);

  function addLine(): void {
    const line = blankLine();
    setForm((f) => ({ ...f, lines: [...f.lines, line] }));
    setFocusId({ id: `line-${line.key}-item` });
  }

  // Totals: the server works them out; here they are only asked for and shown.
  const wanted = useMemo(() => previewBody(form), [form]);
  const settled = useDebounced(wanted, 400);
  const preview = useBillPreview(settled?.body ?? null);
  const lastGood = useRef<{ keys: string[]; amounts: number[] } | null>(null);
  if (preview.data?.lines !== undefined && !preview.isPlaceholderData && settled !== null) {
    lastGood.current = { keys: settled.keys, amounts: preview.data.lines.map((l) => l.amountPaise) };
  }
  const amounts = new Map<string, number>();
  lastGood.current?.keys.forEach((k, i) => {
    const a = lastGood.current?.amounts[i];
    if (a !== undefined) amounts.set(k, a);
  });
  const previewError = preview.error instanceof ApiError ? preview.error : null;
  // A rate the screen cannot even read is never sent, so say so here rather than showing the idle text.
  const unreadable = settled === null ? unreadableRate(form) : undefined;
  const totalsState =
    previewError?.status === 404 ? "unavailable" : previewError !== null ? "error" : unreadable !== undefined ? "error" : settled === null ? "idle" : "ok";
  const totalsMessage = previewError !== null ? previewError.message : unreadable;
  const loading = preview.isFetching || settled !== wanted;

  async function submit(): Promise<void> {
    if (busyRef.current || postedRef.current) return;
    busyRef.current = true;
    setBusy(true);
    setTop(undefined);
    try {
      if (target.current.id === undefined) {
        const v = validate(form);
        if ("errors" in v) {
          setErrors(v.errors);
          const n = Object.keys(v.errors).length;
          setTop(`${n === 1 ? "One thing needs" : `${n} things need`} fixing before this can be posted.`);
          setFocusId({ id: Object.keys(v.errors)[0]! });
          return;
        }
        setErrors({});
        try {
          const made = await createBill({ ...v.body, id: target.current.clientId });
          target.current.id = made.id;
          target.current.number = made.number;
          setDraftMade(true);
          void refreshAfterBillChange(queryClient, made.id);
        } catch (e) {
          setTop(messageFor(e)); // the server's own words for a 400
          return;
        }
      }
      const id = target.current.id;
      const number = target.current.number ?? form.number.trim();
      try {
        const done = await confirm.run((flags) => finalizeBill(id, flags));
        if (done === undefined) {
          setTop(`${number} is saved as a draft but not posted yet. Press Save and post to try again.`);
          return;
        }
      } catch (e) {
        setTop(`${messageFor(e)} ${number} is saved as a draft but not posted. Press Save and post to try again.`);
        return;
      }
      postedRef.current = true;
      void refreshAfterBillChange(queryClient, id);
      setGoTo({ to: `/bills/${id}`, state: { posted: number } });
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }

  return (
    <div className="flex min-w-0 flex-col gap-ds-6" onSubmit={(e) => e.preventDefault()}>
      <header className="flex flex-wrap items-center justify-between gap-ds-3">
        <div className="flex flex-col gap-0.5">
          <h1 className="text-h1">New bill</h1>
        </div>
        <div className="flex items-center gap-ds-2">
          <DocumentStatusChip status="DRAFT" />
          <span className="text-small text-text-muted">Not posted yet</span>
        </div>
      </header>

      {top !== undefined && <p role="alert" className="rounded-md border border-danger bg-danger-tint px-ds-4 py-ds-2 text-body text-danger">{top}</p>}

      <fieldset disabled={draftMade} className="m-0 flex min-w-0 flex-col gap-ds-6 border-0 p-0">
        <legend className="sr-only">Bill details</legend>
        <div className="flex flex-wrap items-start gap-x-ds-4 gap-y-ds-4">
          {currentBusiness === null && businesses.length !== 1 && (
            <div className="flex min-w-[200px] flex-col gap-1">
              <label htmlFor="bill-business" className="text-small text-text-muted">Business</label>
              <Select id="bill-business" value={form.businessId} aria-invalid={errors["bill-business"] !== undefined} onChange={(e) => patch({ businessId: e.target.value })}>
                <option value="">Choose a business</option>
                {businesses.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
              </Select>
              {errors["bill-business"] !== undefined && <p className="text-small text-danger">{errors["bill-business"]}</p>}
            </div>
          )}
          <PartyPicker id="bill-supplier" noun="supplier" customers={suppliers} value={form.supplierId} error={errors["bill-supplier"]} onChange={(id) => patch({ supplierId: id })} />
          <Field id="bill-number" label="Bill no." required hint="Your own number for this bill" error={errors["bill-number"]} width="w-[220px]">
            <Input
              id="bill-number" value={form.number} required aria-required={true} aria-invalid={errors["bill-number"] !== undefined}
              aria-describedby={errors["bill-number"] !== undefined ? "bill-number-error" : "bill-number-hint"}
              onChange={(e) => patch({ number: e.target.value })}
            />
          </Field>
          <Field id="bill-supplier-invoice" label="Supplier's invoice no." hint="The number on the supplier's paper" width="w-[220px]">
            <Input
              id="bill-supplier-invoice" value={form.supplierInvoiceNumber} aria-describedby="bill-supplier-invoice-hint"
              onChange={(e) => patch({ supplierInvoiceNumber: e.target.value })}
            />
          </Field>
          <DateInput id="bill-date" label="Bill date" value={form.billDate} today={today} required error={errors["bill-date"]} onChange={(iso) => patch({ billDate: iso })} />
          <DateInput
            id="bill-due" label="Due date" value={form.dueDate} today={today} min={form.billDate || undefined}
            error={errors["bill-due"]} onChange={(iso) => iso !== form.dueDate && patch({ dueDate: iso })}
          />
          <ProjectPicker id="bill-project" projects={projects} value={form.projectId} onChange={(projectId) => patch({ projectId })} />
          <div className="flex w-[200px] flex-col gap-1">
            <label htmlFor="bill-tax-type" className="text-small text-text-muted">GST</label>
            <Select id="bill-tax-type" value={form.taxType} onChange={(e) => {
              const taxType = e.target.value as TaxType;
              setTaxNote(false);
              // A GST type with no rate would be refused ("requires a positive tax rate"), so start at 18.
              patch(taxType !== "NONE" && form.docRate.trim() === "" ? { taxType, docRate: "18" } : { taxType });
            }}>
              {TAX_TYPE_LABELS.map(([k, label]) => <option key={k} value={k}>{label}</option>)}
            </Select>
            {taxNote && <p className="text-small text-text-muted">Tax type set from the item's GST rate. Change it if the supplier is in another state.</p>}
          </div>
          {form.taxType !== "NONE" && (
            <Field id="bill-tax-rate" label="Default GST %" error={errors["bill-tax-rate"]} width="w-[130px]">
              <Input
                id="bill-tax-rate" inputMode="decimal" className="text-right tabular-nums" value={form.docRate}
                aria-invalid={errors["bill-tax-rate"] !== undefined} aria-describedby={errors["bill-tax-rate"] !== undefined ? "bill-tax-rate-error" : undefined}
                onChange={(e) => patch({ docRate: e.target.value })}
              />
            </Field>
          )}
        </div>

        <LineItemsGrid
          lines={form.lines} items={items} errors={errors} amounts={amounts} dimmed={loading}
          caption="Bill lines" rateFor={(item) => item.costPricePaise ?? null}
          onChange={patchLine} onAdd={addLine}
          onItemPicked={(item) => {
            const rate = item.defaultTaxRateBasisPoints ?? 0;
            if (form.taxType === "NONE" && rate > 0) {
              patch(form.docRate.trim() === "" ? { taxType: "CGST_SGST", docRate: String(rate / 100) } : { taxType: "CGST_SGST" });
              setTaxNote(true);
            }
          }}
          onRemove={(key) => setForm((f) => ({ ...f, lines: f.lines.filter((l) => l.key !== key) }))}
        />

        <div className="grid items-start gap-ds-6 lg:grid-cols-[minmax(0,2fr)_minmax(280px,1fr)]">
          <div className="flex flex-col gap-ds-4">
            <div className="flex flex-col gap-1">
              <label htmlFor="bill-notes" className="text-small text-text-muted">Notes</label>
              <Textarea id="bill-notes" rows={3} value={form.notes} onChange={(e) => patch({ notes: e.target.value })} />
            </div>
            <div className="flex flex-wrap gap-ds-4">
              <AmountBox id="bill-discount" label="Bill discount (₹)" value={form.discount} error={errors["bill-discount"]} onChange={(v) => patch({ discount: v })} />
              <AmountBox id="bill-extra" label="Extra charge (₹)" value={form.extra} error={errors["bill-extra"]} onChange={(v) => patch({ extra: v })} />
              <AmountBox id="bill-round-off" label="Round off (₹)" value={form.roundOff} error={errors["bill-round-off"]} onChange={(v) => patch({ roundOff: v })} />
            </div>
            <PaymentBlock form={form} patch={patch} banks={banks} modes={modes} error={errors["inv-pay-reference"]} />
          </div>
          <TotalsPanel
            totals={preview.data} loading={loading} state={totalsState} message={totalsMessage}
            idleText="Choose a supplier and fill in a line to see the totals."
          />
        </div>
      </fieldset>

      <StickyActionBar start={<Button type="button" variant="ghost" onClick={() => void navigate("/bills")}>Cancel</Button>}>
        <Button type="button" disabled={busy} className="min-w-[150px]" onClick={() => void submit()}>
          {busy ? "Posting…" : "Save and post"}
        </Button>
      </StickyActionBar>
      {guard}
      {confirm.dialog}
    </div>
  );
}
