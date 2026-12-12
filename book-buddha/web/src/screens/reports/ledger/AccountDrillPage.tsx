import type { ReactElement } from "react";
import { ArrowLeft } from "lucide-react";
import { useNavigate, useParams, useSearchParams } from "react-router";
import { ApiError } from "../../../lib/api.js";
import { ReportEmpty, ReportError, ReportSkeleton } from "../viewer/ReportTable.js";
import { longDate } from "../viewer/periods.js";
import { AccountLedgerTable, linkLookup, useTransactionDetail, useTransactionList } from "./ledgerShared.js";

/** /reports/account/:code?from=&to=&businessId=&projectId= : the entries behind one account's figure. */
export function AccountDrillPage(): ReactElement {
  const { code = "" } = useParams();
  const [search] = useSearchParams();
  const navigate = useNavigate();
  const q = {
    fromDate: search.get("from") ?? undefined,
    toDate: search.get("to") ?? undefined,
    businessId: search.get("businessId") ?? undefined,
    projectId: search.get("projectId") ?? undefined,
  };
  const detail = useTransactionDetail(q, code);
  const list = useTransactionList(q);
  // The server may or may not have narrowed to the one account yet: pick the block by its code either way.
  const block = detail.data?.find((b) => b.account === code);
  const period = q.fromDate && q.toDate ? `${longDate(q.fromDate)} to ${longDate(q.toDate)}` : q.toDate ? `Up to ${longDate(q.toDate)}` : "";

  let body: ReactElement;
  if (detail.isPending) body = <ReportSkeleton />;
  else if (detail.isError) {
    const message = detail.error instanceof ApiError ? detail.error.message : "The entries could not be loaded.";
    body = <ReportError message={message} onRetry={() => void detail.refetch()} />;
  } else if (block === undefined) body = <ReportEmpty text="This account has no entries to show" />;
  else body = <AccountLedgerTable block={block} linkFor={linkLookup(list.data)} showTitle={false} />;

  return (
    <div className="flex flex-col gap-ds-4">
      <button
        type="button"
        onClick={() => void navigate(-1)}
        className="inline-flex items-center gap-ds-1 self-start bg-transparent p-0 text-body text-primary hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
      >
        <ArrowLeft size={16} aria-hidden="true" />
        Back
      </button>
      <article aria-label="Account entries" className="mx-auto flex w-full max-w-[960px] flex-col gap-ds-4 rounded-lg border border-border bg-surface p-ds-8">
        <header className="flex flex-col items-center gap-ds-1 text-center">
          <h1 className="m-0 text-h2">{block?.accountName ?? code}</h1>
          {period !== "" && <p className="m-0 text-small text-text-muted">{period}</p>}
        </header>
        {body}
      </article>
    </div>
  );
}
