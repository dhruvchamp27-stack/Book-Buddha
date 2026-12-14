import type { ReactElement } from "react";
import { Link } from "react-router";
import { Button } from "@/components/ui/button";
import { formatDateShort } from "../../../lib/date-entry.js";
import { useSubscriptionDeliveries, type DeliveryLine } from "./api.js";

const TH = "h-9 border-b border-border px-ds-2 text-left text-caption font-semibold text-text-muted";
const TD = "h-9 border-b border-border px-ds-2 text-body";
const STATUS_WORDS: Record<DeliveryLine["challans"][number]["status"], string> = { DRAFT: "Draft", FINALIZED: "Finalized", CANCELLED: "Cancelled" };

/** What has been delivered on a subscription invoice: Ordered, Delivered and Pending copies per magazine, and its challans. Figures are the server's. */
export function SubscriptionDeliveries(props: { invoiceId: string; finalized: boolean }): ReactElement {
  const q = useSubscriptionDeliveries(props.invoiceId, true);
  return (
    <section aria-label="Deliveries" data-print="hide" className="flex flex-col gap-ds-3 rounded-md border border-border bg-surface p-ds-4">
      <div className="flex flex-wrap items-center justify-between gap-ds-3">
        <h2 className="m-0 text-h2">Deliveries</h2>
        {props.finalized && (
          <Button asChild variant="outline" size="sm">
            <Link to={`/challans/new?invoiceId=${encodeURIComponent(props.invoiceId)}`}>New challan</Link>
          </Button>
        )}
      </div>
      {q.isPending && <p role="status" className="m-0 text-small text-text-muted">Loading deliveries…</p>}
      {q.isError && <p role="alert" className="m-0 text-small text-danger">Could not load deliveries. Try again.</p>}
      {q.data !== undefined && q.data.length === 0 && <p className="m-0 text-small text-text-muted">No subscription lines.</p>}
      {q.data !== undefined && q.data.length > 0 && (
        <table className="w-full border-collapse">
          <caption className="sr-only">Deliveries</caption>
          <thead>
            <tr>
              <th scope="col" className={TH}>Magazine</th>
              <th scope="col" className={`${TH} w-28 text-right`}>Ordered</th>
              <th scope="col" className={`${TH} w-28 text-right`}>Delivered</th>
              <th scope="col" className={`${TH} w-28 text-right`}>Pending</th>
            </tr>
          </thead>
          <tbody>
            {q.data.flatMap((line) => [
              <tr key={line.invoiceLineId}>
                <td className={TD}>{line.itemName}</td>
                <td className={`${TD} text-right tabular-nums`}>{line.ordered}</td>
                <td className={`${TD} text-right tabular-nums`}>{line.delivered}</td>
                <td className={`${TD} text-right tabular-nums`}>{line.pending}</td>
              </tr>,
              ...line.challans.map((c) => (
                <tr key={`${line.invoiceLineId}-${c.id}`} className="text-small text-text-muted">
                  <td className={`${TD} pl-ds-6`} colSpan={4}>
                    <Link to={`/challans/${c.id}`} className="text-primary underline">{c.number}</Link>
                    {` · ${formatDateShort(c.challanDate)} · ${c.copies} ${c.copies === 1 ? "copy" : "copies"} · `}
                    <span>{STATUS_WORDS[c.status]}</span>
                  </td>
                </tr>
              )),
            ])}
          </tbody>
        </table>
      )}
    </section>
  );
}
