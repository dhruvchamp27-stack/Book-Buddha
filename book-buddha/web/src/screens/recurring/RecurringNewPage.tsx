import { useEffect, useMemo, useRef, useState, type ReactElement } from "react";
import { useNavigate } from "react-router";
import { AmountBox } from "@/components/ui/amount-box";
import { Button } from "@/components/ui/button";
import { DateInput } from "@/components/ui/date-input";
import { Input } from "@/components/ui/input";
import { useLeaveGuard } from "@/components/ui/leave-guard";
import { Select } from "@/components/ui/select";
import { StickyActionBar } from "@/components/ui/sticky-action-bar";
import { Textarea } from "@/components/ui/textarea";
import { useBusinessesQuery, useCurrentBusiness } from "../../app/BusinessSwitcher.js";
import { ApiError } from "../../lib/api.js";
import { formatDateShort } from "../../lib/date-entry.js";
import { useAppToday } from "../invoices/api.js";
import { useCustomers, useDebounced, useProjects, useItemOptions, useTotalsPreview } from "../invoices/editor/editor-api.js";
import { ProjectPicker } from "../invoices/editor/ProjectPicker.js";
import {
  blankLine, newForm, previewBody, TAX_TYPE_LABELS, validate, type Errors, type FormState, type LineState, type TaxType, type TermsKey,
} from "../invoices/editor/form-state.js";
import { LineItemsGrid } from "../invoices/editor/LineItemsGrid.js";
import { PartyPicker } from "../invoices/editor/PartyPicker.js";
import { TermsSelect } from "../invoices/editor/TermsSelect.js";
import { TotalsPanel } from "../invoices/editor/TotalsPanel.js";
import {
  nextRunDates, scheduleSentence, unitToFrequency, UNITS, useCreateTemplate, type TemplateBody, type Unit,
} from "./api.js";
import { messageOf } from "./RecurringListPage.js";

interface Schedule {
  every: string;
  unit: Unit;
  start: string;
  end: string;
}

function Form({ today }: { today: string }): ReactElement {
  const navigate = useNavigate();
  const { companyId, businessId: currentBusiness } = useCurrentBusiness();
  const [form, setForm] = useState<FormState>(() => newForm({ businessId: currentBusiness ?? "", today }));
  const [sched, setSched] = useState<Schedule>({ every: "1", unit: "MONTH", start: today, end: "" });
  const [errors, setErrors] = useState<Errors>({});
  const [top, setTop] = useState<string | undefined>(undefined);
  const [saved, setSaved] = useState<string | null>(null);
  const [baseline] = useState(() => JSON.stringify({ form, sched }));
  const clientId = useRef(crypto.randomUUID());
  const busyRef = useRef(false);
  const create = useCreateTemplate();

  const customers = useCustomers(companyId).data ?? [];
  const projects = useProjects(companyId).data ?? [];
  const items = useItemOptions(companyId).data ?? [];
  const businesses = useBusinessesQuery(companyId).data ?? [];

  const dirty = saved === null && JSON.stringify({ form, sched }) !== baseline;
  const guard = useLeaveGuard(dirty);
  useEffect(() => {
    if (saved !== null) void navigate(`/recurring/${saved}`, { replace: true });
  }, [saved, navigate]);

  useEffect(() => {
    if (form.businessId === "" && businesses.length === 1) setForm((f) => ({ ...f, businessId: businesses[0]!.id }));
  }, [form.businessId, businesses]);

  const patch = (p: Partial<FormState>): void => setForm((f) => ({ ...f, ...p }));
  const patchLine = (key: string, p: Partial<LineState>): void =>
    setForm((f) => ({ ...f, lines: f.lines.map((l) => (l.key === key ? { ...l, ...p } : l)) }));
  const project = projects.find((x) => x.id === form.projectId);
  function pickProject(projectId: string): void {
    const f = projects.find((x) => x.id === projectId);
    if (f === undefined) patch({ projectId: "", buyerName: "", buyerContact: "" });
    else patch({ projectId, customerId: f.customerId });
  }

  // Totals come from the server's invoice preview; nothing is added up here.
  const wanted = useMemo(() => previewBody(form, { status: "DRAFT", withPayment: true }), [form]);
  const settled = useDebounced(wanted, 400);
  const preview = useTotalsPreview(settled?.body ?? null);
  const previewError = preview.error instanceof ApiError ? preview.error : null;
  const totalsState = previewError?.status === 404 ? "unavailable" : previewError !== null ? "error" : settled === null ? "idle" : "ok";
  const amounts = new Map<string, number>();
  if (preview.data?.lines !== undefined && settled !== null) {
    settled.keys.forEach((k, i) => {
      const a = preview.data?.lines?.[i]?.amountPaise;
      if (a !== undefined) amounts.set(k, a);
    });
  }
  const loading = preview.isFetching || settled !== wanted;

  const everyNum = /^\d+$/.test(sched.every.trim()) ? Number(sched.every) : 0;
  const scheduleOk = everyNum >= 1 && sched.start !== "";
  const freq = unitToFrequency(sched.unit);
  const sentence = scheduleOk ? scheduleSentence(freq, everyNum, sched.start, sched.end) : undefined;
  const upcoming = scheduleOk ? nextRunDates(sched.start, freq, everyNum, sched.start, sched.end || undefined) : [];

  function submit(): void {
    if (busyRef.current) return;
    setTop(undefined);
    const v = validate({ ...form, invoiceDate: sched.start, dueDate: "" }, { status: "DRAFT", withPayment: true });
    const errs: Errors = "errors" in v ? { ...v.errors } : {};
    if (everyNum < 1) errs["rec-every"] = "Enter a whole number, 1 or more.";
    if (sched.start === "") errs["rec-start"] = "Enter the start date.";
    if (sched.end !== "" && sched.start !== "" && sched.end < sched.start) errs["rec-end"] = "The end date cannot be before the start date.";
    if (Object.keys(errs).length > 0 || "errors" in v) {
      // Put the screen's own order: first problem found is focused.
      setErrors(errs);
      const n = Object.keys(errs).length;
      setTop(`${n === 1 ? "One thing needs" : `${n} things need`} fixing before this can be saved.`);
      const first = Object.keys(errs)[0];
      if (first !== undefined) document.getElementById(first)?.focus();
      return;
    }
    if (!("body" in v)) return;
    setErrors({});
    const b = v.body;
    const body: TemplateBody = {
      id: clientId.current,
      businessId: b.businessId,
      customerId: b.customerId,
      paymentAccount: b.paymentAccount,
      discountPaise: b.discountPaise,
      extraChargePaise: b.extraChargePaise,
      taxType: b.taxType,
      taxRateBasisPoints: b.taxRateBasisPoints,
      frequency: freq,
      intervalCount: everyNum,
      startDate: sched.start,
      lines: b.lines,
    };
    if (b.projectId !== undefined) body.projectId = b.projectId;
    if (b.buyerName !== undefined) body.buyerName = b.buyerName;
    if (b.buyerContact !== undefined) body.buyerContact = b.buyerContact;
    if (b.notes !== undefined) body.notes = b.notes;
    if (b.paymentTerms !== undefined && form.terms !== "CUSTOM") body.paymentTerms = b.paymentTerms;
    if (sched.end !== "") body.endDate = sched.end;
    busyRef.current = true;
    create.mutate(body, {
      onSuccess: (t) => setSaved(t.id),
      onError: (e) => {
        busyRef.current = false;
        setTop(messageOf(e));
      },
    });
  }

  return (
    <div className="flex min-w-0 flex-col gap-ds-6" onSubmit={(e) => e.preventDefault()}>
      <header className="flex flex-col gap-0.5">
        <h1 className="text-h1">New recurring template</h1>
        <p className="text-small text-text-muted">Invoices made this way are drafts. You issue them.</p>
      </header>
      {top !== undefined && <p role="alert" className="rounded-md border border-danger bg-danger-tint px-ds-4 py-ds-2 text-body text-danger">{top}</p>}

      <div className="flex flex-wrap items-start gap-x-ds-4 gap-y-ds-4">
        {currentBusiness === null && businesses.length !== 1 && (
          <div className="flex min-w-[200px] flex-col gap-1">
            <label htmlFor="inv-business" className="text-small text-text-muted">Business</label>
            <Select id="inv-business" value={form.businessId} aria-invalid={errors["inv-business"] !== undefined} onChange={(e) => patch({ businessId: e.target.value })}>
              <option value="">Choose a business</option>
              {businesses.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
            </Select>
            {errors["inv-business"] !== undefined && <p className="text-small text-danger">{errors["inv-business"]}</p>}
          </div>
        )}
        <ProjectPicker id="inv-project" projects={projects} value={form.projectId} onChange={pickProject} />
        <PartyPicker
          id="inv-customer" customers={customers} value={form.customerId} disabled={project !== undefined} allowNew
          error={errors["inv-customer"]} note={project !== undefined ? "Project invoices go to the project's customer" : undefined}
          onChange={(id) => patch({ customerId: id })}
        />
        <TermsSelect id="rec-terms" value={form.terms} onChange={(k: TermsKey) => patch({ terms: k })} />
        <div className="flex w-[200px] flex-col gap-1">
          <label htmlFor="inv-tax-type" className="text-small text-text-muted">GST</label>
          <Select id="inv-tax-type" value={form.taxType} onChange={(e) => patch({ taxType: e.target.value as TaxType })}>
            {TAX_TYPE_LABELS.map(([k, label]) => <option key={k} value={k}>{label}</option>)}
          </Select>
        </div>
        {form.taxType !== "NONE" && (
          <div className="flex w-[130px] flex-col gap-1">
            <label htmlFor="inv-tax-rate" className="text-small text-text-muted">Default GST %</label>
            <Input id="inv-tax-rate" inputMode="decimal" className="text-right tabular-nums" value={form.docRate}
              aria-invalid={errors["inv-tax-rate"] !== undefined} onChange={(e) => patch({ docRate: e.target.value })} />
            {errors["inv-tax-rate"] !== undefined && <p className="text-small text-danger">{errors["inv-tax-rate"]}</p>}
          </div>
        )}
      </div>
      {project !== undefined && (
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

      <LineItemsGrid
        lines={form.lines} items={items} errors={errors} amounts={amounts} dimmed={loading} allowNewItem
        onChange={patchLine}
        onAdd={() => setForm((f) => ({ ...f, lines: [...f.lines, blankLine()] }))}
        onItemPicked={(item) => {
          if (form.taxType === "NONE" && (item.defaultTaxRateBasisPoints ?? 0) > 0) patch({ taxType: "CGST_SGST" });
        }}
        onRemove={(key) => setForm((f) => ({ ...f, lines: f.lines.filter((l) => l.key !== key) }))}
      />

      <section aria-label="Schedule" className="flex flex-col gap-ds-3 rounded-md border border-border p-ds-4">
        <h2 className="text-h2">Schedule</h2>
        <div className="flex flex-wrap items-end gap-x-ds-4 gap-y-ds-3">
          <div className="flex w-[90px] flex-col gap-1">
            <label htmlFor="rec-every" className="text-small text-text-muted">Every</label>
            <Input id="rec-every" inputMode="numeric" className="text-right tabular-nums" value={sched.every}
              aria-invalid={errors["rec-every"] !== undefined} onChange={(e) => setSched((s) => ({ ...s, every: e.target.value }))} />
            {errors["rec-every"] !== undefined && <p className="text-small text-danger">{errors["rec-every"]}</p>}
          </div>
          <div className="flex w-[140px] flex-col gap-1">
            <label htmlFor="rec-unit" className="text-small text-text-muted">Unit</label>
            <Select id="rec-unit" value={sched.unit} onChange={(e) => setSched((s) => ({ ...s, unit: e.target.value as Unit }))}>
              {UNITS.map(([u, word]) => <option key={u} value={u}>{word}{everyNum === 1 ? "" : "s"}</option>)}
            </Select>
          </div>
          <Button type="button" variant="outline" onClick={() => setSched((s) => ({ ...s, every: "6", unit: "MONTH" }))}>Every 6 months</Button>
          <DateInput id="rec-start" label="Start date" required value={sched.start} today={today} error={errors["rec-start"]}
            onChange={(iso) => setSched((s) => ({ ...s, start: iso }))} />
          <DateInput id="rec-end" label="End date (optional)" value={sched.end} today={today} min={sched.start || undefined} error={errors["rec-end"]}
            onChange={(iso) => setSched((s) => ({ ...s, end: iso }))} />
        </div>
        {sentence !== undefined && (
          <p role="status" className="text-body">
            {sentence}
            {upcoming.length > 0 && ` Next: ${upcoming.map(formatDateShort).join(", ")}.`}
            {upcoming.length === 0 && " No run falls before the end date."}
          </p>
        )}
      </section>

      <div className="grid items-start gap-ds-6 lg:grid-cols-[minmax(0,2fr)_minmax(280px,1fr)]">
        <div className="flex flex-col gap-ds-4">
          <div className="flex flex-col gap-1">
            <label htmlFor="inv-notes" className="text-small text-text-muted">Notes (printed on each invoice)</label>
            <Textarea id="inv-notes" rows={3} value={form.notes} onChange={(e) => patch({ notes: e.target.value })} />
          </div>
          <div className="flex flex-wrap gap-ds-4">
            <AmountBox id="inv-discount" label="Discount (₹)" value={form.discount} error={errors["inv-discount"]} onChange={(v) => patch({ discount: v })} />
            <AmountBox id="inv-extra" label="Extra charge (₹)" value={form.extra} error={errors["inv-extra"]} onChange={(v) => patch({ extra: v })} />
          </div>
          <fieldset className="flex flex-col gap-ds-2">
            <legend className="mb-1 text-small text-text-muted">Payment on each invoice</legend>
            <div className="flex gap-ds-4">
              <label className="flex items-center gap-2 text-body">
                <input type="radio" name="rec-payment" checked={!form.payNow} onChange={() => patch({ payNow: false })} />
                On credit
              </label>
              <label className="flex items-center gap-2 text-body">
                <input type="radio" name="rec-payment" checked={form.payNow} onChange={() => patch({ payNow: true })} />
                Paid now
              </label>
            </div>
            {form.payNow && <p className="text-small text-text-muted">Each invoice is recorded as paid in cash when you issue it.</p>}
          </fieldset>
        </div>
        <TotalsPanel totals={preview.data} loading={loading} state={totalsState} message={previewError?.message} />
      </div>

      <StickyActionBar start={<Button type="button" variant="ghost" onClick={() => void navigate("/recurring")}>Cancel</Button>}>
        <Button type="button" disabled={create.isPending} className="min-w-[150px]" onClick={submit}>
          {create.isPending ? "Saving…" : "Save template"}
        </Button>
      </StickyActionBar>
      {guard}
    </div>
  );
}

/** /recurring/new */
export function RecurringNewPage(): ReactElement {
  const today = useAppToday();
  if (today === undefined) return <p role="status" className="text-body text-text-muted">Loading…</p>;
  return <Form today={today} />;
}

