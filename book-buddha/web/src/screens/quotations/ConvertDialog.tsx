import { useEffect, useState, type ReactElement } from "react";
import { Link, useNavigate } from "react-router";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { ApiError } from "../../lib/api.js";
import { isConverted, useConvertQuotation, type QuotationRow } from "./api.js";

/**
 * Convert to invoice: confirm, then one call. The new draft opens in the invoice editor.
 * A refusal (for example "already converted") is shown in the server's own words, with a link to the
 * existing invoice when the list knows its id (`invoiceNumbers` names it).
 */
export function ConvertDialog(props: {
  row: QuotationRow | null;
  invoiceNumbers: ReadonlyMap<string, string>;
  onClose: () => void;
}): ReactElement | null {
  const { row } = props;
  const navigate = useNavigate();
  const convert = useConvertQuotation(row?.id ?? "");
  const [problem, setProblem] = useState<string | null>(null);
  useEffect(() => setProblem(null), [row?.id]);

  if (row === null) return null;
  const existing = isConverted(row) ? row.convertedInvoiceId : undefined;

  const close = (): void => {
    if (convert.isPending) return;
    setProblem(null);
    props.onClose();
  };
  const run = (): void => {
    setProblem(null);
    convert.mutate(undefined, {
      onSuccess: (made) => {
        props.onClose();
        void navigate(`/invoices/${made.id}/edit`);
      },
      onError: (error) => {
        setProblem(error instanceof ApiError && error.status < 500 ? error.message : "Something went wrong. Try again.");
      },
    });
  };

  return (
    <Dialog open onOpenChange={(open) => !open && close()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Convert {row.number} to an invoice?</DialogTitle>
          <DialogDescription>
            A new draft invoice is made, dated today, with the next invoice number. The quotation is kept.
          </DialogDescription>
        </DialogHeader>
        {problem !== null && (
          <div role="alert" className="m-0 flex flex-col gap-1 rounded-md border border-danger bg-danger-tint px-ds-3 py-ds-2 text-small text-danger">
            <p className="m-0">{problem}</p>
            {existing !== undefined && (
              <Link to={`/invoices/${existing}`} className="text-primary underline" onClick={() => props.onClose()}>
                {`Open ${props.invoiceNumbers.get(existing) ?? "the invoice"}`}
              </Link>
            )}
          </div>
        )}
        <DialogFooter>
          <Button type="button" variant="outline" disabled={convert.isPending} onClick={close}>
            Keep as quotation
          </Button>
          <Button type="button" disabled={convert.isPending} onClick={run}>
            {convert.isPending ? "Converting…" : "Convert"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
