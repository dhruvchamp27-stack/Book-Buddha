import { useQuery } from "@tanstack/react-query";
import { apiGet } from "../../../lib/api.js";
import type { CreditNoteRow } from "../../credit-notes/api.js";
import type { ExpenseRecord } from "../../expenses/api.js";
import type { InvoiceRow } from "../../invoices/api.js";
import type { PurchaseBill } from "../../bills/api.js";

/** The project's four kinds of document, fetched with ?projectId= (the server filters; same row shapes as the ordinary lists). */
export type DocumentKind = "INVOICE" | "CREDIT_NOTE" | "BILL" | "EXPENSE";

export interface ProjectDocuments {
  invoices: InvoiceRow[];
  creditNotes: CreditNoteRow[];
  bills: PurchaseBill[];
  expenses: ExpenseRecord[];
}

/** Local hook: this folder owns it, the shared contract (../api.ts) has no document lists. */
export function useProjectDocuments(projectId: string) {
  const query = { projectId };
  const invoices = useQuery({ queryKey: ["projects", "docs", "invoices", projectId], queryFn: () => apiGet<InvoiceRow[]>("/invoices", query) });
  const creditNotes = useQuery({ queryKey: ["projects", "docs", "credit-notes", projectId], queryFn: () => apiGet<CreditNoteRow[]>("/credit-notes", query) });
  const bills = useQuery({ queryKey: ["projects", "docs", "bills", projectId], queryFn: () => apiGet<PurchaseBill[]>("/purchase-bills", query) });
  const expenses = useQuery({ queryKey: ["projects", "docs", "expenses", projectId], queryFn: () => apiGet<ExpenseRecord[]>("/expenses", query) });
  return { invoices, creditNotes, bills, expenses };
}
