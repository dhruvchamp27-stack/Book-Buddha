import { useMemo, useState, type ReactElement } from "react";
import { Link } from "react-router";
import { AttachmentDrop } from "@/components/ui/attachment-drop";
import { AttachmentList, useAttachments } from "@/components/ui/attachment-list";
import { MoneyText } from "@/components/ui/money-text";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { formatDateShort } from "../../lib/date-entry.js";
import { formatRupees } from "../../lib/format.js";
import { useInvoices } from "../invoices/api.js";
import { CancelRefundDialog } from "../credits/CancelRefundDialog.js";
import { UndoUseDialog } from "../credits/UndoUseDialog.js";
import { useApplications, useRefunds, type ApplicationRecord, type RefundRecord } from "./api.js";

const TH = "h-9 border-b border-border px-ds-2 text-left text-caption font-semibold text-text-muted";
const TD = "h-9 border-b border-border px-ds-2 text-body";

const Loading = ({ what }: { what: string }): ReactElement => (
  <p role="status" className="m-0 py-ds-3 text-small text-text-muted">Loading {what}…</p>
);
const Failed = ({ what }: { what: string }): ReactElement => (
  <p role="alert" className="m-0 py-ds-3 text-small text-danger">Could not load {what}. Try again.</p>
);
const Empty = ({ children }: { children: string }): ReactElement => <p className="m-0 py-ds-3 text-small text-text-muted">{children}</p>;
const withCount = (label: string, n: number | undefined): string => (n === undefined ? label : `${label} (${n})`);

/** Refunds paid, uses on invoices and attachments of one credit note. */
export function CreditNoteTabs(props: {
  noteId: string;
  accountWords: (code: string | null | undefined) => string;
  modeWords: (code: string | null | undefined) => string;
}): ReactElement {
  const { noteId } = props;
  const refunds = useRefunds(noteId);
  const uses = useApplications(noteId);
  const files = useAttachments("CREDIT_NOTE", noteId);
  const invoices = useInvoices({ businessId: undefined });
  const [cancelling, setCancelling] = useState<RefundRecord | null>(null);
  const [undoing, setUndoing] = useState<ApplicationRecord | null>(null);
  const numbers = useMemo(() => new Map((invoices.data ?? []).map((i) => [i.id, i.number])), [invoices.data]);

  return (
    <Tabs defaultValue="refunds" data-print="hide">
      <TabsList aria-label="More about this credit note">
        <TabsTrigger value="refunds">{withCount("Refunds", refunds.data?.length)}</TabsTrigger>
        <TabsTrigger value="uses">{withCount("Uses", uses.data?.length)}</TabsTrigger>
        <TabsTrigger value="attachments">{withCount("Attachments", files.data?.length)}</TabsTrigger>
      </TabsList>

      <TabsContent value="refunds">
        {refunds.isPending ? (
          <Loading what="refunds" />
        ) : refunds.isError ? (
          <Failed what="the refunds" />
        ) : refunds.data.length === 0 ? (
          <Empty>No refunds paid on this credit note.</Empty>
        ) : (
          <table className="w-full border-collapse">
            <caption className="sr-only">Refunds paid on this credit note</caption>
            <thead>
              <tr>
                <th scope="col" className={TH}>Date</th>
                <th scope="col" className={`${TH} text-right`}>Amount</th>
                <th scope="col" className={TH}>Paid from</th>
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
                  <td className={TD}>{r.cancelledOn !== null ? `Cancelled ${formatDateShort(r.cancelledOn)}` : "Paid"}</td>
                  <td className={`${TD} text-right`}>
                    {r.cancelledOn === null && (
                      <Button type="button" variant="outline" size="sm" aria-label={`Cancel refund of ${formatRupees(r.amountPaise)} paid on ${formatDateShort(r.date)}`} onClick={() => setCancelling(r)}>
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

      <TabsContent value="uses">
        {uses.isPending ? (
          <Loading what="uses" />
        ) : uses.isError ? (
          <Failed what="the uses" />
        ) : uses.data.length === 0 ? (
          <Empty>This credit has not been used on an invoice.</Empty>
        ) : (
          <table className="w-full border-collapse">
            <caption className="sr-only">Uses of this credit note on invoices</caption>
            <thead>
              <tr>
                <th scope="col" className={TH}>Date</th>
                <th scope="col" className={TH}>Invoice</th>
                <th scope="col" className={`${TH} text-right`}>Amount</th>
                <th scope="col" className={TH}>Status</th>
                <th scope="col" className={TH}><span className="sr-only">Actions</span></th>
              </tr>
            </thead>
            <tbody>
              {uses.data.map((u) => (
                <tr key={u.id} className={u.reversedOn !== null ? "text-text-muted" : ""}>
                  <td className={`${TD} tabular-nums`}>{formatDateShort(u.appliedOn)}</td>
                  <td className={TD}>
                    <Link to={`/invoices/${u.invoiceId}`} className="text-primary underline">
                      {numbers.get(u.invoiceId) ?? "Open invoice"}
                    </Link>
                  </td>
                  <td className={`${TD} text-right`}><MoneyText paise={u.amountPaise} /></td>
                  <td className={TD}>{u.reversedOn !== null ? `Undone ${formatDateShort(u.reversedOn)}` : "Applied"}</td>
                  <td className={`${TD} text-right`}>
                    {u.reversedOn === null && (
                      <Button type="button" variant="outline" size="sm" aria-label={`Undo use of ${formatRupees(u.amountPaise)} on ${numbers.get(u.invoiceId) ?? "the invoice"}`} onClick={() => setUndoing(u)}>
                        Undo…
                      </Button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </TabsContent>

      <TabsContent value="attachments" className="flex flex-col gap-ds-3">
        <AttachmentDrop entityType="CREDIT_NOTE" entityId={noteId} />
        <AttachmentList entityType="CREDIT_NOTE" entityId={noteId} />
      </TabsContent>
      {cancelling !== null && (
        <CancelRefundDialog refund={cancelling} kind="CREDIT_NOTE" noteId={noteId} open onOpenChange={(o) => !o && setCancelling(null)} />
      )}
      {undoing !== null && (
        <UndoUseDialog use={undoing} invoiceNumber={numbers.get(undoing.invoiceId) ?? "the invoice"} kind="CREDIT_NOTE" noteId={noteId} open onOpenChange={(o) => !o && setUndoing(null)} />
      )}
    </Tabs>
  );
}
