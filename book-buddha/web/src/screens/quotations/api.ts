import { useMutation, useQueryClient } from "@tanstack/react-query";
import { apiPost } from "../../lib/api.js";
import { effectiveStatus, type InvoiceRow } from "../invoices/api.js";

/**
 * One row of GET /invoices that is a quotation. The list route already carries `convertedInvoiceId`
 * (the invoice a convert made), so no per-row call is needed to know "Draft" from "Converted".
 */
export type QuotationRow = InvoiceRow & { convertedInvoiceId?: string };

export function isQuotation(row: InvoiceRow): boolean {
  return effectiveStatus(row) === "QUOTATION";
}

export function isConverted(row: QuotationRow): boolean {
  return typeof row.convertedInvoiceId === "string" && row.convertedInvoiceId !== "";
}

/** POST /quotations/:id/convert: no body, no number. Answers the new draft invoice. */
export function useConvertQuotation(quotationId: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: () => apiPost<{ id: string; number: string }>(`/quotations/${quotationId}/convert`, {}),
    // Success or refusal, the list and both documents must be read again.
    onSettled: () => {
      void client.invalidateQueries({ queryKey: ["invoices"] });
      void client.invalidateQueries({ queryKey: ["invoice", quotationId] });
    },
  });
}
