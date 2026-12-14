import { useEffect, type ReactElement, type ReactNode } from "react";
import { Link, useMatch, useNavigate, useParams } from "react-router";
import { Button } from "@/components/ui/button";
import { DocumentStatusChip, DueNote } from "@/components/ui/status-chip";
import { FOCUS_RING, useCurrentBusiness } from "../../../app/BusinessSwitcher.js";
import { ApiError } from "../../../lib/api.js";
import { useAppToday, useCustomerNames, useProjectNames } from "../api.js";
import { CancelPaymentButton } from "../../payments/receive/CancelPaymentButton.js";
import { ReceivePaymentPanel } from "../../payments/receive/ReceivePaymentPanel.js";
import { useInvoiceDetail, useMoneyWords, type PaymentRow } from "./api.js";
import { InvoiceDocument } from "./InvoiceDocument.js";
import { InvoiceRail } from "./InvoiceRail.js";
import { InvoiceTabs } from "./InvoiceTabs.js";
import { SubscriptionDeliveries } from "./SubscriptionDeliveries.js";

const bar = "rounded-sm bg-surface-sunken motion-safe:animate-pulse";

function Skeleton(): ReactElement {
  return (
    <div className="flex flex-col gap-ds-4">
      <span role="status" className="sr-only">
        Loading invoice
      </span>
      <div aria-hidden="true" className="flex flex-col gap-ds-4">
        <div className={`h-8 w-64 ${bar}`} />
        <div className="grid gap-ds-4 lg:grid-cols-[minmax(0,1fr)_280px]">
          <div className={`h-[420px] ${bar}`} />
          <div className={`h-48 ${bar}`} />
        </div>
      </div>
    </div>
  );
}

function Notice(props: { children: ReactNode; retry?: (() => void) | undefined }): ReactElement {
  return (
    <div className="flex flex-col items-start gap-ds-3">
      <p role="status" className="m-0 rounded-md border border-border bg-surface-sunken px-ds-4 py-ds-3 text-body">
        {props.children}
      </p>
      {props.retry !== undefined && (
        <Button type="button" variant="outline" size="sm" onClick={props.retry}>
          Try again
        </Button>
      )}
      <Link to="/invoices" className="text-primary underline">
        Back to Invoices
      </Link>
    </div>
  );
}

/**
 * /invoices/:id. A draft is sent on to the editor and a quotation to its own editor; an issued or cancelled invoice is shown read-only.
 * "Receive payment" opens a side panel at /invoices/:id/pay (slice 5.1); each live receipt gets "Cancel payment…" (5.2).
 * `onReceivePayment` and `paymentActions` can still be passed in to replace those.
 */
export function InvoiceViewPage({
  onReceivePayment,
  paymentActions,
}: {
  onReceivePayment?: (() => void) | undefined;
  paymentActions?: ((payment: PaymentRow) => ReactNode) | undefined;
} = {}): ReactElement {
  const { id } = useParams();
  const navigate = useNavigate();
  const { companyId } = useCurrentBusiness();
  const invoice = useInvoiceDetail(id);
  const customers = useCustomerNames(companyId);
  const projects = useProjectNames(companyId);
  const today = useAppToday();
  const words = useMoneyWords(companyId);
  const data = invoice.data;
  const paying = useMatch("/invoices/:id/pay") !== null;
  const openPay = (): void => void navigate(`/invoices/${id ?? ""}/pay`);
  const closePay = (): void => void navigate(`/invoices/${id ?? ""}`);

  useEffect(() => {
    if (data === undefined) return;
    if (data.status === "DRAFT") void navigate(`/invoices/${data.id}/edit`, { replace: true });
    else if (data.status === "QUOTATION") void navigate(`/quotations/${data.id}/edit`, { replace: true });
  }, [data, navigate]);

  if (invoice.isError) {
    const status = invoice.error instanceof ApiError ? invoice.error.status : 0;
    if (status === 404 || status === 400) return <Notice>This invoice was not found.</Notice>;
    return <Notice retry={() => void invoice.refetch()}>Could not open this invoice. Try again.</Notice>;
  }
  if (data === undefined || data.status === "DRAFT" || data.status === "QUOTATION") return <Skeleton />;

  const open = data.listStatus === "ISSUED" || data.listStatus === "PARTLY_PAID";
  const chipStatus = data.listStatus === "DRAFT" || data.listStatus === "QUOTATION" ? "ISSUED" : data.listStatus;
  const print = (): void => window.print();

  return (
    <div className="invoice-view-page flex flex-col gap-ds-4">
      {/* 11.3: every document page leads back to its list, in the same small style as Items & stock. */}
      <Link data-print="hide" to="/invoices" className={`w-fit rounded-sm text-small text-text-muted hover:text-text ${FOCUS_RING}`}>
        <span aria-hidden="true">‹ </span>Invoices
      </Link>
      <div data-print="hide" className="flex flex-wrap items-center gap-ds-3">
        <h1 className="m-0 text-h1">{data.number}</h1>
        <DocumentStatusChip status={chipStatus} />
        {today !== undefined && <DueNote dueDate={data.dueDate} today={today} open={open} />}
        <div className="ml-auto">
          <Button type="button" variant="outline" onClick={print}>
            Print
          </Button>
        </div>
      </div>

      <div className="grid items-start gap-ds-4 lg:grid-cols-[minmax(0,1fr)_280px]">
        <InvoiceDocument
          invoice={data}
          customerName={customers.get(data.customerId)}
          projectName={data.projectId ? projects.get(data.projectId) : undefined}
          accountWords={words.account(data.moneyAccount)}
          modeWords={words.mode(data.paymentMode)}
        />
        <InvoiceRail invoice={data} onReceivePayment={onReceivePayment ?? openPay} onPrint={print} />
      </div>

      {data.subscriptionFrom ? <SubscriptionDeliveries invoiceId={data.id} finalized={data.status === "FINALIZED"} /> : null}

      <InvoiceTabs
        invoiceId={data.id}
        accountWords={words.account}
        modeWords={words.mode}
        paymentActions={paymentActions ?? ((p) => <CancelPaymentButton payment={p} invoiceNumber={data.number} />)}
      />
      {onReceivePayment === undefined && (
        <ReceivePaymentPanel invoiceId={data.id} open={paying} onOpenChange={(next) => (next ? openPay() : closePay())} />
      )}
    </div>
  );
}
