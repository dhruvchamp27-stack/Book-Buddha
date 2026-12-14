import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useRef, useState, type ReactElement } from "react";
import { useNavigate, useSearchParams } from "react-router";
import { Button } from "@/components/ui/button";
import { AmountBox } from "@/components/ui/amount-box";
import { DateInput } from "@/components/ui/date-input";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { usePostingConfirm } from "@/components/ui/posting-confirm";
import { useLeaveGuard } from "@/components/ui/leave-guard";
import { StickyActionBar } from "@/components/ui/sticky-action-bar";
import { DocumentStatusChip } from "@/components/ui/status-chip";
import { useBusinessesQuery, useCurrentBusiness } from "../../../app/BusinessSwitcher.js";
import { ApiError } from "../../../lib/api.js";
import {
  useBankAccounts, useCustomers, useDebounced, useProjects, useItemOptions, usePaymentModes, useTotalsPreview,
} from "./editor-api.js";
import { ProjectPicker } from "./ProjectPicker.js";
import { blankLine, previewBody, TAX_TYPE_LABELS, dueFor, type Errors, type FormState, type LineState, type TaxType, type TermsKey } from "./form-state.js";
import { LineItemsGrid } from "./LineItemsGrid.js";
import { PartyPicker } from "./PartyPicker.js";
import { projectKeys } from "../../projects/api.js";
import { PaymentBlock } from "./PaymentBlock.js";
import { SettlementSection } from "./SettlementSection.js";
import { newSettlementRow, useSubscriptionLines, type SettlementRow } from "./settlements.js";
import { SubscriptionLinesGrid } from "./SubscriptionLinesGrid.js";
import { SubscriptionPeriod } from "./SubscriptionPeriod.js";
import { useSubscriptionPrefill } from "./subscription-prefill.js";
import { submitDocument, type Outcome, type Target } from "./submit.js";
import { TermsSelect } from "./TermsSelect.js";
import { TotalsPanel } from "./TotalsPanel.js";

export type EditorMode = "invoice" | "quotation";

export function EditorForm(props: {
  mode: EditorMode;
  initial: FormState;
  today: string;
  /** Set when the record already exists. */
  existing?: { id: string; number: string } | undefined;
  note?: string | undefined;
  startError?: string | undefined;
}): ReactElement {
  const { mode, today } = props;
  const quotation = mode === "quotation";
  const listPath = quotation ? "/quotations" : "/invoices";
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [params] = useSearchParams();
  const { companyId, businessId: currentBusiness } = useCurrentBusiness();
  const [form, setForm] = useState<FormState>(props.initial);
  const [baseline, setBaseline] = useState(() => JSON.stringify(props.initial));
  const [errors, setErrors] = useState<Errors>({});
  const [top, setTop] = useState<string | undefined>(props.startError);
  const [note, setNote] = useState<string | undefined>(props.note);
  const [taxNote, setTaxNote] = useState(false);
  const [busy, setBusy] = useState<"draft" | "issue" | null>(null);
  const [focusId, setFocusId] = useState<{ id: string } | null>(null);
  const [goTo, setGoTo] = useState<{ to: string; state?: Record<string, string>; replace?: boolean } | null>(null);
  const busyRef = useRef(false);
  const target = useRef<Target>({ id: props.existing?.id, number: props.existing?.number, clientId: crypto.randomUUID() });
  const confirm = usePostingConfirm();

  const dirty = goTo === null && JSON.stringify(form) !== baseline;
  const guard = useLeaveGuard(dirty);
  useEffect(() => {
    if (goTo !== null) void navigate(goTo.to, { replace: goTo.replace === true, ...(goTo.state ? { state: goTo.state } : {}) });
  }, [goTo, navigate]);
  useEffect(() => {
    if (focusId !== null) document.getElementById(focusId.id)?.focus();
  }, [focusId]);

  const customers = useCustomers(companyId).data ?? [];
  const projects = useProjects(companyId).data ?? [];
  const items = useItemOptions(companyId).data ?? [];
  const banks = useBankAccounts(companyId).data ?? [];
  const modes = usePaymentModes(companyId).data ?? [];
  const businesses = useBusinessesQuery(companyId).data ?? [];

  // Balance rows belong to one customer and one business: a different one starts them afresh.
  const patch = (p: Partial<FormState>): void =>
    setForm((f) => ({ ...f, ...p, ...((p.customerId !== undefined && p.customerId !== f.customerId) || (p.businessId !== undefined && p.businessId !== f.businessId) ? { settlements: [] } : {}) }));
  const patchSettlement = (key: string, p: Partial<SettlementRow>): void =>
    setForm((f) => ({ ...f, settlements: f.settlements.map((r) => (r.key === key ? { ...r, ...p } : r)) }));
  const subscriptionLines = useSubscriptionLines(quotation ? "" : form.customerId, form.businessId);
  // An invoice never settles its own subscription lines (the server refuses them).
  const settleOptions = (subscriptionLines.data ?? []).filter((o) => o.invoiceId !== props.existing?.id);
  const patchLine = (key: string, p: Partial<LineState>): void =>
    setForm((f) => ({ ...f, lines: f.lines.map((l) => (l.key === key ? { ...l, ...p } : l)) }));

  // New form, no current business chosen in the top bar: use the only business there is.
  useEffect(() => {
    if (form.businessId === "" && businesses.length === 1) patch({ businessId: businesses[0]!.id });
  }, [form.businessId, businesses]);

  const project = projects.find((x) => x.id === form.projectId);
  function pickProject(projectId: string): void {
    const f = projects.find((x) => x.id === projectId);
    if (f === undefined) patch({ projectId: "", buyerName: "", buyerContact: "" });
    else patch({ projectId, customerId: f.customerId });
  }
  // ?projectId= prefill, once the projects are known.
  const prefilled = useRef(false);
  useEffect(() => {
    const id = params.get("projectId");
    if (prefilled.current || id === null || props.existing !== undefined || projects.length === 0) return;
    prefilled.current = true;
    pickProject(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [projects]);

  useSubscriptionPrefill(form, patchLine);
  const subscription = form.subscription;
  function toggleSubscription(on: boolean): void {
    // A subscription invoice carries no tax, discount or extra charge.
    // Switching on clears Rate and Issues on lines that already have an item, so the server's defaults refill them
    // (a normal line's selling price must never go out as a subscription rate). Switching off resets Qty and Rate.
    setForm((f) => ({
      ...f,
      subscription: on,
      ...(on ? { taxType: "NONE" as const, docRate: "", discount: "", extra: "" } : {}),
      lines: f.lines.map((l) => (on
        ? (l.itemId === "" ? l : { ...l, rate: "", issues: "", issuesRequired: false })
        : { ...l, quantity: "1", rate: "" })),
    }));
    setTaxNote(false);
  }

  function setTerms(key: TermsKey): void {
    const due = dueFor(key, form.invoiceDate);
    patch(due === null ? { terms: key } : { terms: key, dueDate: due });
  }
  function setInvoiceDate(iso: string): void {
    const due = iso === "" ? null : dueFor(form.terms, iso);
    patch(due === null ? { invoiceDate: iso } : { invoiceDate: iso, dueDate: due });
  }
  function addLine(): void {
    const line = blankLine();
    setForm((f) => ({ ...f, lines: [...f.lines, line] }));
    setFocusId({ id: `line-${line.key}-item` });
  }

  // Totals: the server works them out; here they are only asked for and shown.
  const wanted = useMemo(() => previewBody(form, { status: quotation ? "QUOTATION" : "DRAFT", withPayment: !quotation }), [form, quotation]);
  const settled = useDebounced(wanted, 400);
  const preview = useTotalsPreview(settled?.body ?? null);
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
  const totalsState = previewError?.status === 404 ? "unavailable" : previewError !== null ? "error" : settled === null ? "idle" : "ok";
  const loading = preview.isFetching || settled !== wanted;

  async function submit(kind: "draft" | "issue"): Promise<void> {
    if (busyRef.current) return;
    busyRef.current = true;
    setBusy(kind);
    setTop(undefined);
    setNote(undefined);
    let out: Outcome;
    try {
      out = await submitDocument({ form, mode, kind, target: target.current, confirmRun: confirm.run });
    } finally {
      busyRef.current = false;
      setBusy(null);
    }
    if (out.kind === "invalid") {
      setErrors(out.errors);
      const first = Object.keys(out.errors)[0];
      const n = Object.keys(out.errors).length;
      setTop(`${n === 1 ? "One thing needs" : `${n} things need`} fixing before this can be saved.`);
      if (first !== undefined) setFocusId({ id: first });
      return;
    }
    setErrors({});
    if (out.kind === "failed") return setTop(out.message);
    setBaseline(JSON.stringify(form));
    void queryClient.invalidateQueries({ queryKey: projectKeys.all });
    if (out.kind === "issued") return setGoTo({ to: `/invoices/${out.id}`, state: { issued: out.number }, replace: true });
    if (quotation) {
      // The list shows this quotation's new figures; stay here so the person can keep editing or go and convert it.
      void queryClient.invalidateQueries({ queryKey: ["invoices"] });
      if (out.created) return setGoTo({ to: `/quotations/${out.id}/edit`, state: { savedNumber: out.number }, replace: true });
      setNote(`Quotation saved as ${out.number}.`);
      return;
    }
    const state: Record<string, string> = out.number !== "" ? { savedNumber: out.number } : {};
    if (out.kind === "not-issued") {
      if (out.message !== undefined) state["error"] = out.message;
      if (out.created) return setGoTo({ to: `/invoices/${out.id}/edit`, state, replace: true });
      if (out.message !== undefined) setTop(out.message);
      setNote(`Draft saved${out.number ? ` as ${out.number}` : ""}. It has not been issued.`);
      return;
    }
    if (out.created) return setGoTo({ to: `/invoices/${out.id}/edit`, state, replace: true });
    setNote("Draft saved.");
  }

  const number = target.current.number;
  const lockedToProject = project !== undefined;
  const title = quotation ? (props.existing ? "Edit quotation" : "New quotation") : props.existing ? "Edit invoice" : "New invoice";
  return (
    <div className="flex min-w-0 flex-col gap-ds-6" onSubmit={(e) => e.preventDefault()}>
      <header
        data-slot="document-band"
        className={`flex flex-wrap items-center justify-between gap-ds-3 ${quotation ? "rounded-md border-l-4 border-primary bg-primary-tint px-ds-4 py-ds-3" : ""}`}
      >
        <div className="flex flex-col gap-0.5">
          <h1 className="text-h1">{title}</h1>
          <p className="text-small text-text-muted">{number ? `Number: ${number}` : "Number: given when you first save"}</p>
        </div>
        <div className="flex items-center gap-ds-2">
          {quotation && <span className="text-caption font-semibold tracking-wide text-primary">QUOTATION</span>}
          {!quotation && <DocumentStatusChip status="DRAFT" />}
          <span className="text-small text-text-muted">{quotation ? "Not posted to your books" : "Not posted yet"}</span>
        </div>
      </header>

      {note !== undefined && <p role="status" className="rounded-md border border-border bg-surface-sunken px-ds-4 py-ds-2 text-body">{note}</p>}
      {top !== undefined && <p role="alert" className="rounded-md border border-danger bg-danger-tint px-ds-4 py-ds-2 text-body text-danger">{top}</p>}

      <div className="flex flex-wrap items-start gap-x-ds-4 gap-y-ds-4">
        {props.existing === undefined && currentBusiness === null && businesses.length !== 1 && (
          <div className="flex min-w-[200px] flex-col gap-1">
            <label htmlFor="inv-business" className="text-small text-text-muted">Business</label>
            <Select id="inv-business" value={form.businessId} aria-invalid={errors["inv-business"] !== undefined} onChange={(e) => patch({ businessId: e.target.value })}>
              <option value="">Choose a business</option>
              {businesses.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
            </Select>
            {errors["inv-business"] !== undefined && <p className="text-small text-danger">{errors["inv-business"]}</p>}
          </div>
        )}
        {!quotation && <ProjectPicker id="inv-project" projects={projects} value={form.projectId} onChange={pickProject} />}
        <PartyPicker
          id="inv-customer" customers={customers} value={form.customerId} disabled={lockedToProject} allowNew
          error={errors["inv-customer"]} note={lockedToProject ? "Project invoices go to the project's customer" : undefined}
          onChange={(id) => patch({ customerId: id })}
        />
        <DateInput id="inv-date" label={quotation ? "Quotation date" : "Invoice date"} value={form.invoiceDate} today={today} onChange={setInvoiceDate} />
        <TermsSelect id="inv-terms" value={form.terms} onChange={setTerms} />
        <DateInput
          id="inv-due" label="Due date" value={form.dueDate} today={today} min={form.invoiceDate || undefined}
          error={errors["inv-due"]} onChange={(iso) => iso !== form.dueDate && patch({ dueDate: iso, terms: "CUSTOM" })}
        />
 {!subscription && (
        <div className="flex w-[200px] flex-col gap-1">
          <label htmlFor="inv-tax-type" className="text-small text-text-muted">GST</label>
          <Select id="inv-tax-type" value={form.taxType} onChange={(e) => { setTaxNote(false); patch({ taxType: e.target.value as TaxType }); }}>
            {TAX_TYPE_LABELS.map(([k, label]) => <option key={k} value={k}>{label}</option>)}
          </Select>
          {taxNote && <p className="text-small text-text-muted">Tax type set from the item's GST rate. Change it if the customer is in another state.</p>}
        </div>
        )}
        {!subscription && form.taxType !== "NONE" && (
          <div className="flex w-[130px] flex-col gap-1">
            <label htmlFor="inv-tax-rate" className="text-small text-text-muted">Default GST %</label>
            <Input id="inv-tax-rate" inputMode="decimal" className="text-right tabular-nums" value={form.docRate}
              aria-invalid={errors["inv-tax-rate"] !== undefined} aria-describedby={errors["inv-tax-rate"] !== undefined ? "inv-tax-rate-error" : undefined}
              onChange={(e) => patch({ docRate: e.target.value })} />
            {errors["inv-tax-rate"] !== undefined && <p id="inv-tax-rate-error" className="text-small text-danger">{errors["inv-tax-rate"]}</p>}
          </div>
        )}
      </div>
      <SubscriptionPeriod
        on={subscription} from={form.subFrom} to={form.subTo} today={today} errors={errors}
        onToggle={toggleSubscription} onFrom={(iso) => patch({ subFrom: iso })} onTo={(iso) => patch({ subTo: iso })}
      />
      {lockedToProject && (
        <div className="flex flex-wrap gap-ds-4">
          <div className="flex w-[240px] flex-col gap-1">
            <label htmlFor="inv-buyer-name" className="text-small text-text-muted">Buyer name</label>
            <Input id="inv-buyer-name" value={form.buyerName} onChange={(e) => patch({ buyerName: e.target.value })} />
          </div>
          <div className="flex w-[200px] flex-col gap-1">
            <label htmlFor="inv-buyer-contact" className="text-small text-text-muted">Buyer contact</label>
            <Input id="inv-buyer-contact" value={form.buyerContact} onChange={(e) => patch({ buyerContact: e.target.value })} />
          </div>
        </div>
      )}

      {subscription ? (
        <SubscriptionLinesGrid
          lines={form.lines} items={items} errors={errors} amounts={amounts} dimmed={loading}
          onChange={patchLine} onAdd={addLine}
          onRemove={(key) => setForm((f) => ({ ...f, lines: f.lines.filter((l) => l.key !== key) }))}
        />
      ) : (
      <LineItemsGrid
        lines={form.lines} items={items} errors={errors} amounts={amounts} dimmed={loading} allowNewItem
        onChange={patchLine} onAdd={addLine}
        onItemPicked={(item) => {
          const rate = item.defaultTaxRateBasisPoints ?? 0;
          if (form.taxType === "NONE" && rate > 0) {
            patch({ taxType: "CGST_SGST" });
            setTaxNote(true);
          }
        }}
        onRemove={(key) => setForm((f) => ({ ...f, lines: f.lines.filter((l) => l.key !== key) }))}
      />
      )}

      {!quotation && form.customerId !== "" && (
        <SettlementSection
          mode="invoice" rows={form.settlements} options={settleOptions} loaded={subscriptionLines.isSuccess}
          customerName={customers.find((c) => c.id === form.customerId)?.name ?? "—"} errors={errors}
          onAdd={() => setForm((f) => ({ ...f, settlements: [...f.settlements, newSettlementRow()] }))}
          onChange={patchSettlement}
          onRemove={(key) => setForm((f) => ({ ...f, settlements: f.settlements.filter((r) => r.key !== key) }))}
        />
      )}

      <div className="grid items-start gap-ds-6 lg:grid-cols-[minmax(0,2fr)_minmax(280px,1fr)]">
        <div className="flex flex-col gap-ds-4">
          <div className="flex flex-col gap-1">
            <label htmlFor="inv-notes" className="text-small text-text-muted">Notes (printed on the {quotation ? "quotation" : "invoice"})</label>
            <Textarea id="inv-notes" rows={3} value={form.notes} onChange={(e) => patch({ notes: e.target.value })} />
          </div>
          {!subscription && (
            <div className="flex flex-wrap gap-ds-4">
              <AmountBox id="inv-discount" label="Discount (₹)" value={form.discount} error={errors["inv-discount"]} onChange={(v) => patch({ discount: v })} />
              <AmountBox id="inv-extra" label="Extra charge (₹)" value={form.extra} error={errors["inv-extra"]} onChange={(v) => patch({ extra: v })} />
            </div>
          )}
          {!quotation && <PaymentBlock form={form} patch={patch} banks={banks} modes={modes} error={errors["inv-pay-reference"]} />}
        </div>
        <TotalsPanel
          totals={preview.data} loading={loading} state={totalsState} hideRoundOff={subscription}
          {...(subscription ? { idleText: "Choose a customer, the period and a magazine to see the total." } : {})}
          message={previewError?.message}
        />
      </div>

      <StickyActionBar start={<Button type="button" variant="ghost" onClick={() => void navigate(listPath)}>Cancel</Button>}>
        {quotation ? (
          <Button type="button" disabled={busy !== null} className="min-w-[150px]" onClick={() => void submit("draft")}>
            {busy === "draft" ? "Saving…" : "Save quotation"}
          </Button>
        ) : (
          <>
            <Button type="button" variant="secondary" disabled={busy !== null} className="min-w-[120px]" onClick={() => void submit("draft")}>
              {busy === "draft" ? "Saving…" : "Save draft"}
            </Button>
            <Button type="button" disabled={busy !== null} className="min-w-[140px]" onClick={() => void submit("issue")}>
              {busy === "issue" ? "Issuing…" : "Issue invoice"}
            </Button>
          </>
        )}
      </StickyActionBar>
      {guard}
      {confirm.dialog}
    </div>
  );
}
