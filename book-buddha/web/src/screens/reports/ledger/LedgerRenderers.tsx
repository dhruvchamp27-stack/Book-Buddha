import type { ReactElement } from "react";
import { Link } from "react-router";
import { ReportMoney } from "../viewer/customize/ReportMoney.js";
import { ApiError } from "../../../lib/api.js";
import { formatDate } from "../../../lib/format.js";
import { ReportEmpty, ReportError, ReportSkeleton } from "../viewer/ReportTable.js";
import type { ReportRendererProps } from "../viewer/types.js";
import { AccountLedgerTable, documentPath, documentTypeLabel, linkLookup, useTransactionDetail, useTransactionList, useTransactionTotals, type LedgerQuery } from "./ledgerShared.js";

const queryOf = (p: ReportRendererProps["params"]): LedgerQuery => ({
  fromDate: p.fromDate,
  toDate: p.toDate,
  businessId: p.businessId ?? undefined,
  projectId: p.projectId ?? undefined,
  customerId: p.customerId ?? undefined,
});

const errorText = (e: unknown): string => (e instanceof ApiError ? e.message : "The report could not be loaded.");

/** General Ledger and Transaction Detail by Account: one section per account with entries, opening to closing. */
export function GeneralLedgerRenderer({ params }: ReportRendererProps): ReactElement {
  const q = queryOf(params);
  const detail = useTransactionDetail(q);
  const list = useTransactionList(q);
  if (detail.isPending) return <ReportSkeleton />;
  if (detail.isError) return <ReportError message={errorText(detail.error)} onRetry={() => void detail.refetch()} />;
  if (detail.data.length === 0) return <ReportEmpty />;
  const linkFor = linkLookup(list.data);
  return (
    <div className="flex flex-col gap-ds-8">
      {detail.data.map((block) => (
        <AccountLedgerTable key={block.account} block={block} linkFor={linkFor} showTitle />
      ))}
    </div>
  );
}

/** Transaction List: a plain list of every transaction in the period. */
export function TransactionListRenderer({ params }: ReportRendererProps): ReactElement {
  const list = useTransactionList(queryOf(params));
  const totals = useTransactionTotals(queryOf(params));
  if (list.isPending) return <ReportSkeleton />;
  if (list.isError) return <ReportError message={errorText(list.error)} onRetry={() => void list.refetch()} />;
  if (list.data.length === 0) return <ReportEmpty />;
  const TH = "py-ds-2 pr-ds-3 text-body-strong";
  return (
    <table className="w-full border-collapse text-body">
      <thead>
        <tr className="border-b border-border text-left">
          <th scope="col" className={TH}>Date</th>
          <th scope="col" className={TH}>Type</th>
          <th scope="col" className={TH}>Description</th>
          <th scope="col" className={TH}>Business</th>
          <th scope="col" className={`${TH} pr-0 text-right`}>Amount</th>
        </tr>
      </thead>
      <tbody>
        {list.data.map((t) => {
          const to = documentPath(t.sourceType, t.sourceId);
          const typeText = documentTypeLabel(t.sourceType);
          return (
            <tr key={t.entryId} className="border-t border-border">
              <td className="py-ds-1 pr-ds-3 whitespace-nowrap">{formatDate(t.date)}</td>
              <td className="py-ds-1 pr-ds-3">
                {to !== null ? <Link to={to} aria-label={`Open ${typeText}: ${t.description}`} className="text-primary hover:underline">{typeText}</Link> : typeText}
              </td>
              <td className="py-ds-1 pr-ds-3">{t.description}</td>
              <td className="py-ds-1 pr-ds-3">{t.businessName}{t.projectName !== "" ? ` · ${t.projectName}` : ""}</td>
              <td className="py-ds-1 text-right"><ReportMoney paise={t.totalPaise} /></td>
            </tr>
          );
        })}
      </tbody>
      {totals.data !== undefined && (
        <tfoot>
          <tr className="border-t-2 border-border-strong">
            <th scope="row" colSpan={4} className={`${TH} text-left`}>Total</th>
            <td className="py-ds-2 text-right text-body-strong"><ReportMoney paise={totals.data.totalPaise} /></td>
          </tr>
        </tfoot>
      )}
    </table>
  );
}
