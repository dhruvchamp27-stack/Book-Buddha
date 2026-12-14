import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useRef, useState, type ReactElement } from "react";
import { Link, Navigate, useNavigate, useParams, useSearchParams } from "react-router";
import { Button } from "@/components/ui/button";
import { DateInput } from "@/components/ui/date-input";
import { useLeaveGuard } from "@/components/ui/leave-guard";
import { usePostingConfirm } from "@/components/ui/posting-confirm";
import { Select } from "@/components/ui/select";
import { StickyActionBar } from "@/components/ui/sticky-action-bar";
import { Textarea } from "@/components/ui/textarea";
import { useCurrentBusiness } from "../../app/BusinessSwitcher.js";
import { useAppToday } from "../invoices/api.js";
import { useCustomers } from "../invoices/editor/editor-api.js";
import { PartyPicker } from "../invoices/editor/PartyPicker.js";
import {
  createChallan,
  finalizeChallan,
  plainError,
  refreshChallans,
  updateChallan,
  useChallan,
  useChallanInvoice,
  useDelivery,
  useOpenSubscriptionLines,
  type Challan,
  type ChallanBody,
  type DeliveryLine,
} from "./api.js";

const TH = "h-9 border-b border-border px-ds-2 text-left text-caption font-semibold text-text-muted";
const TD = "h-9 border-b border-border px-ds-2 text-body";

function Message(props: { children: string }): ReactElement {
  return (
    <div className="flex flex-col items-start gap-ds-3">
      <p role="status" className="m-0 rounded-md border border-border bg-surface-sunken px-ds-4 py-ds-3 text-body">{props.children}</p>
      <Link to="/challans" className="text-primary underline">Back to Challans</Link>
    </div>
  );
}

/** /challans/new (optionally ?invoiceId=) and /challans/:id/edit (a draft only). */
export function ChallanEditorPage(): ReactElement {
  const { id } = useParams();
  const [params] = useSearchParams();
  const invoiceParam = params.get("invoiceId") ?? undefined;
  const today = useAppToday();
  const existing = useChallan(id);
  // A preselected invoice gives the customer and business; nothing is guessed while it loads.
  const preset = useChallanInvoice(id === undefined ? invoiceParam : undefined);

  if (id !== undefined) {
    if (existing.isError) return <Message>This challan was not found.</Message>;
    if (existing.data === undefined || today === undefined) return <p role="status" className="text-body text-text-muted">Loading…</p>;
    if (existing.data.status !== "DRAFT") return <Navigate to={`/challans/${existing.data.id}`} replace />;
    return <Editor today={today} challan={existing.data} />;
  }
  if (invoiceParam !== undefined) {
    if (preset.isError) return <Message>This invoice was not found.</Message>;
    if (preset.data === undefined || today === undefined) return <p role="status" className="text-body text-text-muted">Loading…</p>;
    return <Editor today={today} presetInvoice={{ id: preset.data.id, customerId: preset.data.customerId }} />;
  }
  if (today === undefined) return <p role="status" className="text-body text-text-muted">Loading…</p>;
  return <Editor today={today} />;
}

/** Copies per issue of each delivery line, matched by invoice line id (the two lists need not come in the same order). */
function perIssueOf(lines: ReadonlyArray<{ id: string | number; copiesPerIssue?: number }>): Map<number, number> {
  return new Map(lines.flatMap((l) => (l.copiesPerIssue === undefined ? [] : [[Number(l.id), l.copiesPerIssue] as const])));
}

function Editor(props: { today: string; challan?: Challan; presetInvoice?: { id: string; customerId: string } }): ReactElement {
  const { today, challan, presetInvoice } = props;
  const editing = challan !== undefined;
  const navigate = useNavigate();
  const client = useQueryClient();
  const { companyId, businessId: currentBusiness } = useCurrentBusiness();
  const customers = useCustomers(companyId);
  const confirm = usePostingConfirm();

  const [customerId, setCustomerId] = useState(challan?.customerId ?? presetInvoice?.customerId ?? "");
  const [invoiceId, setInvoiceId] = useState(challan?.invoiceId ?? presetInvoice?.id ?? "");
  const [date, setDate] = useState(challan?.challanDate ?? today);
  const [notes, setNotes] = useState(challan?.notes ?? "");
  // What the person typed, by invoice line. A line they have not touched shows its default.
  const [typed, setTyped] = useState<Record<number, string>>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [top, setTop] = useState<string | undefined>(undefined);
  const [busy, setBusy] = useState<"draft" | "finalise" | null>(null);
  const [goTo, setGoTo] = useState<{ to: string; state?: Record<string, string> } | null>(null);
  const busyRef = useRef(false);
  const baseline = useRef(JSON.stringify({ customerId, invoiceId, date, notes, typed: {} }));
  const dirty = goTo === null && JSON.stringify({ customerId, invoiceId, date, notes, typed }) !== baseline.current;
  const guard = useLeaveGuard(dirty);

  useEffect(() => {
    if (goTo !== null) void navigate(goTo.to, { replace: true, ...(goTo.state ? { state: goTo.state } : {}) });
  }, [goTo, navigate]);

  const open = useOpenSubscriptionLines(editing ? "" : customerId);
  const invoice = useChallanInvoice(invoiceId === "" ? undefined : invoiceId);
  const delivery = useDelivery(invoiceId === "" ? undefined : invoiceId);

  // The customer's invoices that still have something open, plus the one already chosen.
  const invoiceOptions = useMemo(() => {
    const found = new Map<string, string>();
    for (const l of open.data ?? []) found.set(l.invoiceId, l.invoiceNumber);
    if (invoiceId !== "" && !found.has(invoiceId)) {
      const number = challan?.invoiceId === invoiceId ? challan.invoiceNumber : invoice.data?.number;
      found.set(invoiceId, number ?? "Invoice");
    }
    return [...found.entries()];
  }, [open.data, invoiceId, invoice.data?.number, challan]);

  const perIssue = useMemo(() => perIssueOf(invoice.data?.lines ?? []), [invoice.data?.lines]);
  const defaultCopies = (line: DeliveryLine): string => {
    if (challan !== undefined && challan.invoiceId === invoiceId) {
      return String(challan.lines.find((l) => l.invoiceLineId === line.invoiceLineId)?.copies ?? "");
    }
    return String(perIssue.get(line.invoiceLineId) ?? "");
  };
  const valueOf = (line: DeliveryLine): string => typed[line.invoiceLineId] ?? defaultCopies(line);

  const pickCustomer = (next: string): void => {
    setCustomerId(next);
    setInvoiceId("");
    setTyped({});
  };
  const pickInvoice = (next: string): void => {
    setInvoiceId(next);
    setTyped({});
  };

  function check(lines: readonly DeliveryLine[]): { errors: Record<string, string>; body: ChallanBody["lines"] } {
    const e: Record<string, string> = {};
    if (customerId === "") e["ch-customer"] = "Choose a customer.";
    else if (invoiceId === "") e["ch-invoice"] = "Choose an invoice.";
    if (date === "") e["ch-date"] = "Enter the challan date.";
    const body: ChallanBody["lines"] = [];
    for (const line of lines) {
      const text = valueOf(line).trim();
      if (text === "" || /^0+$/.test(text)) continue;
      if (!/^\d+$/.test(text)) e[`ch-copies-${line.invoiceLineId}`] = "Whole copies only.";
      else body.push({ invoiceLineId: line.invoiceLineId, copies: Number(text) });
    }
    if (e["ch-invoice"] === undefined && e["ch-customer"] === undefined && Object.keys(e).every((k) => !k.startsWith("ch-copies")) && body.length === 0) {
      e["ch-lines"] = "Enter copies for at least one magazine.";
    }
    return { errors: e, body };
  }

  async function submit(kind: "draft" | "finalise"): Promise<void> {
    if (busyRef.current) return;
    const { errors: found, body } = check(delivery.data ?? []);
    setErrors(found);
    const first = Object.keys(found)[0];
    if (first !== undefined) {
      setTop(`${Object.keys(found).length === 1 ? "One thing needs" : `${Object.keys(found).length} things need`} fixing before this can be saved.`);
      document.getElementById(first === "ch-lines" ? "ch-lines-error" : first)?.focus();
      return;
    }
    busyRef.current = true;
    setBusy(kind);
    setTop(undefined);
    try {
      const trimmed = notes.trim();
      // On update a blank Notes is sent as null so the server clears what was there.
      const base: ChallanBody = { challanDate: date, ...(trimmed !== "" ? { notes: trimmed } : editing ? { notes: null } : {}), lines: body };
      let saved: Challan;
      try {
        saved = editing
          ? await updateChallan(challan.id, base)
          : await createChallan({ ...base, businessId: invoice.data?.businessId ?? currentBusiness ?? "", customerId, invoiceId });
      } catch (error) {
        setTop(plainError(error));
        return;
      }
      void refreshChallans(client, invoiceId, saved.id);
      const to = `/challans/${saved.id}`;
      if (kind === "draft") return setGoTo({ to, state: { saved: saved.number } });
      try {
        const done = await confirm.run((flags) => finalizeChallan(saved.id, flags));
        void refreshChallans(client, invoiceId, saved.id);
        if (done === undefined) return setGoTo({ to, state: { error: `Saved as ${saved.number}. It has not been finalised.` } });
        return setGoTo({ to, state: { finalised: saved.number } });
      } catch (error) {
        return setGoTo({ to, state: { error: `Saved as ${saved.number}, but it was not finalised. ${plainError(error)}` } });
      }
    } finally {
      busyRef.current = false;
      setBusy(null);
    }
  }

  const lines = delivery.data ?? [];
  // Save and Finalise wait for the invoice, so the copies are prefilled before anything is sent.
  const waiting = invoiceId !== "" && (invoice.isPending || delivery.isPending);
  const loadFailed = invoiceId !== "" && (delivery.isError || invoice.isError);
  return (
    <div className="flex min-w-0 flex-col gap-ds-6" onSubmit={(e) => e.preventDefault()}>
      <div className="flex flex-wrap items-center gap-ds-3">
        <h1 className="m-0 text-h1">{editing ? `Edit ${challan.number}` : "New challan"}</h1>
        <span className="text-small text-text-muted">{editing ? "Draft" : "Number: given when you first save"}</span>
      </div>
      {top !== undefined && (
        <p role="alert" className="m-0 rounded-md border border-danger bg-danger-tint px-ds-4 py-ds-2 text-body text-danger">{top}</p>
      )}

      <div className="flex flex-wrap items-start gap-ds-4">
        <PartyPicker id="ch-customer" customers={customers.data ?? []} value={customerId} disabled={editing} error={errors["ch-customer"]} onChange={pickCustomer} />
        <div className="flex min-w-[240px] flex-col gap-ds-1">
          <label htmlFor="ch-invoice" className="text-small text-text-muted">
            Invoice <span aria-hidden="true" className="text-danger">*</span>
          </label>
          <Select
            id="ch-invoice"
            value={invoiceId}
            disabled={editing || customerId === ""}
            required
            aria-required={true}
            aria-invalid={errors["ch-invoice"] !== undefined}
            onChange={(e) => pickInvoice(e.target.value)}
          >
            <option value="">Choose an invoice</option>
            {invoiceOptions.map(([optionId, number]) => (
              <option key={optionId} value={optionId}>{number}</option>
            ))}
          </Select>
          {errors["ch-invoice"] !== undefined && <p className="text-small text-danger">{errors["ch-invoice"]}</p>}
        </div>
        <DateInput id="ch-date" label="Challan date" value={date} today={today} required error={errors["ch-date"]} onChange={setDate} />
      </div>

      {invoiceId !== "" && delivery.isPending && !loadFailed && <p role="status" className="m-0 text-body text-text-muted">Loading magazines…</p>}
      {loadFailed && <p role="alert" className="m-0 text-body text-danger">Could not load this invoice's magazines. Try again.</p>}
      {invoiceId !== "" && delivery.isSuccess && lines.length === 0 && (
        <p role="status" className="m-0 rounded-md border border-border bg-surface-sunken px-ds-4 py-ds-3 text-body">This invoice has no magazine subscriptions.</p>
      )}
      {lines.length > 0 && (
        <table className="w-full border-collapse">
          <caption className="sr-only">Magazines to deliver</caption>
          <thead>
            <tr>
              <th scope="col" className={TH}>Magazine</th>
              <th scope="col" className={`${TH} text-right`}>Ordered</th>
              <th scope="col" className={`${TH} text-right`}>Delivered</th>
              <th scope="col" className={`${TH} text-right`}>Pending</th>
              <th scope="col" className={`${TH} text-right`}>Copies now</th>
            </tr>
          </thead>
          <tbody>
            {lines.map((l) => {
              const errorId = `ch-copies-${l.invoiceLineId}`;
              return (
                <tr key={l.invoiceLineId}>
                  <td className={TD}>{l.itemName}</td>
                  <td className={`${TD} text-right`}>{l.ordered}</td>
                  <td className={`${TD} text-right`}>{l.delivered}</td>
                  <td className={`${TD} text-right`}>{l.pending}</td>
                  <td className={`${TD} text-right`}>
                    <input
                      id={errorId}
                      type="text"
                      inputMode="numeric"
                      aria-label={`Copies for ${l.itemName}`}
                      aria-invalid={errors[errorId] !== undefined}
                      aria-describedby={errors[errorId] !== undefined ? `${errorId}-error` : undefined}
                      value={valueOf(l)}
                      onChange={(e) => setTyped((t) => ({ ...t, [l.invoiceLineId]: e.target.value }))}
                      className="h-8 w-20 rounded-md border border-border-strong bg-surface px-ds-2 text-right text-body outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                    />
                    {errors[errorId] !== undefined && <p id={`${errorId}-error`} className="m-0 text-small text-danger">{errors[errorId]}</p>}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
      {errors["ch-lines"] !== undefined && (
        <p id="ch-lines-error" tabIndex={-1} role="alert" className="m-0 text-small text-danger">{errors["ch-lines"]}</p>
      )}

      <div className="flex max-w-[480px] flex-col gap-ds-1">
        <label htmlFor="ch-notes" className="text-small text-text-muted">Notes</label>
        <Textarea id="ch-notes" rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} />
      </div>

      <StickyActionBar start={<Button type="button" variant="ghost" onClick={() => void navigate(editing ? `/challans/${challan.id}` : "/challans")}>Cancel</Button>}>
        <Button type="button" variant="secondary" disabled={busy !== null || waiting} className="min-w-[120px]" onClick={() => void submit("draft")}>
          {busy === "draft" ? "Saving…" : "Save draft"}
        </Button>
        <Button type="button" disabled={busy !== null || waiting} className="min-w-[120px]" onClick={() => void submit("finalise")}>
          {busy === "finalise" ? "Finalising…" : "Finalise"}
        </Button>
      </StickyActionBar>
      {guard}
      {confirm.dialog}
    </div>
  );
}

