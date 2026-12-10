import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { apiGet } from "../../../lib/api.js";

/** The document behind a register row, as the server names it. `number` is the full document number; null for entries with no document. */
export interface RegisterDocument {
  kind: "INVOICE" | "PURCHASE_BILL" | "EXPENSE" | "VOUCHER" | "INTERNAL_TRANSFER";
  id: string;
  number: string;
  partyName: string | null;
}

/** One line of the register, exactly as GET /bank-accounts/:code/register sends it. All money is integer paise. */
export interface RegisterRow {
  journalLineId: number;
  journalEntryId: string;
  entryDate: string;
  sourceType: string;
  sourceId: string;
  description: string;
  businessId: string;
  isReversal: boolean;
  /** Money in (a debit to the bank). */
  inPaise: number;
  /** Money out (a credit to the bank). */
  outPaise: number;
  /** The server's balance after this line. Never worked out in the browser. */
  runningBalancePaise: number;
  /** null = not cleared, "C" = ticked in a reconciliation still open, "R" = in a finished reconciliation. */
  reconciliationStatus: "C" | "R" | null;
  /** The source document with its number and party; null when the entry has none (opening balance, stock entry ...). */
  document: RegisterDocument | null;
}

export interface AccountRegister {
  account: { code: string; name: string; type: string; role: string | null };
  /** The balance before the from date (0 when there is no from date). */
  openingBalancePaise: number;
  rows: RegisterRow[];
  closingBalancePaise: number;
}

export interface RegisterFilter {
  fromDate: string;
  toDate: string;
  /** "" = all businesses. */
  businessId: string;
}

/** A from date after the to date is refused by the server; the page says so itself and does not ask. */
export function rangeIsBackwards(f: Pick<RegisterFilter, "fromDate" | "toDate">): boolean {
  return f.fromDate !== "" && f.toDate !== "" && f.fromDate > f.toDate;
}

/** The register of one bank account. Keeps the old figures on screen while a new filter loads. */
export function useAccountRegister(companyId: string | null, code: string, filter: RegisterFilter) {
  return useQuery({
    queryKey: ["bank-register", companyId, code, filter.fromDate, filter.toDate, filter.businessId],
    queryFn: () =>
      apiGet<AccountRegister>(`/bank-accounts/${encodeURIComponent(code)}/register`, {
        companyId: companyId ?? undefined,
        fromDate: filter.fromDate || undefined,
        toDate: filter.toDate || undefined,
        businessId: filter.businessId || undefined,
      }),
    enabled: companyId !== null && code !== "" && !rangeIsBackwards(filter),
    placeholderData: keepPreviousData,
  });
}
