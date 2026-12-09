import { useState, type ReactElement } from "react";
import { Link } from "react-router";
import { MoneyText } from "@/components/ui/money-text";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { formatDateShort } from "../../../lib/date-entry.js";
import { formatRupees } from "../../../lib/format.js";
import { useReturnHistory, useSupplierRefunds, type SupplierRefundRecord } from "../api.js";
import { CancelSupplierRefundDialog } from "../CancelSupplierRefundDialog.js";

const TH = "h-9 border-b border-border px-ds-2 text-left text-caption font-semibold text-text-muted";
const TD = "h-9 border-b border-border px-ds-2 text-body";

const Loading = ({ what }: { what: string }): ReactElement => (
  <p role="status" className="m-0 py-ds-3 text-small text-text-muted">Loading {what}…</p>
);
const Failed = ({ what }: { what: string }): ReactElement => (
  <p role="alert" className="m-0 py-ds-3 text-small text-danger">Could not load {what}. Try again.</p>
);
const Empty = ({ children }: { children: string }): ReactElement => <p className="m-0 py-ds-3 text-small text-text-muted">{children}</p>;

/** "purchase_return.finalized" -> "Purchase return finalized". */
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

/** Refunds received, attachments and history of one supplier return. */
export function SupplierReturnTabs(props: {
  returnId: string;
  billId: string;
  accountWords: (code: string | null | undefined) => string;
  modeWords: (code: string | null | undefined) => string;
}): ReactElement {
  const { returnId } = props;
  const refunds = useSupplierRefunds(returnId);
  const history = useReturnHistory(returnId);
  const [cancelling, setCancelling] = useState<SupplierRefundRecord | null>(null);

  return (
    <Tabs defaultValue="refunds" data-print="hide">
      <TabsList aria-label="More about this debit note">
        <TabsTrigger value="refunds">{refunds.data === undefined ? "Refunds" : `Refunds (${refunds.data.length})`}</TabsTrigger>
        <TabsTrigger value="attachments">Attachments</TabsTrigger>
        <TabsTrigger value="history">History</TabsTrigger>
      </TabsList>

      <TabsContent value="refunds">
        {refunds.isPending ? (
          <Loading what="refunds" />
        ) : refunds.isError ? (
          <Failed what="the refunds" />
        ) : refunds.data.length === 0 ? (
          <Empty>No refunds received on this debit note.</Empty>
        ) : (
          <table className="w-full border-collapse">
            <caption className="sr-only">Refunds received on this debit note</caption>
            <thead>
              <tr>
                <th scope="col" className={TH}>Date</th>
                <th scope="col" className={`${TH} text-right`}>Amount</th>
                <th scope="col" className={TH}>Received into</th>
                <th scope="col" className={TH}>Mode</th>
                <th scope="col" className={TH}>Reference</th>
                <th scope="col" className={TH}>Status</th>
                <th scope="col" className={TH}><span className="sr-only">Actions</span></th>
              </tr>
            </thead>
            <tbody>
              {refunds.data.map((r) => (
                <tr key={r.id} className={r.cancelledOn !== null ? "text-text-muted" : ""}>
                  <td className={`${TD} tabular-nums`}>{formatDateShort(r.date)}</td>
                  <td className={`${TD} text-right`}><MoneyText paise={r.amountPaise} /></td>
                  <td className={TD}>{props.accountWords(r.moneyAccount)}</td>
                  <td className={TD}>{props.modeWords(r.paymentMode)}</td>
                  <td className={TD}>{r.paymentReference ?? "—"}</td>
                  <td className={TD}>{r.cancelledOn !== null ? `Cancelled ${formatDateShort(r.cancelledOn)}` : "Received"}</td>
                  <td className={`${TD} text-right`}>
                    {r.cancelledOn === null && (
                      <Button type="button" variant="outline" size="sm" aria-label={`Cancel refund of ${formatRupees(r.amountPaise)} received on ${formatDateShort(r.date)}`} onClick={() => setCancelling(r)}>
                        Cancel refund…
                      </Button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </TabsContent>

      <TabsContent value="attachments">
        <p className="m-0 py-ds-3 text-small text-text-muted">
          Files cannot be attached to a debit note yet. Attach them to the{" "}
          <Link to={`/bills/${props.billId}`} className="text-primary underline">bill</Link>.
        </p>
      </TabsContent>

      <TabsContent value="history">
        {history.isPending ? (
          <Loading what="the history" />
        ) : history.isError ? (
          <Failed what="the history" />
        ) : history.data.length === 0 ? (
          <Empty>No history recorded yet.</Empty>
        ) : (
          <ul className="m-0 flex list-none flex-col p-0">
            {history.data.map((e, i) => (
              <li key={`${e.occurredAt}-${i}`} className="flex h-9 items-center gap-ds-4 border-b border-border text-body">
                <span className="w-[140px] text-small text-text-muted tabular-nums">{whenWords(e.occurredAt)}</span>
                <span>{actionWords(e.action)}</span>
              </li>
            ))}
          </ul>
        )}
      </TabsContent>
      {cancelling !== null && <CancelSupplierRefundDialog refund={cancelling} open onOpenChange={(o) => !o && setCancelling(null)} />}
    </Tabs>
  );
}
