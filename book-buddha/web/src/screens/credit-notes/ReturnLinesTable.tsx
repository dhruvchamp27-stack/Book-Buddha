import type { ReactElement } from "react";
import { Input } from "@/components/ui/input";
import { MoneyText } from "@/components/ui/money-text";
import type { ReturnableLine } from "./api.js";
import { lineKey, qtyProblem } from "./form.js";

const TH = "h-9 border-b border-border px-ds-2 text-left text-caption font-semibold text-text-muted";
const TD = "h-9 border-b border-border px-ds-2 align-middle text-body";

/**
 * What can be returned, line by line. The amount on each line is the server's preview figure; this table never multiplies.
 */
export function ReturnLinesTable(props: {
  idPrefix: string;
  returnable: readonly ReturnableLine[];
  qty: Readonly<Record<string, string>>;
  onQty: (key: string, text: string) => void;
  amounts: ReadonlyMap<string, number>;
  dimmed?: boolean;
  compact?: boolean;
}): ReactElement {
  return (
    <table className="w-full border-collapse">
      <caption className="sr-only">Lines that can be returned</caption>
      <thead>
        <tr>
          <th scope="col" className={TH}>Item</th>
          <th scope="col" className={`${TH} text-right`}>Sold</th>
          <th scope="col" className={`${TH} text-right`}>Already returned</th>
          <th scope="col" className={`${TH} w-[110px] text-right`}>Return qty</th>
          {props.compact !== true && <th scope="col" className={`${TH} text-right`}>Rate</th>}
          <th scope="col" className={`${TH} text-right`}>Amount</th>
        </tr>
      </thead>
      <tbody>
        {props.returnable.map((r, i) => {
          const key = lineKey(r, i);
          const text = props.qty[key] ?? "";
          const problem = qtyProblem(r, text);
          const id = `${props.idPrefix}-qty-${key}`;
          const amount = props.amounts.get(key);
          return (
            <tr key={key}>
              <td className={TD}>
                {r.description}
                {problem !== undefined && (
                  <p id={`${id}-error`} role="alert" className="m-0 text-small text-danger">
                    {problem}
                  </p>
                )}
              </td>
              <td className={`${TD} text-right tabular-nums`}>{r.soldQuantity}</td>
              <td className={`${TD} text-right tabular-nums`}>{r.returnedQuantity}</td>
              <td className={`${TD} text-right`}>
                <Input
                  id={id}
                  inputMode="numeric"
                  autoComplete="off"
                  className="h-8 w-[84px] text-right tabular-nums"
                  aria-label={`Return quantity for ${r.description}`}
                  aria-invalid={problem !== undefined}
                  aria-describedby={problem !== undefined ? `${id}-error` : undefined}
                  value={text}
                  placeholder="0"
                  disabled={r.returnableQuantity === 0}
                  onChange={(e) => props.onQty(key, e.target.value)}
                />
              </td>
              {props.compact !== true && (
                <td className={`${TD} text-right`}>
                  <MoneyText paise={r.unitPricePaise} />
                </td>
              )}
              <td className={`${TD} text-right ${props.dimmed === true ? "opacity-50" : ""}`}>
                {amount === undefined ? <span className="text-text-muted">—</span> : <MoneyText paise={amount} />}
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}
