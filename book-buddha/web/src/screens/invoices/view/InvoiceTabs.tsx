import type { ReactElement, ReactNode } from "react";
import { Link } from "react-router";
import { AttachmentDrop } from "@/components/ui/attachment-drop";
import { AttachmentList, useAttachments } from "@/components/ui/attachment-list";
import { MoneyText } from "@/components/ui/money-text";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { formatDateShort } from "../../../lib/date-entry.js";
import { useAuditEvents, useCreditNotes, usePayments, type AuditRow, type PaymentRow } from "./api.js";

const TH = "h-9 border-b border-border px-ds-2 text-left text-caption font-semibold text-text-muted";
const TD = "h-9 border-b border-border px-ds-2 text-body";

function Loading({ what }: { what: string }): ReactElement {
  return (
    <p role="status" className="m-0 py-ds-3 text-small text-text-muted">
      Loading {what}…
    </p>
  );
}
function Failed({ what }: { what: string }): ReactElement {
  return (
    <p role="alert" className="m-0 py-ds-3 text-small text-danger">
      Could not load {what}. Try again.
    </p>
  );
}
function Empty({ children }: { children: string }): ReactElement {
  return <p className="m-0 py-ds-3 text-small text-text-muted">{children}</p>;
}

const withCount = (label: string, n: number | undefined): string => (n === undefined ? label : `${label} (${n})`);

/** "INVOICE_FINALIZED" or "invoice.finalized" -> "Invoice finalized". */
function actionWords(action: string): string {
  const text = action.replace(/[._]+/g, " ").trim().toLowerCase();
  return text === "" ? action : text.charAt(0).toUpperCase() + text.slice(1);
}

function whenWords(iso: string): string {
  const date = formatDateShort(iso);
  const d = new Date(iso);
  const time = Number.isNaN(d.getTime()) ? "" : d.toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" });
  return [date, time].filter((x) => x !== "").join(" ");
}

/**
 * Payments, credit notes, attachments and history of one invoice.
 * `paymentActions` is the slot slice 5.2 uses for "Cancel payment" on each receipt row.
 */
export function InvoiceTabs(props: {
  invoiceId: string;
  accountWords: (code: string | null | undefined) => string;
  modeWords: (code: string | null | undefined) => string;
  paymentActions?: ((payment: PaymentRow) => ReactNode) | undefined;
}): ReactElement {
  const { invoiceId } = props;
  const payments = usePayments(invoiceId);
  const notes = useCreditNotes(invoiceId);
  const files = useAttachments("INVOICE", invoiceId);
  const history = useAuditEvents(invoiceId);
  const slot = props.paymentActions;

  return (
    <Tabs defaultValue="payments" data-print="hide">
      <TabsList aria-label="More about this invoice">
        <TabsTrigger value="payments">{withCount("Payments", payments.data?.length)}</TabsTrigger>
        <TabsTrigger value="credit-notes">{withCount("Credit notes", notes.data?.length)}</TabsTrigger>
        <TabsTrigger value="attachments">{withCount("Attachments", files.data?.length)}</TabsTrigger>
        <TabsTrigger value="history">History</TabsTrigger>
      </TabsList>

      <TabsContent value="payments">
        {payments.isPending ? (
          <Loading what="payments" />
        ) : payments.isError ? (
          <Failed what="the payments" />
        ) : payments.data.length === 0 ? (
          <Empty>No payments received yet.</Empty>
        ) : (
          <table className="w-full border-collapse">
            <caption className="sr-only">Payments received on this invoice</caption>
            <thead>
              <tr>
                <th scope="col" className={TH}>Date</th>
                <th scope="col" className={`${TH} text-right`}>Amount</th>
                <th scope="col" className={TH}>Account</th>
                <th scope="col" className={TH}>Mode</th>
                <th scope="col" className={TH}>Reference</th>
                <th scope="col" className={TH}>Status</th>
                {slot !== undefined && <th scope="col" className={TH}><span className="sr-only">Actions</span></th>}
              </tr>
            </thead>
            <tbody>
              {payments.data.map((p) => (
                <tr key={p.id} className={p.cancelledAt !== null ? "text-text-muted" : ""}>
                  <td className={`${TD} tabular-nums`}>{formatDateShort(p.paidAt)}</td>
                  <td className={`${TD} text-right`}>
                    <MoneyText paise={p.amountPaise} />
                  </td>
                  <td className={TD}>{props.accountWords(p.moneyAccount)}</td>
                  <td className={TD}>{props.modeWords(p.paymentMode)}</td>
                  <td className={TD}>{p.paymentReference ?? "—"}</td>
                  <td className={TD}>{p.cancelledAt !== null ? `Cancelled ${formatDateShort(p.cancelledAt)}` : "Received"}</td>
                  {slot !== undefined && <td className={TD}>{slot(p)}</td>}
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </TabsContent>

      <TabsContent value="credit-notes">
        {notes.isPending ? (
          <Loading what="credit notes" />
        ) : notes.isError ? (
          <Failed what="the credit notes" />
        ) : notes.data.length === 0 ? (
          <Empty>No credit notes on this invoice.</Empty>
        ) : (
          <table className="w-full border-collapse">
            <caption className="sr-only">Credit notes on this invoice</caption>
            <thead>
              <tr>
                <th scope="col" className={TH}>Number</th>
                <th scope="col" className={TH}>Date</th>
                <th scope="col" className={`${TH} text-right`}>Total</th>
                <th scope="col" className={TH}>Status</th>
              </tr>
            </thead>
            <tbody>
              {notes.data.map((n) => (
                <tr key={n.id}>
                  <td className={TD}>
                    <Link to={`/credit-notes/${n.id}`} className="text-primary underline">
                      {n.number}
                    </Link>
                  </td>
                  <td className={`${TD} tabular-nums`}>{formatDateShort(n.createdAt)}</td>
                  <td className={`${TD} text-right`}>
                    <MoneyText paise={n.totalPaise} />
                  </td>
                  <td className={TD}>{n.status === "DRAFT" ? "Draft" : n.status === "CANCELLED" ? "Cancelled" : "Issued"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </TabsContent>

      <TabsContent value="attachments" className="flex flex-col gap-ds-3">
        <AttachmentDrop entityType="INVOICE" entityId={invoiceId} />
        <AttachmentList entityType="INVOICE" entityId={invoiceId} />
      </TabsContent>

      <TabsContent value="history">
        {history.isPending ? (
          <Loading what="the history" />
        ) : history.isError ? (
          <Empty>The full history of this invoice appears here in a later update.</Empty>
        ) : history.data.length === 0 ? (
          <Empty>No history recorded yet.</Empty>
        ) : (
          <ul className="m-0 flex list-none flex-col p-0">
            {history.data.map((e: AuditRow, i: number) => (
              <li key={`${e.occurredAt}-${i}`} className="flex h-9 items-center gap-ds-4 border-b border-border text-body">
                <span className="w-[140px] text-small text-text-muted tabular-nums">{whenWords(e.occurredAt)}</span>
                <span>{actionWords(e.action)}</span>
              </li>
            ))}
          </ul>
        )}
      </TabsContent>
    </Tabs>
  );
}
