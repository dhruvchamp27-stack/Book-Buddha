import type { ReactElement } from "react";
import { Input } from "@/components/ui/input";
import { MoneyText } from "@/components/ui/money-text";
import { gstWords, qtyProblem, type ReturnableRow } from "./form.js";

const TH = "h-9 border-b border-border px-ds-2 text-left text-caption font-semibold text-text-muted";
const TD = "h-9 border-b border-border px-ds-2 align-middle text-body";

/**
 * What was bought and what can still go back, line by line. Quantities and the bill's own rate only:
 * no amount is shown per line because the browser never multiplies money.
 */
export function SupplierReturnLinesTable(props: {
  idPrefix: string;
  rows: readonly ReturnableRow[];
  qty: Readonly<Record<string, string>>;
  onQty: (key: string, text: string) => void;
  compact?: boolean;
}): ReactElement {
  return (
    <table className="w-full border-collapse">
      <caption className="sr-only">Lines that can be returned to the supplier</caption>
      <thead>
        <tr>
          <th scope="col" className={TH}>Item</th>
          <th scope="col" className={`${TH} text-right`}>Bought</th>
          <th scope="col" className={`${TH} text-right`}>Already returned</th>
          <th scope="col" className={`${TH} w-[110px] text-right`}>Return qty</th>
          <th scope="col" className={`${TH} text-right`}>Rate</th>
          {props.compact !== true && <th scope="col" className={`${TH} text-right`}>GST %</th>}
        </tr>
      </thead>
      <tbody>
        {props.rows.map((r) => {
          const text = props.qty[r.key] ?? "";
          const problem = qtyProblem(r, text);
          const id = `${props.idPrefix}-qty-${r.key}`;
          return (
            <tr key={r.key}>
              <td className={TD}>
                {r.line.description}
                {problem !== undefined && (
                  <p id={`${id}-error`} role="alert" className="m-0 text-small text-danger">
                    {problem}
                  </p>
                )}
              </td>
              <td className={`${TD} text-right tabular-nums`}>{r.boughtQuantity}</td>
              <td className={`${TD} text-right tabular-nums`}>{r.returnedQuantity}</td>
              <td className={`${TD} text-right`}>
                <Input
                  id={id}
                  inputMode="numeric"
                  autoComplete="off"
                  className="h-8 w-[84px] text-right tabular-nums"
                  aria-label={`Return quantity for ${r.line.description}`}
                  aria-invalid={problem !== undefined}
                  aria-describedby={problem !== undefined ? `${id}-error` : undefined}
                  value={text}
                  placeholder="0"
                  disabled={r.returnableQuantity === 0}
                  onChange={(e) => props.onQty(r.key, e.target.value)}
                />
              </td>
              <td className={`${TD} text-right`}><MoneyText paise={r.line.unitPricePaise} /></td>
              {props.compact !== true && <td className={`${TD} text-right tabular-nums`}>{gstWords(r.gstBasisPoints)}</td>}
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}
