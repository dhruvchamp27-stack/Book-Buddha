import { useQuery } from "@tanstack/react-query";
import type { ReactElement } from "react";
import { Link } from "react-router";
import { ReportMoney } from "../viewer/customize/ReportMoney.js";
import { apiGet } from "../../../lib/api.js";
import { formatDate, formatRupees } from "../../../lib/format.js";

/** Server shapes (src/database/reports-transactions.ts). All money is integer paise, shown as the server sent it. */
export interface TransactionDetailRow {
  date: string;
  entryId: string;
  description: string;
  sourceType: string;
  businessId: string | null;
  projectId: string | null;
  debitPaise: number;
  creditPaise: number;
  balancePaise: number;
  /** The document the entry belongs to (server: reports-transactions.ts). Absent on an older server. */
  documentType?: string | null;
  documentId?: string | null;
  documentNumber?: string | null;
  /** The screen this row opens (server: journal-document.ts), kept apart from documentType/documentId. Absent on an older server. */
  openType?: string | null;
  openId?: string | null;
}
export interface TransactionDetailAccount {
  account: string;
  accountName: string;
  type: string;
  role: string | null;
  openingBalancePaise: number;
  rows: TransactionDetailRow[];
  totalDebitPaise: number;
  totalCreditPaise: number;
  closingBalancePaise: number;
}
export interface TransactionListRow {
  date: string;
  entryId: string;
  description: string;
  sourceType: string;
  sourceId: string;
  isReversal: boolean;
  businessId: string | null;
  businessName: string;
  projectId: string | null;
  projectName: string;
  totalPaise: number;
  /** The document the entry belongs to (server: reports-transactions.ts). Absent on an older server. */
  documentType?: string | null;
  documentId?: string | null;
  documentNumber?: string | null;
  openType?: string | null;
  openId?: string | null;
}

export interface LedgerQuery {
  fromDate?: string | undefined;
  toDate?: string | undefined;
  businessId?: string | undefined;
  projectId?: string | undefined;
  /** Only the Transaction Detail and Transaction List routes take a customer. */
  customerId?: string | undefined;
}

const TYPE_WORDS: Record<string, string> = {
  INVOICE: "Invoice",
  PURCHASE_BILL: "Bill",
  EXPENSE: "Expense",
  SUPPLIER_PAYMENT: "Payment made",
  RECEIPT: "Payment received",
  PAYMENT: "Payment received",
  OPENING_BALANCE: "Opening balance",
  STOCK_MOVEMENT: "Stock adjustment",
  INTERNAL_TRANSFER: "Transfer",
  MONEY_VOUCHER: "Voucher",
  CREDIT_NOTE: "Credit note",
  CREDIT_NOTE_REFUND: "Credit note refund",
  PURCHASE_RETURN: "Purchase return",
  SUPPLIER_REFUND: "Supplier refund",
};

/** Plain-English name of a journal source type. */
export function documentTypeLabel(sourceType: string): string {
  return TYPE_WORDS[sourceType] ?? "Journal entry";
}

/**
 * Where a document opens. Only types whose source id is that document's own id are linked:
 * a supplier payment's source id may be a bill or an expense, and stock/opening entries have no screen, so those stay plain.
 */
export function documentPath(sourceType: string, sourceId: string): string | null {
  const id = encodeURIComponent(sourceId);
  switch (sourceType) {
    case "INVOICE": return `/invoices/${id}`;
    case "PURCHASE_BILL": return `/bills/${id}`;
    case "EXPENSE": return `/expenses/${id}`;
    case "MONEY_VOUCHER": return `/banking/vouchers/${id}`;
    case "INTERNAL_TRANSFER": return `/banking/transfers/${id}`;
    default: return null;
  }
}

/**
 * Where the server's `documentType` + `documentId` open. A credit note and its refund open the note; a purchase return
 * and its supplier refund open the return. Payments and opening/stock entries have no screen of their own.
 */
export function documentLink(documentType: string, documentId: string | null): string | null {
  if (documentId === null || documentId === "") return null;
  const id = encodeURIComponent(documentId);
  switch (documentType) {
    case "INVOICE": return `/invoices/${id}`;
    case "CREDIT_NOTE":
    case "CREDIT_NOTE_REFUND": return `/credit-notes/${id}`;
    case "PURCHASE_BILL": return `/bills/${id}`;
    case "PURCHASE_RETURN":
    case "SUPPLIER_REFUND": return `/supplier-returns/${id}`;
    case "EXPENSE": return `/expenses/${id}`;
    case "MONEY_VOUCHER": return `/banking/vouchers/${id}`;
    case "INTERNAL_TRANSFER": return `/banking/transfers/${id}`;
    default: return null;
  }
}

/**
 * Where the server's `openType` + `openId` open: the screen behind a ledger row. Unlike documentLink this also covers
 * payments (they open their invoice, bill or expense), opening balances (the Opening balances page, no id) and stock
 * entries (they open the item). The server works the target out; the browser never reads an entry id.
 */
export function openLink(openType: string | null | undefined, openId: string | null | undefined): string | null {
  if (openType === "OPENING_BALANCE") return "/opening-balances";
  if (openType === "ITEM") return openId === null || openId === undefined || openId === "" ? null : `/items/${encodeURIComponent(openId)}`;
  if (openType === null || openType === undefined) return null;
  return documentLink(openType, openId ?? null);
}

interface DocumentRow {
  sourceType: string;
  documentType?: string | null;
  documentId?: string | null;
  documentNumber?: string | null;
  openType?: string | null;
  openId?: string | null;
}

/**
 * The Type cell of a ledger row: its words and link. The words come from the server's document type, so a credit
 * note reads "Credit note". The link comes from the server's open target when it sends one (older servers: from the
 * document fields, then the journal source). `number` is the document's own number, for the link's spoken label.
 */
export function rowDocument(row: DocumentRow, fallbackLink: () => string | null): { label: string; to: string | null; number: string | null } {
  const number = row.documentNumber ?? null;
  if (row.documentType === undefined) return { label: documentTypeLabel(row.sourceType), to: row.openType === undefined ? fallbackLink() : openLink(row.openType, row.openId), number };
  const label = documentTypeLabel(row.documentType ?? row.sourceType);
  if (row.openType !== undefined) return { label, to: openLink(row.openType, row.openId), number };
  return { label, to: row.documentType === null ? null : documentLink(row.documentType, row.documentId ?? null), number };
}

const FOCUS = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary";

/** The spoken name of a row link, e.g. "Open Invoice INV-001/25-26: 23,600.00". */
function linkName(typeText: string, number: string | null, detail: string): string {
  return `Open ${typeText}${number === null ? "" : ` ${number}`}: ${detail}`;
}

/** The Type word as a link (or plain when nothing opens). */
export function TypeCell({ label, to, number, description }: { label: string; to: string | null; number: string | null; description: string }): ReactElement {
  if (to === null) return <>{label}</>;
  return <Link to={to} aria-label={linkName(label, number, description)} className={`text-primary hover:underline ${FOCUS}`}>{label}</Link>;
}

/** An amount that opens the same screen as the row's Type word. Right-aligned by its cell; figures stay tabular. */
export function AmountCell({ paise, to, label, number }: { paise: number; to: string | null; label: string; number: string | null }): ReactElement {
  if (to === null) return <ReportMoney paise={paise} />;
  return (
    <Link to={to} aria-label={linkName(label, number, formatRupees(paise))} className={`tabular-nums text-primary hover:underline ${FOCUS}`}>
      <ReportMoney paise={paise} />
    </Link>
  );
}

function cleanQuery(q: LedgerQuery): Record<string, string | undefined> {
  return {
    fromDate: q.fromDate || undefined,
    toDate: q.toDate || undefined,
    businessId: q.businessId || undefined,
    projectId: q.projectId || undefined,
    customerId: q.customerId || undefined,
  };
}

export function useTransactionDetail(q: LedgerQuery, account?: string) {
  const query = { ...cleanQuery(q), ...(account !== undefined ? { account } : {}) };
  return useQuery({
    queryKey: ["reports", "transaction-detail", query],
    queryFn: () => apiGet<TransactionDetailAccount[]>("/reports/transaction-detail", query),
  });
}

export function useTransactionList(q: LedgerQuery, enabled = true) {
  const query = cleanQuery(q);
  return useQuery({
    queryKey: ["reports", "transactions", query],
    queryFn: () => apiGet<TransactionListRow[]>("/reports/transactions", query),
    enabled,
  });
}

/** GET /reports/transactions/totals: the server's own sum of the list's rows. */
export interface TransactionListTotals {
  totalPaise: number;
  count: number;
}

/** Same query as the list, so the total cannot disagree with it. Under "reports" so Refresh refetches it. */
export function useTransactionTotals(q: LedgerQuery) {
  const query = cleanQuery(q);
  return useQuery({
    queryKey: ["reports", "transactions", "totals", query],
    queryFn: () => apiGet<TransactionListTotals>("/reports/transactions/totals", query),
  });
}

/** entryId -> the document's link. The detail rows carry no source id, so it comes from the transaction list. */
export function linkLookup(list: readonly TransactionListRow[] | undefined): (entryId: string, sourceType: string) => string | null {
  const byEntry = new Map((list ?? []).map((t) => [t.entryId, t]));
  return (entryId, sourceType) => {
    const t = byEntry.get(entryId);
    return t === undefined ? null : documentPath(sourceType, t.sourceId);
  };
}

const TH = "py-ds-2 pr-ds-3 text-body-strong";

function Amount({ paise, to, label, number }: { paise: number; to: string | null; label: string; number: string | null }): ReactElement | null {
  return paise === 0 ? null : <AmountCell paise={paise} to={to} label={label} number={number} />;
}

/** One account: opening balance, each entry with its running balance, the totals and the closing balance. */
export function AccountLedgerTable({ block, linkFor, showTitle }: { block: TransactionDetailAccount; linkFor: (entryId: string, sourceType: string) => string | null; showTitle: boolean }): ReactElement {
  const label = `${block.accountName} (${block.account})`;
  return (
    <section aria-label={label} className="flex flex-col gap-ds-2">
      {showTitle && <h3 className="m-0 text-body-strong">{label}</h3>}
      <table className="w-full border-collapse text-body">
        <thead>
          <tr className="border-b border-border text-left">
            <th scope="col" className={TH}>Date</th>
            <th scope="col" className={TH}>Type</th>
            <th scope="col" className={TH}>Description</th>
            <th scope="col" className={`${TH} text-right`}>Debit</th>
            <th scope="col" className={`${TH} text-right`}>Credit</th>
            <th scope="col" className={`${TH} pr-0 text-right`}>Balance</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <th scope="row" colSpan={5} className="py-ds-1 pr-ds-3 text-left text-body-strong">Opening balance</th>
            <td className="py-ds-1 text-right"><ReportMoney paise={block.openingBalancePaise} /></td>
          </tr>
          {block.rows.map((row, i) => {
            const { label: typeText, to, number } = rowDocument(row, () => linkFor(row.entryId, row.sourceType));
            return (
              <tr key={`${row.entryId}-${i}`} className="border-t border-border">
                <td className="py-ds-1 pr-ds-3 whitespace-nowrap">{formatDate(row.date)}</td>
                <td className="py-ds-1 pr-ds-3">
                  <TypeCell label={typeText} to={to} number={number} description={row.description} />
                </td>
                <td className="py-ds-1 pr-ds-3">{row.description}</td>
                <td className="py-ds-1 pr-ds-3 text-right"><Amount paise={row.debitPaise} to={to} label={typeText} number={number} /></td>
                <td className="py-ds-1 pr-ds-3 text-right"><Amount paise={row.creditPaise} to={to} label={typeText} number={number} /></td>
                <td className="py-ds-1 text-right"><ReportMoney paise={row.balancePaise} /></td>
              </tr>
            );
          })}
          {block.rows.length === 0 && (
            <tr className="border-t border-border">
              <td colSpan={6} className="py-ds-2 text-text-muted">No entries in this period</td>
            </tr>
          )}
          <tr className="border-t border-border">
            <th scope="row" colSpan={3} className="py-ds-1 pr-ds-3 text-left text-body-strong">Total</th>
            <td className="py-ds-1 pr-ds-3 text-right text-body-strong"><ReportMoney paise={block.totalDebitPaise} /></td>
            <td className="py-ds-1 pr-ds-3 text-right text-body-strong"><ReportMoney paise={block.totalCreditPaise} /></td>
            <td />
          </tr>
          <tr className="border-t-2 border-border-strong">
            <th scope="row" colSpan={5} className="py-ds-1 pr-ds-3 text-left text-body-strong">Closing balance</th>
            <td className="py-ds-1 text-right text-body-strong"><ReportMoney paise={block.closingBalancePaise} /></td>
          </tr>
        </tbody>
      </table>
    </section>
  );
}
