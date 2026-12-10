import { useState, type ReactElement, type ReactNode } from "react";
import { Link, useLocation, useParams } from "react-router";
import { AttachmentDrop } from "@/components/ui/attachment-drop";
import { AttachmentList } from "@/components/ui/attachment-list";
import { Button } from "@/components/ui/button";
import { MoneyText } from "@/components/ui/money-text";
import { useCurrentBusiness } from "../../../app/BusinessSwitcher.js";
import { formatDateShort } from "../../../lib/date-entry.js";
import { useAccountNames, useVoucher } from "./api.js";
import { CancelMovementDialog } from "./CancelMovementDialog.js";
import { BAR, Fact, StatusChip, TD, TH } from "./parts.js";

export function MovementNotice(props: { children: ReactNode; retry?: (() => void) | undefined }): ReactElement {
  return (
    <div className="flex flex-col items-start gap-ds-3">
      <p role="status" className="m-0 rounded-md border border-border bg-surface-sunken px-ds-4 py-ds-3 text-body">{props.children}</p>
      {props.retry !== undefined && <Button type="button" variant="outline" size="sm" onClick={props.retry}>Try again</Button>}
      <Link to="/banking/movements" className="text-primary underline">Back to Transfers and vouchers</Link>
    </div>
  );
}

export function MovementSkeleton(): ReactElement {
  return (
    <div className="flex flex-col gap-ds-4">
      <span role="status" className="sr-only">Loading</span>
      <div aria-hidden="true" className={`h-[240px] ${BAR}`} />
    </div>
  );
}

/** /banking/vouchers/:id: the voucher as a read-only document. No edit, no delete: cancel posts a reversal. */
export function VoucherViewPage(): ReactElement {
  const { id } = useParams();
  const location = useLocation();
  const { companyId } = useCurrentBusiness();
  const voucher = useVoucher(companyId, id);
  const nameOf = useAccountNames(companyId);
  const [cancelling, setCancelling] = useState(false);
  const posted = ((location.state ?? {}) as { posted?: string }).posted;

  if (voucher.isError) return <MovementNotice retry={() => void voucher.refetch()}>Could not open this voucher. Try again.</MovementNotice>;
  if (voucher.isPending) return <MovementSkeleton />;
  const v = voucher.data;
  if (v === null) return <MovementNotice>This voucher was not found.</MovementNotice>;

  const receipt = v.kind === "RECEIPT";
  const title = receipt ? "Receipt voucher" : "Payment voucher";
  return (
    <div className="flex min-w-0 flex-col gap-ds-4">
      <div className="flex flex-wrap items-center gap-ds-3">
        <h1 className="m-0 text-h1">{v.number}</h1>
        <StatusChip status={v.status} />
        <div className="ml-auto flex gap-ds-2">
          <Button type="button" variant="outline" onClick={() => window.print()}>Print</Button>
          {v.status === "POSTED" && <Button type="button" variant="outline" onClick={() => setCancelling(true)}>Cancel voucher…</Button>}
        </div>
      </div>

      {posted !== undefined && v.status === "POSTED" && <p role="status" className="m-0 rounded-md border border-border bg-surface-sunken px-ds-4 py-ds-3 text-body-medium">{posted} is posted.</p>}
      {v.status === "CANCELLED" && (
        <p role="status" className="m-0 rounded-md border border-border bg-surface-sunken px-ds-4 py-ds-3 text-body">
          <span className="text-body-medium">Cancelled{v.cancelledAt !== null ? ` on ${formatDateShort(v.cancelledAt)}` : ""}. A reversal was posted.</span>
          {v.cancellationReason !== null && v.cancellationReason !== "" ? ` Reason: ${v.cancellationReason}` : ""}
        </p>
      )}

      <article aria-label={`${title} ${v.number}`} className="flex min-w-0 flex-col gap-ds-4 rounded-md border border-border bg-surface p-ds-6">
        <header className="flex flex-wrap items-start justify-between gap-ds-4">
          <div className="flex flex-col">
            <span className="text-caption text-text-muted">{title}</span>
            <span className="text-h2">{v.number}</span>
          </div>
          <dl className="m-0 flex flex-wrap gap-ds-6">
            <Fact label="Date">{formatDateShort(v.voucherDate) || "—"}</Fact>
            <Fact label={receipt ? "Paid into" : "Paid from"}>{nameOf(v.moneyAccount)}</Fact>
            {v.partyName !== null && v.partyName !== "" && <Fact label={receipt ? "Received from" : "Paid to"}>{v.partyName}</Fact>}
            {v.paymentMode !== null && <Fact label="Mode">{v.paymentMode}</Fact>}
            {v.paymentReference !== null && v.paymentReference !== "" && <Fact label="Reference">{v.paymentReference}</Fact>}
          </dl>
        </header>

        <table className="w-full border-collapse">
          <caption className="sr-only">Lines of {v.number}</caption>
          <thead>
            <tr>
              <th scope="col" className={`${TH} w-[40px]`}>#</th>
              <th scope="col" className={`${TH} w-[260px]`}>Account</th>
              <th scope="col" className={TH}>Description</th>
              <th scope="col" className={`${TH} w-[140px] text-right`}>Amount</th>
            </tr>
          </thead>
          <tbody>
            {v.lines.map((l) => (
              <tr key={l.lineNo}>
                <td className={`${TD} tabular-nums text-text-muted`}>{l.lineNo}</td>
                <td className={TD}>{nameOf(l.account)}</td>
                <td className={TD}>{l.description ?? "—"}</td>
                <td className={`${TD} text-right`}><MoneyText paise={l.amountPaise} /></td>
              </tr>
            ))}
          </tbody>
        </table>

        <div className="flex justify-end">
          <dl className="m-0 flex w-[320px] max-w-full items-baseline justify-between gap-ds-4 border-t border-border pt-ds-2 text-body-medium">
            <dt>Total</dt>
            <dd className="m-0 text-h2"><MoneyText paise={v.totalPaise} withSign /></dd>
          </dl>
        </div>

        {v.narration !== null && v.narration !== "" && <p className="m-0 text-body"><span className="text-caption text-text-muted">Memo: </span>{v.narration}</p>}
      </article>

      <section aria-labelledby="files-heading" className="flex min-w-0 flex-col gap-ds-3 rounded-md border border-border bg-surface p-ds-6 print:hidden">
        <h2 id="files-heading" className="m-0 text-h3">Files</h2>
        <p className="m-0 text-small text-text-muted">Keep the receipt, bank advice or bill behind this voucher here. Files are kept even if the voucher is cancelled.</p>
        <AttachmentDrop entityType="VOUCHER" entityId={v.id} />
        <AttachmentList entityType="VOUCHER" entityId={v.id} />
      </section>

      <CancelMovementDialog kind="voucher" id={v.id} number={v.number} open={cancelling} onOpenChange={setCancelling} />
    </div>
  );
}
