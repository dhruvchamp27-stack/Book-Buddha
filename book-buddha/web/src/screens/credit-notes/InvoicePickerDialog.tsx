import { useState, type ReactElement } from "react";
import { useNavigate } from "react-router";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select } from "@/components/ui/select";
import { useCurrentBusiness } from "../../app/BusinessSwitcher.js";
import { useCustomerNames } from "../invoices/api.js";
import { useFinalizedInvoices } from "./api.js";

/** Step one of a new credit note: which issued invoice is it against? */
export function InvoicePickerDialog(props: { open: boolean; onOpenChange: (open: boolean) => void }): ReactElement {
  const navigate = useNavigate();
  const { companyId, businessId } = useCurrentBusiness();
  const invoices = useFinalizedInvoices(businessId);
  const customers = useCustomerNames(companyId);
  const [chosen, setChosen] = useState("");
  return (
    <Dialog open={props.open} onOpenChange={props.onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Which invoice is this against?</DialogTitle>
          <DialogDescription>Only issued invoices can have a credit note.</DialogDescription>
        </DialogHeader>
        <div className="flex flex-col gap-1">
          <label htmlFor="cn-pick-invoice" className="text-small text-text-muted">Invoice</label>
          <Select id="cn-pick-invoice" value={chosen} onChange={(e) => setChosen(e.target.value)} disabled={invoices.isPending}>
            <option value="">Choose an invoice</option>
            {(invoices.data ?? []).map((i) => (
              <option key={i.id} value={i.id}>
                {i.number} · {customers.get(i.customerId) ?? "—"}
              </option>
            ))}
          </Select>
          {invoices.isError && <p role="alert" className="text-small text-danger">Could not load invoices. Try again.</p>}
          {invoices.data !== undefined && invoices.data.length === 0 && <p role="status" className="text-small text-text-muted">There are no issued invoices yet.</p>}
        </div>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => props.onOpenChange(false)}>Cancel</Button>
          <Button type="button" disabled={chosen === ""} onClick={() => void navigate(`/credit-notes/new?invoiceId=${encodeURIComponent(chosen)}`)}>
            Continue
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
