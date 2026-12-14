import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { apiGet, apiPost, apiPut } from "../../../lib/api.js";
import type { PostingFlags } from "../../../lib/posting.js";
import type { InvoiceBody, InvoiceDetail } from "./form-state.js";

export interface CustomerOption {
  id: string;
  name: string;
  gstin?: string | null;
  active: boolean;
}
export interface ProjectOption {
  id: string;
  name: string;
  customerId: string;
  active: boolean;
}
export interface ItemOption {
  id: string;
  name: string;
  description: string | null;
  sellingPricePaise: number | null;
  /** The server's dated price on today (magazines); a normal line's rate starts from it when present. */
  currentPricePaise?: number | null;
  costPricePaise?: number | null;
  defaultTaxRateBasisPoints?: number | null;
  /** Magazines: WEEKLY / FORTNIGHTLY / MONTHLY / QUARTERLY, or none. */
  issueFrequency?: string | null;
  active: boolean;
}

/** GET /subscription-line-defaults: issues is null when the item has no frequency (Issues must then be typed). */
export interface SubscriptionLineDefaults {
  frequency: string | null;
  issues: number | null;
  ratePaise: number | null;
}

export function fetchLineDefaults(itemId: string, from: string, to: string): Promise<SubscriptionLineDefaults> {
  return apiGet<SubscriptionLineDefaults>("/subscription-line-defaults", { itemId, from, to });
}
export interface BankAccountOption {
  code: string;
  name: string;
  type: string;
  active: boolean;
}
export interface PaymentModeOption {
  code: string;
  label: string;
  active: boolean;
}

/** One rate group of the server's tax figures. */
export interface TaxGroup {
  rateBasisPoints: number;
  taxablePaise: number;
  taxPaise: number;
  cgstPaise: number;
  sgstPaise: number;
  igstPaise: number;
}

/** The server's totals (POST /invoices/preview). Every figure is the server's; nothing is added up here. */
export interface InvoiceTotals {
  subtotalPaise: number;
  discountPaise: number;
  extraChargePaise: number;
  taxablePaise: number;
  taxType: string;
  groups: TaxGroup[];
  taxPaise: number;
  preRoundTotalPaise: number;
  /** The net of the previous subscription balances inside the total; absent when there are none. */
  subscriptionSettlementsPaise?: number;
  roundOffPaise: number;
  totalPaise: number;
  /** One per input line, same order. */
  lines?: Array<{ amountPaise: number }>;
}

const ORDER_COMPANY = (companyId: string | null) => ({ companyId: companyId ?? undefined });

export function useCustomers(companyId: string | null) {
  return useQuery({
    queryKey: ["customers", companyId],
    queryFn: () => apiGet<CustomerOption[]>("/customers", ORDER_COMPANY(companyId)),
    enabled: companyId !== null,
  });
}

export function useProjects(companyId: string | null) {
  return useQuery({
    queryKey: ["projects", companyId],
    queryFn: () => apiGet<ProjectOption[]>("/projects", ORDER_COMPANY(companyId)),
    enabled: companyId !== null,
  });
}

export function useItemOptions(companyId: string | null) {
  return useQuery({
    queryKey: ["items", companyId],
    queryFn: () => apiGet<ItemOption[]>("/items", ORDER_COMPANY(companyId)),
    enabled: companyId !== null,
  });
}

export function useBankAccounts(companyId: string | null) {
  return useQuery({
    queryKey: ["bank-accounts", companyId],
    queryFn: () => apiGet<{ bankAccounts: BankAccountOption[] }>("/bank-accounts", ORDER_COMPANY(companyId)),
    // Same key and stored shape as the setup wizard: the wrapped answer, unwrapped here.
    select: (d) => (Array.isArray(d?.bankAccounts) ? d.bankAccounts : []),
    enabled: companyId !== null,
  });
}

export function usePaymentModes(companyId: string | null) {
  return useQuery({
    queryKey: ["payment-modes", companyId],
    queryFn: () => apiGet<{ paymentModes: PaymentModeOption[] }>("/payment-modes", ORDER_COMPANY(companyId)),
    select: (d) => (Array.isArray(d?.paymentModes) ? d.paymentModes : []),
    enabled: companyId !== null,
  });
}

export function useInvoice(id: string | undefined) {
  return useQuery({
    queryKey: ["invoice", id],
    queryFn: () => apiGet<InvoiceDetail>(`/invoices/${id}`),
    enabled: id !== undefined,
    // The form copies the record once; refetching must not overwrite typing.
    staleTime: Infinity,
    gcTime: 0,
    retry: false,
  });
}

/** A value that follows `value` after it has been still for `ms`. */
export function useDebounced<T>(value: T, ms: number): T {
  const [v, setV] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return v;
}

/** The server's totals for a body (already debounced by the caller). The last figures stay while a new call runs. */
export function useTotalsPreview(body: InvoiceBody | null) {
  return useQuery({
    queryKey: ["invoice-preview", body],
    queryFn: () => apiPost<InvoiceTotals>("/invoices/preview", body),
    enabled: body !== null,
    placeholderData: keepPreviousData,
    retry: false,
    staleTime: 0,
    gcTime: 0,
  });
}

export function createInvoice(body: InvoiceBody): Promise<{ id: string; number: string }> {
  return apiPost("/invoices", body);
}

/** A quotation has its own create route (number series QUO-001/25-26; posts nothing). Edits go through PUT /invoices/:id. */
export function createQuotation(body: InvoiceBody): Promise<{ id: string; number: string }> {
  return apiPost("/quotations", body);
}

export function updateInvoice(id: string, body: InvoiceBody): Promise<{ id?: string; number?: string }> {
  return apiPut(`/invoices/${id}`, body);
}

export function finalizeInvoice(id: string, flags: PostingFlags): Promise<unknown> {
  return apiPost(`/invoices/${id}/finalize`, flags);
}
