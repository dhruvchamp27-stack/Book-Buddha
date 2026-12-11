import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiGet, apiPatch, apiPost } from "../../lib/api.js";
import { formatDateShort } from "../../lib/date-entry.js";
import type { InvoiceBody, LineBody, TaxType } from "../invoices/editor/form-state.js";

export type Frequency = "WEEKLY" | "MONTHLY" | "QUARTERLY" | "YEARLY";

/** One template as GET /recurring-invoices answers it. */
export interface RecurringTemplate {
  id: string;
  businessId: string;
  customerId: string;
  projectId?: string;
  buyerName?: string;
  buyerContact?: string;
  paymentAccount: "CASH" | "RECEIVABLES";
  taxType: TaxType;
  taxRateBasisPoints: number;
  discountPaise: number;
  extraChargePaise: number;
  notes?: string;
  paymentTerms?: string;
  frequency: Frequency;
  intervalCount: number;
  startDate: string;
  nextRunDate: string;
  endDate?: string;
  active: boolean;
  createdAt: string;
  lines: Array<{ itemId?: string; description: string; quantity: number; unitPricePaise: number; taxRateBasisPoints?: number }>;
}

export interface GeneratedInvoice {
  id: string;
  number?: string;
  customerId: string;
}
export interface GenerateResult {
  asOfDate: string;
  invoices: GeneratedInvoice[];
  failures: Array<{ templateId: string; error: string }>;
}

/** The body of POST /recurring-invoices. */
export interface TemplateBody {
  id: string;
  businessId: string;
  customerId: string;
  paymentAccount: "CASH" | "RECEIVABLES";
  projectId?: string;
  buyerName?: string;
  buyerContact?: string;
  discountPaise: number;
  extraChargePaise: number;
  notes?: string;
  paymentTerms?: string;
  taxType: TaxType;
  taxRateBasisPoints: number;
  frequency: Frequency;
  intervalCount: number;
  startDate: string;
  endDate?: string;
  lines: LineBody[];
}

export function useRecurringList(businessId: string | null) {
  return useQuery({
    queryKey: ["recurring-invoices", businessId],
    queryFn: () => apiGet<RecurringTemplate[]>("/recurring-invoices", { businessId: businessId ?? undefined }),
  });
}

export function useRecurringOne(id: string | undefined) {
  return useQuery({
    queryKey: ["recurring-invoice", id],
    queryFn: () => apiGet<RecurringTemplate>(`/recurring-invoices/${id}`),
    enabled: id !== undefined,
    retry: false,
  });
}

/** Pause, resume, change next run date (the only edits the server allows), and Stop. */
export function useTemplateActions(businessId: string | null) {
  const qc = useQueryClient();
  const refresh = (): Promise<unknown> =>
    Promise.all([
      qc.invalidateQueries({ queryKey: ["recurring-invoices"] }),
      qc.invalidateQueries({ queryKey: ["recurring-invoice"] }),
    ]);
  return {
    patch: useMutation({
      mutationFn: (v: { id: string; active?: boolean; nextRunDate?: string }) => {
        const { id, ...body } = v;
        return apiPatch<RecurringTemplate>(`/recurring-invoices/${id}`, body);
      },
      onSuccess: refresh,
    }),
    stop: useMutation({
      mutationFn: (id: string) => apiPost<RecurringTemplate>(`/recurring-invoices/${id}/deactivate`, {}),
      onSuccess: refresh,
    }),
    generate: useMutation({
      mutationFn: (asOfDate: string | undefined) => apiPost<GenerateResult>("/recurring-invoices/generate", asOfDate === undefined ? {} : { asOfDate }),
      onSuccess: async () => {
        await Promise.all([
          qc.invalidateQueries({ queryKey: ["invoices"] }),
          qc.invalidateQueries({ queryKey: ["recurring-invoices", businessId] }),
          qc.invalidateQueries({ queryKey: ["recurring-invoices"] }),
        ]);
      },
    }),
  };
}

export function useCreateTemplate() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: TemplateBody) => apiPost<RecurringTemplate>("/recurring-invoices", body),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["recurring-invoices"] }),
  });
}

// ---- Schedule words and dates (calendar arithmetic only; no money) ----

export type Unit = "WEEK" | "MONTH" | "QUARTER" | "YEAR";
export const UNITS: ReadonlyArray<readonly [Unit, string]> = [
  ["WEEK", "week"],
  ["MONTH", "month"],
  ["QUARTER", "quarter"],
  ["YEAR", "year"],
];
const UNIT_FREQ: Record<Unit, Frequency> = { WEEK: "WEEKLY", MONTH: "MONTHLY", QUARTER: "QUARTERLY", YEAR: "YEARLY" };
const FREQ_WORD: Record<Frequency, string> = { WEEKLY: "week", MONTHLY: "month", QUARTERLY: "quarter", YEARLY: "year" };

export const unitToFrequency = (u: Unit): Frequency => UNIT_FREQ[u];

/** "1 month", "6 months", "1 week". */
export function everyLabel(frequency: Frequency, intervalCount: number): string {
  const word = FREQ_WORD[frequency];
  return `${intervalCount} ${word}${intervalCount === 1 ? "" : "s"}`;
}

const ISO = /^(\d{4})-(\d{2})-(\d{2})$/;

function advance(date: string, frequency: Frequency, count: number, anchor: string): string | null {
  const m = ISO.exec(date);
  const a = ISO.exec(anchor);
  if (m === null || a === null) return null;
  const y = Number(m[1]);
  const mi = Number(m[2]) - 1;
  const d = Number(m[3]);
  const fmt = (yy: number, mm: number, dd: number): string => new Date(Date.UTC(yy, mm, dd)).toISOString().slice(0, 10);
  if (frequency === "WEEKLY") return fmt(y, mi, d + 7 * count);
  const step = frequency === "MONTHLY" ? 1 : frequency === "QUARTERLY" ? 3 : 12;
  const total = y * 12 + mi + step * count;
  const ty = Math.floor(total / 12);
  const tm = total % 12;
  const last = new Date(Date.UTC(ty, tm + 1, 0)).getUTCDate();
  return fmt(ty, tm, Math.min(Number(a[3]), last));
}

/** The next run dates from `from`, same stepping rule as the server (month-end days clamp), stopping after the end date. */
export function nextRunDates(from: string, frequency: Frequency, count: number, anchor: string, end: string | undefined, take = 3): string[] {
  const out: string[] = [];
  let current: string | null = from;
  while (current !== null && out.length < take) {
    if (end !== undefined && end !== "" && current > end) break;
    out.push(current);
    current = advance(current, frequency, count, anchor);
  }
  return out;
}

/** "Every 1 month from 01/04/26 until 31/03/27." */
export function scheduleSentence(frequency: Frequency, count: number, start: string, end: string | undefined): string {
  const unit = FREQ_WORD[frequency];
  const every = count === 1 ? `Every ${unit}` : `Every ${count} ${unit}s`;
  const tail = end === undefined || end === "" ? "with no end date" : `until ${formatDateShort(end)}`;
  return `${every} from ${formatDateShort(start)} ${tail}.`;
}

export type TemplateStatus = "ACTIVE" | "PAUSED" | "ENDED";

/** The server keeps one flag (active). A template that is off with its next run past the end date has ended. */
export function statusOf(t: Pick<RecurringTemplate, "active" | "nextRunDate" | "endDate">): TemplateStatus {
  if (t.active) return "ACTIVE";
  if (t.endDate !== undefined && t.nextRunDate > t.endDate) return "ENDED";
  return "PAUSED";
}

/** The fields of a template that make up an invoice, for the server's totals preview. */
export function previewBodyOf(t: RecurringTemplate): InvoiceBody {
  const body: InvoiceBody = {
    status: "DRAFT",
    businessId: t.businessId,
    customerId: t.customerId,
    paymentAccount: t.paymentAccount,
    discountPaise: t.discountPaise,
    extraChargePaise: t.extraChargePaise,
    taxType: t.taxType,
    taxRateBasisPoints: t.taxRateBasisPoints,
    lines: t.lines.map((l) => ({
      ...(l.itemId === undefined ? {} : { itemId: l.itemId }),
      description: l.description,
      quantity: l.quantity,
      unitPricePaise: l.unitPricePaise,
      ...(l.taxRateBasisPoints === undefined ? {} : { taxRateBasisPoints: l.taxRateBasisPoints }),
    })),
  };
  if (t.projectId !== undefined) body.projectId = t.projectId;
  if (t.buyerName !== undefined) body.buyerName = t.buyerName;
  if (t.buyerContact !== undefined) body.buyerContact = t.buyerContact;
  return body;
}
