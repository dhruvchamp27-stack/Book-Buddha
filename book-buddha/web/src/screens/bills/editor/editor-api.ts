import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { apiPost } from "../../../lib/api.js";
import type { InvoiceTotals } from "../../invoices/editor/editor-api.js";
import type { BillBody } from "./form-state.js";

/** The server's totals for a bill body (already debounced by the caller). The last figures stay while a new call runs. */
export function useBillPreview(body: BillBody | null) {
  return useQuery({
    queryKey: ["purchase-bill-preview", body],
    queryFn: () => apiPost<InvoiceTotals>("/purchase-bills/preview", body),
    enabled: body !== null,
    placeholderData: keepPreviousData,
    retry: false,
    staleTime: 0,
    gcTime: 0,
  });
}

export function createBill(body: BillBody): Promise<{ id: string; number: string }> {
  return apiPost("/purchase-bills", body);
}
