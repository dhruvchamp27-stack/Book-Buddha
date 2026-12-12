import { useQueryClient } from "@tanstack/react-query";
import { useState, type ReactElement, type ReactNode } from "react";
import { Link, useLocation, useParams } from "react-router";
import { AttachmentDrop } from "@/components/ui/attachment-drop";
import { AttachmentList, useAttachments } from "@/components/ui/attachment-list";
import { Button } from "@/components/ui/button";
import { MoneyText } from "@/components/ui/money-text";
import { usePostingConfirm } from "@/components/ui/posting-confirm";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Tip } from "@/components/ui/tooltip";
import { FOCUS_RING, useCurrentBusiness } from "../../../app/BusinessSwitcher.js";
import { ApiError } from "../../../lib/api.js";
import { formatDateShort } from "../../../lib/date-entry.js";
import { bpToPercent } from "../../invoices/editor/form-state.js";
import { useProjectNames } from "../../invoices/api.js";
import { useAuditEvents, useMoneyWords, type AuditRow } from "../../invoices/view/api.js";
import "../../invoices/view/invoice-print.css";
import { projectKeys } from "../../projects/api.js";
import { expenseKey, finalizeExpense, paidOf, stateOf, useCategoryNames, useExpense, useExpensePayments, useSupplierNames, type ExpenseRow } from "../api.js";
import { ExpenseStatusChip } from "../StatusChip.js";
import { CancelExpenseDialog } from "./CancelExpenseDialog.js";

const TH = "h-9 border-b border-border px-ds-2 text-left text-caption font-semibold text-text-muted";
const TD = "h-9 border-b border-border px-ds-2 text-body";
const bar = "rounded-sm bg-surface-sunken motion-safe:animate-pulse";

function Row({ label, paise, strong = false }: { label: string; paise: number; strong?: boolean }): ReactElement {
  return (
    <div className={`flex items-baseline justify-between gap-ds-4 ${strong ? "border-t border-border pt-ds-2 text-body-strong" : "text-body"}`}>
      <dt>{label}</dt>
      <dd className="m-0 text-right"><MoneyText paise={paise} /></dd>
    </div>
  );
}
function Fact({ label, children }: { label: string; children: ReactNode }): ReactElement {
  return (
    <div className="flex flex-col">
      <dt className="text-caption text-text-muted">{label}</dt>
      <dd className="m-0 text-body">{children}</dd>
    </div>
  );
}
function Notice(props: { children: ReactNode; retry?: (() => void) | undefined }): ReactElement {
  return (
    <div className="flex flex-col items-start gap-ds-3">
      <p role="status" className="m-0 rounded-md border border-border bg-surface-sunken px-ds-4 py-ds-3 text-body">{props.children}</p>
      {props.retry !== undefined && <Button type="button" variant="outline" size="sm" onClick={props.retry}>Try again</Button>}
      <Link to="/expenses" className="text-primary underline">Back to Expenses</Link>
    </div>
  );
}
const Empty = ({ children }: { children: string }): ReactElement => <p className="m-0 py-ds-3 text-small text-text-muted">{children}</p>;

function actionWords(action: string): string {
  const text = action.replace(/[._]+/g, " ").trim().toLowerCase();
  return text === "" ? action : text.charAt(0).toUpperCase() + text.slice(1);
}

/** /expenses/:id: the expense as a document, a rail of figures and actions, and Payments · Attachments · History. */
export function ExpenseViewPage(): ReactElement {
  const { id } = useParams();
  const location = useLocation();
  const { companyId } = useCurrentBusiness();
  const expense = useExpense(id);
  const suppliers = useSupplierNames(companyId);
  const categories = useCategoryNames(companyId);
  const projects = useProjectNames(companyId);
  const words = useMoneyWords(companyId);
  const [cancelling, setCancelling] = useState(false);
  const posted = ((location.state ?? {}) as { posted?: string }).posted;

  if (expense.isError) {
    const status = expense.error instanceof ApiError ? expense.error.status : 0;
    if (status === 404 || status === 400) return <Notice>This expense was not found.</Notice>;
    return <Notice retry={() => void expense.refetch()}>Could not open this expense. Try again.</Notice>;
  }
  const e = expense.data;
  if (e === undefined) {
    return (
      <div className="flex flex-col gap-ds-4">
        <span role="status" className="sr-only">Loading expense</span>
        <div aria-hidden="true" className="grid gap-ds-4 lg:grid-cols-[minmax(0,1fr)_280px]">
          <div className={`h-[320px] ${bar}`} />
          <div className={`h-48 ${bar}`} />
        </div>
      </div>
    );
  }
  const state = stateOf(e);
  const mark = state === "PAID" ? "PAID" : state === "CANCELLED" ? "CANCELLED" : null;
  const print = (): void => window.print();

  return (
    <div className="invoice-view-page flex flex-col gap-ds-4">
      {/* 11.3: every document page leads back to its list, in the same small style as Items & stock. */}
      <Link data-print="hide" to="/expenses" className={`w-fit rounded-sm text-small text-text-muted hover:text-text ${FOCUS_RING}`}>
        <span aria-hidden="true">‹ </span>Expenses
      </Link>
      <div data-print="hide" className="flex flex-wrap items-center gap-ds-3">
        <h1 className="m-0 text-h1">{e.number}</h1>
        <ExpenseStatusChip state={state} />
        <div className="ml-auto"><Button type="button" variant="outline" onClick={print}>Print</Button></div>
      </div>

      {posted !== undefined && (
        <section data-print="hide" aria-label="Posted" className="flex flex-col gap-ds-2 rounded-md border border-border bg-surface-sunken p-ds-4">
          <p role="status" className="m-0 text-body-medium">{posted} is posted. Add the receipt if you have it (optional).</p>
          <AttachmentDrop entityType="EXPENSE" entityId={e.id} />
        </section>
      )}

      <div className="grid items-start gap-ds-4 lg:grid-cols-[minmax(0,1fr)_280px]">
        <article aria-label={`Expense ${e.number}`} className="invoice-print-doc flex min-w-0 flex-col gap-ds-4 rounded-md border border-border bg-surface p-ds-6">
          {mark !== null && <div className="invoice-print-mark">{mark}</div>}
          <header className="flex flex-wrap items-start justify-between gap-ds-4">
            <div className="flex flex-col">
              <span className="text-caption text-text-muted">Expense</span>
              <span className="text-h2">{e.number}</span>
            </div>
            <dl className="m-0 flex flex-wrap gap-ds-6">
              <Fact label="Date">{formatDateShort(e.expenseDate) || "—"}</Fact>
            </dl>
          </header>
          <dl className="m-0 flex flex-wrap gap-ds-6">
            <Fact label="For">{e.description}</Fact>
            {e.supplierId !== null && <Fact label="Supplier">{suppliers.get(e.supplierId) ?? "—"}</Fact>}
            {e.categoryId !== null && <Fact label="Category">{categories.get(e.categoryId) ?? "—"}</Fact>}
            {e.projectId !== undefined && <Fact label="Project">{projects.get(e.projectId) ?? "—"}</Fact>}
          </dl>
          <div className="flex flex-wrap items-start justify-between gap-ds-6">
            <div className="flex min-w-[200px] flex-1 flex-col gap-ds-3">
              {e.paymentAccount === "CASH" ? (
                <section aria-label="Paid at the time" className="flex flex-col gap-1">
                  <p className="m-0 text-body-medium">Paid now</p>
                  <p className="m-0 text-small text-text-muted">
                    Paid from: {words.account(e.moneyAccount)} · Mode: {words.mode(e.paymentMode)}
                    {e.paymentReference ? ` · Reference: ${e.paymentReference}` : ""}
                  </p>
                </section>
              ) : (
                <p className="m-0 text-body-medium">On credit</p>
              )}
              {e.status === "CANCELLED" && (
                <p className="m-0 text-body-medium">
                  Cancelled — a reversal was posted.{e.cancellationReason ? ` Reason: ${e.cancellationReason}` : ""}
                </p>
              )}
            </div>
            <section aria-label="Totals" className="flex w-[320px] max-w-full flex-col gap-ds-2">
              <dl className="m-0 flex flex-col gap-ds-2">
                <Row label="Amount" paise={e.amountPaise} />
                {e.taxType !== "NONE" && (
                  <Row label={`GST ${bpToPercent(e.taxRateBasisPoints)}% (${e.taxType === "IGST" ? "IGST" : "CGST + SGST"})`} paise={e.taxPaise} />
                )}
                {e.roundOffPaise !== 0 && <Row label="Round off" paise={e.roundOffPaise} />}
                <Row label="Total" paise={e.totalPaise} strong />
              </dl>
            </section>
          </div>
        </article>
        <Rail e={e} onCancel={() => setCancelling(true)} />
      </div>

      <ExpenseTabs e={e} accountWords={words.account} modeWords={words.mode} />
      <CancelExpenseDialog id={e.id} number={e.number} open={cancelling} onOpenChange={setCancelling} />
    </div>
  );
}

function Rail({ e, onCancel }: { e: ExpenseRow; onCancel: () => void }): ReactElement {
  const queryClient = useQueryClient();
  const confirm = usePostingConfirm();
  const [problem, setProblem] = useState<string | null>(null);
  const [posting, setPosting] = useState(false);
  const draft = e.status === "DRAFT";
  const posted = e.status === "FINALIZED";
  const canPay = posted && e.balanceDuePaise > 0;

  async function post(): Promise<void> {
    if (posting) return;
    setPosting(true);
    setProblem(null);
    try {
      const done = await confirm.run((flags) => finalizeExpense(e.id, flags));
      if (done !== undefined) {
        await Promise.all([
          queryClient.invalidateQueries({ queryKey: expenseKey(e.id) }),
          queryClient.invalidateQueries({ queryKey: ["expenses"] }),
          queryClient.invalidateQueries({ queryKey: projectKeys.all }),
          queryClient.invalidateQueries({ queryKey: ["audit-events", e.id] }),
        ]);
      }
    } catch (err) {
      setProblem(err instanceof ApiError && err.status < 500 && err.status !== 0 ? err.message : "Something went wrong. Try again.");
    } finally {
      setPosting(false);
    }
  }

  return (
    <aside aria-label="Expense actions" data-print="hide" className="flex flex-col gap-ds-3 rounded-md border border-border bg-surface p-ds-4 lg:sticky lg:top-ds-4">
      <dl className="m-0 flex flex-col gap-ds-2">
        <div className="flex flex-col"><dt className="text-caption text-text-muted">Total</dt><dd className="m-0 text-h2"><MoneyText paise={e.totalPaise} withSign /></dd></div>
        {posted && (
          <>
            <div className="flex justify-between text-body"><dt>Paid</dt><dd className="m-0"><MoneyText paise={paidOf(e)} /></dd></div>
            <div className="flex justify-between text-body-medium"><dt>Balance</dt><dd className="m-0"><MoneyText paise={e.balanceDuePaise} /></dd></div>
          </>
        )}
      </dl>
      {problem !== null && <p role="alert" className="m-0 rounded-md border border-danger bg-danger-tint px-ds-3 py-ds-2 text-small text-danger">{problem}</p>}
      {draft && <Button type="button" disabled={posting} onClick={() => void post()}>{posting ? "Posting…" : "Post"}</Button>}
      {canPay && (
        <Tip label="Coming next">
          <span tabIndex={0} className="inline-flex" aria-label="Pay, coming next">
            <Button type="button" disabled aria-disabled="true" className="w-full">Pay</Button>
          </span>
        </Tip>
      )}
      {posted && <Button type="button" variant="outline" onClick={onCancel}>Cancel expense…</Button>}
      <Button type="button" variant="outline" onClick={() => window.print()}>Print</Button>
      {confirm.dialog}
    </aside>
  );
}

function ExpenseTabs(props: {
  e: ExpenseRow;
  accountWords: (code: string | null | undefined) => string;
  modeWords: (code: string | null | undefined) => string;
}): ReactElement {
  const { e } = props;
  const payments = useExpensePayments(e.id);
  const files = useAttachments("EXPENSE", e.id);
  const history = useAuditEvents(e.id);
  // A paid-now expense has no separate payment rows: it was paid when posted.
  return (
    <Tabs defaultValue="payments" data-print="hide">
      <TabsList aria-label="More about this expense">
        <TabsTrigger value="payments">Payments{payments.data !== undefined ? ` (${payments.data.length})` : ""}</TabsTrigger>
        <TabsTrigger value="attachments">Attachments{files.data !== undefined ? ` (${files.data.length})` : ""}</TabsTrigger>
        <TabsTrigger value="history">History</TabsTrigger>
      </TabsList>
      <TabsContent value="payments">
        {payments.isPending ? (
          <p role="status" className="m-0 py-ds-3 text-small text-text-muted">Loading payments…</p>
        ) : payments.isError ? (
          <p role="alert" className="m-0 py-ds-3 text-small text-danger">Could not load the payments. Try again.</p>
        ) : payments.data.length === 0 ? (
          <Empty>{e.paymentAccount === "CASH" && e.status !== "DRAFT" ? "Paid when it was posted. No separate payments." : "No payments made yet."}</Empty>
        ) : (
          <table className="w-full border-collapse">
            <caption className="sr-only">Payments made on this expense</caption>
            <thead>
              <tr>
                <th scope="col" className={TH}>Date</th>
                <th scope="col" className={`${TH} text-right`}>Amount</th>
                <th scope="col" className={TH}>Paid from</th>
                <th scope="col" className={TH}>Mode</th>
                <th scope="col" className={TH}>Reference</th>
                <th scope="col" className={TH}>Status</th>
              </tr>
            </thead>
            <tbody>
              {payments.data.map((p) => (
                <tr key={p.id} className={p.cancelledAt !== null ? "text-text-muted" : ""}>
                  <td className={`${TD} tabular-nums`}>{formatDateShort(p.paidAt)}</td>
                  <td className={`${TD} text-right`}><MoneyText paise={p.amountPaise} /></td>
                  <td className={TD}>{props.accountWords(p.moneyAccount)}</td>
                  <td className={TD}>{props.modeWords(p.paymentMode)}</td>
                  <td className={TD}>{p.paymentReference ?? "—"}</td>
                  <td className={TD}>{p.cancelledAt !== null ? `Cancelled ${formatDateShort(p.cancelledAt)}` : "Paid"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </TabsContent>
      <TabsContent value="attachments" className="flex flex-col gap-ds-3">
        <AttachmentDrop entityType="EXPENSE" entityId={e.id} />
        <AttachmentList entityType="EXPENSE" entityId={e.id} />
      </TabsContent>
      <TabsContent value="history">
        {history.isPending ? (
          <p role="status" className="m-0 py-ds-3 text-small text-text-muted">Loading the history…</p>
        ) : history.isError ? (
          <Empty>The history of this expense could not be loaded.</Empty>
        ) : history.data.length === 0 ? (
          <Empty>No history recorded yet.</Empty>
        ) : (
          <ul className="m-0 flex list-none flex-col p-0">
            {history.data.map((a: AuditRow, i: number) => (
              <li key={`${a.occurredAt}-${i}`} className="flex h-9 items-center gap-ds-4 border-b border-border text-body">
                <span className="w-[140px] text-small text-text-muted tabular-nums">{formatDateShort(a.occurredAt)}</span>
                <span>{actionWords(a.action)}</span>
              </li>
            ))}
          </ul>
        )}
      </TabsContent>
    </Tabs>
  );
}
