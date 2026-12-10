import type { ReactElement } from "react";
import { AttachmentDrop } from "@/components/ui/attachment-drop";
import { AttachmentList, useAttachments } from "@/components/ui/attachment-list";
import { MoneyText } from "@/components/ui/money-text";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { formatDateShort } from "../../../lib/date-entry.js";
import { useAuditEvents, type AuditRow } from "../../invoices/view/api.js";
import { useBillPayments, useBillReturns, type BillStatus } from "../api.js";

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

/** "PURCHASE_BILL_FINALIZED" or "purchase_bill.finalized" -> "Purchase bill finalized". */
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

const RETURN_WORDS: Record<BillStatus, string> = { DRAFT: "Draft", FINALIZED: "Posted", CANCELLED: "Cancelled" };

/** Payments, debit notes, attachments and history of one bill. */
export function BillTabs(props: {
  billId: string;
  accountWords: (code: string | null | undefined) => string;
  modeWords: (code: string | null | undefined) => string;
}): ReactElement {
  const { billId } = props;
  const payments = useBillPayments(billId);
  const returns = useBillReturns(billId);
  const files = useAttachments("PURCHASE_BILL", billId);
  const history = useAuditEvents(billId);

  return (
    <Tabs defaultValue="payments" data-print="hide">
      <TabsList aria-label="More about this bill">
        <TabsTrigger value="payments">{withCount("Payments", payments.data?.length)}</TabsTrigger>
        <TabsTrigger value="returns">{withCount("Debit notes", returns.data?.length)}</TabsTrigger>
        <TabsTrigger value="attachments">{withCount("Attachments", files.data?.length)}</TabsTrigger>
        <TabsTrigger value="history">History</TabsTrigger>
      </TabsList>

      <TabsContent value="payments">
        {payments.isPending ? (
          <Loading what="payments" />
        ) : payments.isError ? (
          <Failed what="the payments" />
        ) : payments.data.length === 0 ? (
          <Empty>No payments made yet.</Empty>
        ) : (
          <table className="w-full border-collapse">
            <caption className="sr-only">Payments made on this bill</caption>
            <thead>
              <tr>
                <th scope="col" className={TH}>Date</th>
                <th scope="col" className={`${TH} text-right`}>Amount</th>
                <th scope="col" className={TH}>Account</th>
                <th scope="col" className={TH}>Mode</th>
                <th scope="col" className={TH}>Reference</th>
                <th scope="col" className={TH}>Status</th>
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
                  <td className={TD}>{p.cancelledAt !== null ? `Cancelled ${formatDateShort(p.cancelledAt)}` : "Paid"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </TabsContent>

      <TabsContent value="returns">
        {returns.isPending ? (
          <Loading what="debit notes" />
        ) : returns.isError ? (
          <Failed what="the debit notes" />
        ) : returns.data.length === 0 ? (
          <Empty>No debit notes on this bill.</Empty>
        ) : (
          <table className="w-full border-collapse">
            <caption className="sr-only">Debit notes on this bill</caption>
            <thead>
              <tr>
                <th scope="col" className={TH}>Number</th>
                <th scope="col" className={TH}>Date</th>
                <th scope="col" className={`${TH} text-right`}>Amount</th>
                <th scope="col" className={TH}>Status</th>
              </tr>
            </thead>
            <tbody>
              {returns.data.map((r) => (
                <tr key={r.id} className={r.status === "CANCELLED" ? "text-text-muted" : ""}>
                  <td className={TD}>{r.number}</td>
                  <td className={`${TD} tabular-nums`}>{formatDateShort(r.returnDate)}</td>
                  <td className={`${TD} text-right`}>
                    <MoneyText paise={r.status === "FINALIZED" ? r.postedValuePaise : r.valuePaise} />
                  </td>
                  <td className={TD}>{RETURN_WORDS[r.status]}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </TabsContent>

      <TabsContent value="attachments" className="flex flex-col gap-ds-3">
        <AttachmentDrop entityType="PURCHASE_BILL" entityId={billId} />
        <AttachmentList entityType="PURCHASE_BILL" entityId={billId} />
      </TabsContent>

      <TabsContent value="history">
        {history.isPending ? (
          <Loading what="the history" />
        ) : history.isError ? (
          <Empty>The full history of this bill appears here in a later update.</Empty>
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
