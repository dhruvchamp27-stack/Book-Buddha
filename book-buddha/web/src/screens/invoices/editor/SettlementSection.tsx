import type { ReactElement } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import {
  optionLabel, prefillAmount, rowId, type SettlementMode, type SettlementRow, type SubscriptionLineOption,
} from "./settlements.js";

/**
 * "Previous subscription balance": rows that settle what the reconciliation report showed on an earlier subscription line.
 * The figures in the picker are the server's; the amount is typed (invoice: + collects, - gives back; credit note: + only).
 * The caller decides when this is shown (only once a customer is picked) and which lines it offers.
 */
export function SettlementSection(props: {
  mode: SettlementMode;
  rows: readonly SettlementRow[];
  options: readonly SubscriptionLineOption[];
  /** The options have been fetched. Loaded and empty (no subscription lines) hides the whole section. */
  loaded: boolean;
  customerName: string;
  errors: Readonly<Record<string, string>>;
  onAdd: () => void;
  onChange: (key: string, patch: Partial<SettlementRow>) => void;
  onRemove: (key: string) => void;
}): ReactElement {
  const { rows, options, errors } = props;

  if (props.loaded && options.length === 0 && rows.length === 0) return <></>;

  function pick(key: string, value: string): void {
    const o = options.find((x) => String(x.invoiceLineId) === value);
    props.onChange(key, o === undefined ? { invoiceLineId: "", amount: "" } : { invoiceLineId: value, amount: prefillAmount(o, props.mode) });
  }

  return (
    <section aria-label="Previous subscription balance" className="flex flex-col gap-ds-3">
      {rows.length > 0 && (
        <div className="flex flex-col gap-ds-3">
          <h2 className="text-h2">Previous subscription balance</h2>
          {rows.map((r, i) => {
            const n = i + 1;
            const lineId = rowId(r.key, "line");
            const amountId = rowId(r.key, "amount");
            const known = options.some((o) => String(o.invoiceLineId) === r.invoiceLineId);
            return (
              <div key={r.key} className="flex flex-wrap items-start gap-ds-3">
                <div className="flex min-w-[320px] flex-1 flex-col gap-1">
                  <label htmlFor={lineId} className="text-small text-text-muted">Subscription line, row {n}</label>
                  <Select
                    id={lineId}
                    value={r.invoiceLineId}
                    aria-invalid={errors[lineId] !== undefined}
                    aria-describedby={errors[lineId] !== undefined ? `${lineId}-error` : undefined}
                    onChange={(e) => pick(r.key, e.target.value)}
                  >
                    <option value="">Choose a subscription line</option>
                    {r.invoiceLineId !== "" && !known && <option value={r.invoiceLineId}>Earlier subscription line (saved)</option>}
                    {options.map((o) => (
                      <option key={o.invoiceLineId} value={String(o.invoiceLineId)}>{optionLabel(o, props.customerName)}</option>
                    ))}
                  </Select>
                  {errors[lineId] !== undefined && <p id={`${lineId}-error`} className="text-small text-danger">{errors[lineId]}</p>}
                </div>
                <div className="flex w-[160px] flex-col gap-1">
                  <label htmlFor={amountId} className="text-small text-text-muted">Amount (₹), row {n}</label>
                  <div className="relative">
                    <span aria-hidden="true" className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-body text-text-muted">₹</span>
                    <Input
                      id={amountId}
                      type="text"
                      inputMode="decimal"
                      className="pl-7 text-right tabular-nums"
                      value={r.amount}
                      aria-invalid={errors[amountId] !== undefined}
                      aria-describedby={errors[amountId] !== undefined ? `${amountId}-error` : undefined}
                      onChange={(e) => props.onChange(r.key, { amount: e.target.value })}
                    />
                  </div>
                  {errors[amountId] !== undefined && <p id={`${amountId}-error`} className="w-max max-w-[320px] text-small text-danger">{errors[amountId]}</p>}
                </div>
                <div className="pt-ds-6">
                  <Button type="button" variant="ghost" size="icon-sm" aria-label={`Remove balance row ${n}`} onClick={() => props.onRemove(r.key)}>
                    <span aria-hidden="true">×</span>
                  </Button>
                </div>
              </div>
            );
          })}
          {options.length === 0 && <p role="status" className="text-small text-text-muted">No open subscription balance for this customer.</p>}
        </div>
      )}
      <div>
        <Button type="button" variant="outline" size="sm" onClick={props.onAdd}>
          Add previous subscription balance
        </Button>
      </div>
    </section>
  );
}
