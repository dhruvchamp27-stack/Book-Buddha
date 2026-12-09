import type { ReactElement } from "react";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import type { BankAccountOption, PaymentModeOption } from "./editor-api.js";
import type { FormState } from "./form-state.js";

/** "On credit" (default) or "Paid now" with the money account, mode and reference. */
export function PaymentBlock(props: {
  /** Only the four payment fields are used, so the bill editor's own form fits too. */
  form: Pick<FormState, "payNow" | "moneyAccount" | "paymentMode" | "paymentReference">;
  patch: (p: Partial<Pick<FormState, "payNow" | "moneyAccount" | "paymentMode" | "paymentReference">>) => void;
  banks: readonly BankAccountOption[];
  modes: readonly PaymentModeOption[];
  error?: string | undefined;
}): ReactElement {
  const { form, patch } = props;
  const banks = Array.isArray(props.banks) ? props.banks : [];
  const modeList = Array.isArray(props.modes) ? props.modes : [];
  const accounts = banks.filter((b) => b.type === "ASSET" && (b.active || b.code === form.moneyAccount));
  const modes = modeList.filter((m) => m.active || m.code === form.paymentMode);
  return (
    <fieldset className="flex flex-col gap-ds-2">
      <legend className="mb-1 text-small text-text-muted">Payment</legend>
      <div className="flex gap-ds-4">
        <label className="flex items-center gap-2 text-body">
          <input type="radio" name="inv-payment" value="credit" checked={!form.payNow} onChange={() => patch({ payNow: false })} />
          On credit
        </label>
        <label className="flex items-center gap-2 text-body">
          <input type="radio" name="inv-payment" value="now" checked={form.payNow} onChange={() => patch({ payNow: true })} />
          Paid now
        </label>
      </div>
      {form.payNow && (
        <div className="flex flex-wrap items-start gap-ds-3">
          <div className="flex w-[200px] flex-col gap-1">
            <label htmlFor="inv-pay-account" className="text-small text-text-muted">
              Money account
            </label>
            <Select id="inv-pay-account" value={form.moneyAccount} onChange={(e) => patch({ moneyAccount: e.target.value })}>
              <option value="CASH">Cash</option>
              {accounts
                .filter((b) => b.code !== "CASH")
                .map((b) => (
                  <option key={b.code} value={b.code}>
                    {b.name}
                  </option>
                ))}
            </Select>
          </div>
          <div className="flex w-[160px] flex-col gap-1">
            <label htmlFor="inv-pay-mode" className="text-small text-text-muted">
              Mode
            </label>
            <Select id="inv-pay-mode" value={form.paymentMode} onChange={(e) => patch({ paymentMode: e.target.value })}>
              <option value="">Not stated</option>
              {modes.map((m) => (
                <option key={m.code} value={m.code}>
                  {m.label}
                </option>
              ))}
            </Select>
          </div>
          <div className="flex w-[200px] flex-col gap-1">
            <label htmlFor="inv-pay-reference" className="text-small text-text-muted">
              Reference
            </label>
            <Input
              id="inv-pay-reference"
              value={form.paymentReference}
              aria-invalid={props.error !== undefined}
              aria-describedby={props.error !== undefined ? "inv-pay-reference-error" : undefined}
              onChange={(e) => patch({ paymentReference: e.target.value })}
            />
            {props.error !== undefined && (
              <p id="inv-pay-reference-error" className="text-small text-danger">
                {props.error}
              </p>
            )}
          </div>
        </div>
      )}
    </fieldset>
  );
}
