import type { ReactElement } from "react";
import { useParams } from "react-router";
import { InvoiceEditorPage } from "../invoices/editor/InvoiceEditorPage.js";
import { useInvoice } from "../invoices/editor/editor-api.js";
import { ConvertedQuotationView, convertedIdsOf, type QuotationDetail } from "./ConvertedQuotationView.js";

/** /quotations/:id/edit: the shared editor in quotation mode, or a read-only view once the quotation has been converted. */
export function QuotationEditPage(): ReactElement {
  const { id } = useParams();
  // Same query (and cache entry) as the editor itself, so this costs no extra call.
  const loaded = useInvoice(id).data as QuotationDetail | undefined;
  if (loaded !== undefined && loaded.status === "QUOTATION" && convertedIdsOf(loaded).length > 0) {
    return <ConvertedQuotationView quotation={loaded} />;
  }
  return <InvoiceEditorPage mode="quotation" />;
}
