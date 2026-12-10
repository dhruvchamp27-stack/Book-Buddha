import { useState, type ReactElement } from "react";
import { useLocation, useParams } from "react-router";
import { AttachmentDrop } from "@/components/ui/attachment-drop";
import { AttachmentList } from "@/components/ui/attachment-list";
import { Button } from "@/components/ui/button";
import { MoneyText } from "@/components/ui/money-text";
import { useCurrentBusiness } from "../../../app/BusinessSwitcher.js";
import { formatDateShort } from "../../../lib/date-entry.js";
import { useAccountNames, useTransfer } from "./api.js";
import { CancelMovementDialog } from "./CancelMovementDialog.js";
import { Fact, StatusChip } from "./parts.js";
import { MovementNotice, MovementSkeleton } from "./VoucherViewPage.js";

/** /banking/transfers/:id: the transfer as a read-only document. No edit, no delete: cancel posts a reversal. */
export function TransferViewPage(): ReactElement {
  const { id } = useParams();
  const location = useLocation();
  const { companyId } = useCurrentBusiness();
  const transfer = useTransfer(companyId, id);
  const nameOf = useAccountNames(companyId);
  const [cancelling, setCancelling] = useState(false);
  const posted = ((location.state ?? {}) as { posted?: string }).posted;

  if (transfer.isError) return <MovementNotice retry={() => void transfer.refetch()}>Could not open this transfer. Try again.</MovementNotice>;
  if (transfer.isPending) return <MovementSkeleton />;
  const t = transfer.data;
  if (t === null) return <MovementNotice>This transfer was not found.</MovementNotice>;

  return (
    <div className="flex min-w-0 flex-col gap-ds-4">
      <div className="flex flex-wrap items-center gap-ds-3">
        <h1 className="m-0 text-h1">{t.number}</h1>
        <StatusChip status={t.status} />
        <div className="ml-auto flex gap-ds-2">
          <Button type="button" variant="outline" onClick={() => window.print()}>Print</Button>
          {t.status === "POSTED" && <Button type="button" variant="outline" onClick={() => setCancelling(true)}>Cancel transfer…</Button>}
        </div>
      </div>

      {posted !== undefined && t.status === "POSTED" && <p role="status" className="m-0 rounded-md border border-border bg-surface-sunken px-ds-4 py-ds-3 text-body-medium">{posted} is posted.</p>}
      {t.status === "CANCELLED" && (
        <p role="status" className="m-0 rounded-md border border-border bg-surface-sunken px-ds-4 py-ds-3 text-body">
          <span className="text-body-medium">Cancelled{t.cancelledAt !== null ? ` on ${formatDateShort(t.cancelledAt)}` : ""}. A reversal was posted.</span>
          {t.cancellationReason !== null && t.cancellationReason !== "" ? ` Reason: ${t.cancellationReason}` : ""}
        </p>
      )}

      <article aria-label={`Transfer ${t.number}`} className="flex min-w-0 flex-col gap-ds-4 rounded-md border border-border bg-surface p-ds-6">
        <header className="flex flex-wrap items-start justify-between gap-ds-4">
          <div className="flex flex-col">
            <span className="text-caption text-text-muted">Transfer</span>
            <span className="text-h2">{t.number}</span>
          </div>
          <dl className="m-0 flex flex-wrap gap-ds-6">
            <Fact label="Date">{formatDateShort(t.transferDate) || "—"}</Fact>
            <Fact label="From">{nameOf(t.fromAccount)}</Fact>
            <Fact label="To">{nameOf(t.toAccount)}</Fact>
            {t.paymentMode !== null && <Fact label="Mode">{t.paymentMode}</Fact>}
            {t.paymentReference !== null && t.paymentReference !== "" && <Fact label="Reference">{t.paymentReference}</Fact>}
          </dl>
        </header>
        <div className="flex justify-end">
          <dl className="m-0 flex w-[320px] max-w-full items-baseline justify-between gap-ds-4 border-t border-border pt-ds-2 text-body-medium">
            <dt>Amount moved</dt>
            <dd className="m-0 text-h2"><MoneyText paise={t.amountPaise} withSign /></dd>
          </dl>
        </div>
        {t.memo !== null && t.memo !== "" && <p className="m-0 text-body"><span className="text-caption text-text-muted">Memo: </span>{t.memo}</p>}
      </article>

      <section aria-labelledby="files-heading" className="flex min-w-0 flex-col gap-ds-3 rounded-md border border-border bg-surface p-ds-6 print:hidden">
        <h2 id="files-heading" className="m-0 text-h3">Files</h2>
        <p className="m-0 text-small text-text-muted">Keep the transfer slip or bank advice here. Files are kept even if the transfer is cancelled.</p>
        <AttachmentDrop entityType="INTERNAL_TRANSFER" entityId={t.id} />
        <AttachmentList entityType="INTERNAL_TRANSFER" entityId={t.id} />
      </section>

      <CancelMovementDialog kind="transfer" id={t.id} number={t.number} open={cancelling} onOpenChange={setCancelling} />
    </div>
  );
}
