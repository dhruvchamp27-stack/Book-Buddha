import { useQueryClient } from "@tanstack/react-query";
import { useRef, useState, type ReactElement } from "react";
import { toast } from "sonner";
import { AmountBox, checkAmount } from "@/components/ui/amount-box";
import { Button } from "@/components/ui/button";
import { DateInput, DATE_ERROR } from "@/components/ui/date-input";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { usePostingConfirm } from "@/components/ui/posting-confirm";
import { Select } from "@/components/ui/select";
import { Sheet, SheetBody, SheetContent, SheetFooter, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { useCurrentBusiness } from "../../../app/BusinessSwitcher.js";
import { ApiError } from "../../../lib/api.js";
import { formatRupees } from "../../../lib/format.js";
import { useAppToday, useCustomerNames, type ListStatus } from "../../invoices/api.js";
import { useBankAccounts, usePaymentModes } from "../../invoices/editor/editor-api.js";
import { useInvoiceDetail } from "../../invoices/view/api.js";
import { postReceipt, readInvoiceNow, refreshAfterReceipt, type ReceiptBody } from "./api.js";

/** The id of the "Receive payment" button on the invoice page; focus goes back to it when the panel closes. */
export const RECEIVE_BUTTON_ID = "invoice-receive-payment";

const STATUS_WORD: Partial<Record<ListStatus, string>> = { PAID: "Paid", PARTLY_PAID: "Partly paid", ISSUED: "Issued" };

const plain = (e: unknown): string =>
  e instanceof ApiError && e.status < 500 ? e.message : "Something went wrong. Your typing is kept. Try again.";

/**
 * "Receive payment" for ONE invoice, in a side panel. The balance, status and every figure come from the server;
 * an amount above the balance is refused here and again by the server. Several invoices at once is not offered in v1.
 */
export function ReceivePaymentPanel(props: { invoiceId: string; open: boolean; onOpenChange: (open: boolean) => void }): ReactElement {
  return (
    <Sheet open={props.open} onOpenChange={props.onOpenChange}>
      <PanelContent invoiceId={props.invoiceId} close={() => props.onOpenChange(false)} />
    </Sheet>
  );
}

function PanelContent({ invoiceId, close: closeNow }: { invoiceId: string; close: () => void }): ReactElement {
  const [asking, setAsking] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const close = (): void => {
    setDirty(false);
    closeNow();
  };
  const requestClose = (): void => {
    if (busy) return;
    if (dirty) setAsking(true);
    else close();
  };
  return (
    <>
      <SheetContent
        aria-describedby={undefined}
        // A stray click on the dimmed page must not lose what was typed.
        onInteractOutside={(e) => e.preventDefault()}
        onEscapeKeyDown={(e) => {
          e.preventDefault();
          requestClose();
        }}
        onCloseAutoFocus={(e) => {
          const button = document.getElementById(RECEIVE_BUTTON_ID);
          if (button !== null) {
            e.preventDefault();
            button.focus();
          }
        }}
      >
        <PanelBody invoiceId={invoiceId} close={close} requestClose={requestClose} onDirty={setDirty} onBusy={setBusy} />
      </SheetContent>
      <Dialog open={asking} onOpenChange={setAsking}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Discard this payment?</DialogTitle>
            <DialogDescription>What you typed has not been saved.</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setAsking(false)}>
              Keep editing
            </Button>
            <Button
              type="button"
              variant="destructive"
              onClick={() => {
                setAsking(false);
                close();
              }}
            >
              Discard
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

function PanelBody(props: {
  invoiceId: string;
  close: () => void;
  requestClose: () => void;
  onDirty: (dirty: boolean) => void;
  onBusy: (busy: boolean) => void;
}): ReactElement {
  const { invoiceId } = props;
  const client = useQueryClient();
  const { companyId } = useCurrentBusiness();
  const invoice = useInvoiceDetail(invoiceId);
  const customers = useCustomerNames(companyId);
  const today = useAppToday();
  const banks = useBankAccounts(companyId).data ?? [];
  const modes = usePaymentModes(companyId).data ?? [];
  const confirm = usePostingConfirm();
  const busyRef = useRef(false);

  const [amountText, setAmountText] = useState<string | null>(null);
  const [dateIso, setDateIso] = useState<string | null>(null);
  const [account, setAccount] = useState("");
  const [mode, setMode] = useState("");
  const [reference, setReference] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [tried, setTried] = useState(false);

  const data = invoice.data;
  const balance = data?.balanceDuePaise ?? 0;
  const payable = data !== undefined && data.status === "FINALIZED" && balance > 0;
  const prefill = formatRupees(balance);
  const amountShown = amountText ?? prefill;
  const dateShown = dateIso ?? today ?? "";
  const customerName = data === undefined ? undefined : customers.get(data.customerId);
  const refs = reference.trim();

  const change = (next: { amount?: string | null; date?: string | null; account?: string; mode?: string; reference?: string }): void => {
    const a = next.amount === undefined ? amountText : next.amount;
    const d = next.date === undefined ? dateIso : next.date;
    const acc = next.account ?? account;
    const m = next.mode ?? mode;
    const r = next.reference ?? reference;
    props.onDirty((a !== null && a !== prefill) || (d !== null && d !== today) || acc !== "" || m !== "" || r !== "");
  };

  const checked = checkAmount(amountShown);
  let amountError: string | undefined;
  let amountPaise = 0;
  if ("error" in checked) amountError = checked.error;
  else if (checked.paise > balance) amountError = `That's more than the ₹${formatRupees(balance)} still owed.`;
  else amountPaise = checked.paise;
  const dateError = dateShown === "" ? DATE_ERROR : undefined;
  const referenceError = refs.length > 100 ? "Keep the reference to 100 characters." : undefined;
  const blocked = !payable || amountError !== undefined || dateError !== undefined || referenceError !== undefined || today === undefined;

  const accountError = tried && account === "" ? "Choose the account the money was received into." : undefined;
  const accounts = banks.filter((b) => b.type === "ASSET" && b.active && b.code !== "CASH");

  async function save(): Promise<void> {
    if (busyRef.current || blocked || data === undefined) return;
    if (account === "") {
      setTried(true);
      document.getElementById("receive-account")?.focus();
      return;
    }
    busyRef.current = true;
    setBusy(true);
    props.onBusy(true);
    setProblem(null);
    try {
      const body: ReceiptBody = {
        amountPaise,
        paidOn: dateShown,
        moneyAccount: account,
        ...(mode === "" ? {} : { paymentMode: mode }),
        ...(refs === "" ? {} : { paymentReference: refs }),
      };
      const done = await confirm.run((flags) => postReceipt(invoiceId, body, flags));
      if (done === undefined) return; // "Go back": nothing was posted
      const [, fresh] = await Promise.all([refreshAfterReceipt(client, invoiceId), readInvoiceNow(client, invoiceId)]);
      const word = fresh === undefined ? undefined : STATUS_WORD[fresh.listStatus];
      toast.success(`₹${formatRupees(amountPaise)} received.${word === undefined ? "" : ` ${data.number} is now ${word}.`}`);
      props.onDirty(false);
      props.close();
    } catch (error) {
      setProblem(plain(error));
    } finally {
      busyRef.current = false;
      setBusy(false);
      props.onBusy(false);
    }
  }

  return (
    <>
      <SheetHeader>
        <SheetTitle>Receive payment</SheetTitle>
        <Button type="button" variant="ghost" size="sm" onClick={props.requestClose} disabled={busy}>
          Close
        </Button>
      </SheetHeader>
      <SheetBody className="flex flex-col gap-ds-4">
        {invoice.isError ? (
          <p role="alert" className="m-0 text-small text-danger">
            Could not load this invoice. Try again.
          </p>
        ) : data === undefined ? (
          <p role="status" className="m-0 text-small text-text-muted">
            Loading…
          </p>
        ) : (
          <>
            <p role="status" className="m-0 rounded-md bg-surface-sunken px-ds-3 py-ds-2 text-body">
              <span>{data.number}</span>
              {customerName !== undefined && <span>{` · ${customerName}`}</span>}
              <span>{" · Balance due "}</span>
              <span className="text-body-medium">{`₹${formatRupees(balance)}`}</span>
            </p>
            {!payable ? (
              <p role="status" className="m-0 text-body">
                This invoice has nothing left to pay.
              </p>
            ) : (
              <div className="flex flex-col gap-ds-4">
                <div className="flex flex-wrap items-start gap-ds-4">
                  <AmountBox
                    id="receive-amount"
                    label="Amount"
                    value={amountShown}
                    error={amountError}
                    onChange={(v) => {
                      setAmountText(v);
                      change({ amount: v });
                    }}
                  />
                  <DateInput
                    id="receive-date"
                    label="Date"
                    required
                    value={dateShown}
                    today={today ?? ""}
                    onChange={(iso) => {
                      setDateIso(iso);
                      change({ date: iso });
                    }}
                  />
                </div>
                <div className="flex flex-wrap items-start gap-ds-4">
                  <div className="flex w-[200px] flex-col gap-1">
                    <label htmlFor="receive-mode" className="text-small text-text-muted">
                      Method
                    </label>
                    <Select
                      id="receive-mode"
                      value={mode}
                      onChange={(e) => {
                        setMode(e.target.value);
                        change({ mode: e.target.value });
                      }}
                    >
                      <option value="">Not stated</option>
                      {modes
                        .filter((m) => m.active)
                        .map((m) => (
                          <option key={m.code} value={m.code}>
                            {m.label}
                          </option>
                        ))}
                    </Select>
                  </div>
                  <div className="flex w-[200px] flex-col gap-1">
                    <label htmlFor="receive-account" className="text-small text-text-muted">
                      Received into <span aria-hidden="true" className="text-danger">*</span>
                    </label>
                    <Select
                      id="receive-account"
                      required
                      aria-required="true"
                      aria-invalid={accountError !== undefined}
                      aria-describedby={accountError !== undefined ? "receive-account-error" : undefined}
                      value={account}
                      onChange={(e) => {
                        setAccount(e.target.value);
                        change({ account: e.target.value });
                      }}
                    >
                      <option value="">Choose account</option>
                      <option value="CASH">Cash</option>
                      {accounts.map((b) => (
                        <option key={b.code} value={b.code}>
                          {b.name}
                        </option>
                      ))}
                    </Select>
                    {accountError !== undefined && (
                      <p id="receive-account-error" className="text-small text-danger">
                        {accountError}
                      </p>
                    )}
                  </div>
                </div>
                <div className="flex w-[300px] flex-col gap-1">
                  <label htmlFor="receive-reference" className="text-small text-text-muted">
                    Reference
                  </label>
                  <Input
                    id="receive-reference"
                    value={reference}
                    aria-invalid={referenceError !== undefined}
                    aria-describedby={referenceError !== undefined ? "receive-reference-error" : undefined}
                    onChange={(e) => {
                      setReference(e.target.value);
                      change({ reference: e.target.value });
                    }}
                  />
                  {referenceError !== undefined && (
                    <p id="receive-reference-error" className="text-small text-danger">
                      {referenceError}
                    </p>
                  )}
                </div>
              </div>
            )}
          </>
        )}
      </SheetBody>
      <SheetFooter>
        {problem !== null && (
          <p role="alert" className="m-0 rounded-md border border-danger bg-danger-tint px-ds-3 py-ds-2 text-small text-danger">
            {problem}
          </p>
        )}
        <div className="flex items-center justify-end gap-ds-3">
          <Button type="button" variant="outline" disabled={busy} onClick={props.requestClose}>
            Cancel
          </Button>
          <Button type="button" disabled={busy || blocked} className="min-w-[140px]" onClick={() => void save()}>
            {busy ? "Saving…" : "Save payment"}
          </Button>
        </div>
      </SheetFooter>
      {confirm.dialog}
    </>
  );
}
