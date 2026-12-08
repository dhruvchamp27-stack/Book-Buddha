import type { ReactElement } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { MoneyText } from "@/components/ui/money-text";
import { formatDateShort } from "../../../lib/date-entry.js";
import { useOpenInvoices } from "./api.js";

const TH = "h-9 border-b border-border px-ds-2 text-left text-caption font-semibold text-text-muted";
const TD = "h-9 border-b border-border px-ds-2 text-body";

/** Step one from a customer: choose which unpaid invoice the money is for. */
export function WhichInvoiceDialog(props: {
  customerId: string;
  customerName: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onPick: (invoiceId: string) => void;
}): ReactElement {
  const invoices = useOpenInvoices(props.customerId, props.open);
  const firstName = props.customerName.trim().split(/\s+/)[0] ?? props.customerName;
  return (
    <Dialog open={props.open} onOpenChange={props.onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Which invoice is this payment for?</DialogTitle>
          <DialogDescription>{`Unpaid invoices of ${props.customerName}.`}</DialogDescription>
        </DialogHeader>
        {invoices.isPending ? (
          <p role="status" className="m-0 text-small text-text-muted">
            Loading invoices…
          </p>
        ) : invoices.isError ? (
          <p role="alert" className="m-0 text-small text-danger">
            Could not load the invoices. Try again.
          </p>
        ) : invoices.data.length === 0 ? (
          <p role="status" className="m-0 text-body">{`${firstName} has no unpaid invoices.`}</p>
        ) : (
          <table className="w-full border-collapse">
            <caption className="sr-only">Unpaid invoices</caption>
            <thead>
              <tr>
                <th scope="col" className={TH}>Invoice</th>
                <th scope="col" className={TH}>Date</th>
                <th scope="col" className={`${TH} text-right`}>Balance due</th>
                <th scope="col" className={TH}><span className="sr-only">Choose</span></th>
              </tr>
            </thead>
            <tbody>
              {invoices.data.map((row) => (
                <tr key={row.id}>
                  <td className={TD}>{row.number}</td>
                  <td className={`${TD} tabular-nums`}>{formatDateShort(row.invoiceDate)}</td>
                  <td className={`${TD} text-right`}>
                    <MoneyText paise={row.balanceDuePaise ?? 0} />
                  </td>
                  <td className={TD}>
                    <Button type="button" size="sm" aria-label={`Receive payment for ${row.number}`} onClick={() => props.onPick(row.id)}>
                      Choose
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => props.onOpenChange(false)}>
            Cancel
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
