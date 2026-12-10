import type { ReactElement } from "react";
import { Link } from "react-router";
import { MoneyText } from "@/components/ui/money-text";
import { FOCUS_RING, useBusinesses, useCurrentBusiness } from "../../../app/BusinessSwitcher.js";
import { formatDateShort } from "../../../lib/date-entry.js";
import { RetryIcon } from "../../../ui/icons.js";
import { useBankAccountCards, useLastReconciled, useToReviewCount, type BankAccountCard } from "./api.js";

/** Where "Add bank account" goes: the add form (7.9). */
export const BANK_SETUP_PATH = "/banking/accounts/new";

const editPath = (code: string): string => `/banking/accounts/${encodeURIComponent(code)}/edit`;

const bar ="rounded-sm bg-surface-sunken motion-safe:animate-pulse";
const ACTION = `inline-flex h-8 items-center rounded-md px-ds-3 text-body-medium text-primary hover:bg-primary-tint ${FOCUS_RING}`;

/** /banking: one card per active bank account, with its books balance, last reconciliation and lines waiting for review. */
export function BankAccountsHomePage(): ReactElement {
  const { businessId } = useCurrentBusiness();
  return <BankAccountsHome key={businessId ?? "all"} />;
}

function BankAccountsHome(): ReactElement {
  const { companyId, businessId } = useCurrentBusiness();
  const businesses = useBusinesses(companyId);
  const businessName = businessId === null ? "All businesses" : (businesses?.find((b) => b.id === businessId)?.name ?? "");
  const accounts = useBankAccountCards(companyId);
  const active = accounts.data?.filter((a) => a.active);
  const inactive = (accounts.data ?? []).filter((a) => !a.active && !a.isSystem);

  let body: ReactElement;
  if (accounts.isPending) {
    body = (
      <div>
        <span role="status" className="sr-only">Loading bank accounts</span>
        <div aria-hidden="true" className="grid gap-ds-4 [grid-template-columns:repeat(auto-fill,minmax(280px,1fr))]">
          {Array.from({ length: 3 }, (_, i) => <div key={i} className={`h-[200px] ${bar}`} />)}
        </div>
      </div>
    );
  } else if (active === undefined) {
    body = (
      <div role="alert" className="mx-auto flex max-w-[520px] flex-col items-center gap-ds-4 px-ds-4 py-ds-8 text-center">
        <h2 className="text-h2">Couldn't load your bank accounts</h2>
        <p className="text-body text-text-muted">Your accounts are safe. Book Buddha couldn't read them just now. Check that the app is still running on this computer, then try again.</p>
        <button type="button" onClick={() => void accounts.refetch()} className={`inline-flex h-9 items-center gap-2 rounded-md border border-border-strong bg-surface px-ds-4 text-body-medium shadow-sm hover:bg-surface-sunken ${FOCUS_RING}`}>
          <RetryIcon size={16} />
          Try again
        </button>
      </div>
    );
  } else if (active.length === 0) {
    body = (
      <div className="mx-auto flex max-w-[520px] flex-col items-center gap-ds-4 px-ds-4 py-ds-8 text-center">
        <h2 className="text-h2">No bank accounts yet</h2>
        <p className="text-body text-text-muted">Add a bank account first, then come back here to import its statement and check it against your books.</p>
        <Link to={BANK_SETUP_PATH} className={`inline-flex h-9 items-center rounded-md bg-primary px-ds-4 text-body-medium text-primary-contrast shadow-sm hover:bg-primary-hover ${FOCUS_RING}`}>
          Add a bank account
        </Link>
      </div>
    );
  } else {
    body = (
      <ul aria-label="Bank accounts" className="grid list-none gap-ds-4 p-0 [grid-template-columns:repeat(auto-fill,minmax(280px,1fr))]">
        {active.map((a) => <li key={a.code} className="min-w-0"><AccountCard account={a} companyId={companyId} /></li>)}
      </ul>
    );
  }

  return (
    <div className="flex min-w-0 flex-col gap-ds-6">
      <div className="flex min-w-0 flex-wrap items-start justify-between gap-ds-3">
        <div className="flex min-w-0 flex-col gap-1">
          <h1 className="text-h1">Bank accounts</h1>
          <p className="truncate text-body text-text-muted">{businessName}</p>
        </div>
        <Link to={BANK_SETUP_PATH} className={`inline-flex h-9 shrink-0 items-center rounded-md bg-primary px-ds-4 text-body-medium text-primary-contrast shadow-sm hover:bg-primary-hover ${FOCUS_RING}`}>
          Add bank account
        </Link>
      </div>
      <section aria-label="Bank account cards" aria-busy={accounts.isPending}>{body}</section>
      {inactive.length > 0 && (
        <details className="rounded-md border border-border bg-surface px-ds-4 py-ds-2">
          <summary className={`cursor-pointer text-body-medium ${FOCUS_RING}`}>Inactive accounts ({inactive.length})</summary>
          <ul aria-label="Inactive accounts" className="m-0 mt-ds-2 flex list-none flex-col p-0">
            {inactive.map((a) => (
              <li key={a.code} className="flex min-w-0 items-center justify-between gap-ds-3 border-t border-border py-ds-2">
                <span className="min-w-0 truncate text-body" title={a.name}>{a.name}</span>
                <Link to={editPath(a.code)} aria-label={`Edit ${a.name}`} className={ACTION}>Edit</Link>
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}

function AccountCard({ account, companyId }: { account: BankAccountCard; companyId: string | null }): ReactElement {
  const last = useLastReconciled(companyId, account.code);
  const review = useToReviewCount(companyId, account.code);
  const base = `/banking/${encodeURIComponent(account.code)}`;
  const toReview = review.data;

  return (
    <article aria-labelledby={`bank-card-${account.code}`} className="flex h-full flex-col gap-ds-4 rounded-md border border-border bg-surface p-ds-4 shadow-md">
      <div className="flex items-start justify-between gap-ds-3">
        <div className="min-w-0">
          <h2 id={`bank-card-${account.code}`} className="truncate text-h3" title={account.name}>{account.name}</h2>
          <p className="text-caption text-text-muted">{account.code}</p>
        </div>
        {review.isPending ? (
          <span aria-hidden="true" className={`h-6 w-[80px] shrink-0 ${bar}`} />
        ) : toReview !== undefined && toReview > 0 ? (
          <span className="inline-flex h-6 shrink-0 items-center rounded-pill bg-primary-tint px-ds-2 text-caption font-semibold text-primary">{toReview} to review</span>
        ) : toReview === 0 ? (
          <span className="inline-flex h-6 shrink-0 items-center text-caption text-text-muted">Nothing to review</span>
        ) : (
          <span className="shrink-0 text-caption text-text-muted">Review count unavailable</span>
        )}
      </div>

      <dl className="flex flex-col gap-ds-2">
        <div className="flex flex-col">
          <dt className="text-caption text-text-muted">In your books</dt>
          <dd className="text-body-strong tabular-nums"><MoneyText paise={account.balancePaise} /></dd>
        </div>
        <div className="text-body text-text-muted" aria-live="polite">
          {last.isPending ? (
            <span aria-hidden="true" className={`block h-5 w-[180px] ${bar}`} />
          ) : last.isError ? (
            <span>Last reconciliation unavailable</span>
          ) : last.data === null || last.data === undefined ? (
            <span>Not reconciled yet</span>
          ) : (
            <span>
              Last reconciled <MoneyText paise={last.data.statementEndingBalancePaise} className="text-text" /> on {formatDateShort(last.data.statementEndDate)}
            </span>
          )}
        </div>
      </dl>

      <nav aria-label={`${account.name} actions`} className="mt-auto flex flex-wrap gap-x-ds-1 gap-y-1 border-t border-border pt-ds-3">
        <Link to={`${base}/import`} className={ACTION}>Import statement</Link>
        <Link to={`${base}/review`} className={ACTION}>Review</Link>
        <Link to={`${base}/register`} className={ACTION}>Register</Link>
        <Link to={`${base}/reconcile`} className={ACTION}>Reconcile</Link>
        {!account.isSystem && <Link to={editPath(account.code)} className={ACTION}>Edit</Link>}
      </nav>
    </article>
  );
}
