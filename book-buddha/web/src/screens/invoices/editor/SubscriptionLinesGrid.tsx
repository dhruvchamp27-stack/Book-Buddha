import type { ReactElement } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { AmountBox } from "@/components/ui/amount-box";
import { MoneyText } from "@/components/ui/money-text";
import type { ItemOption } from "./editor-api.js";
import type { Errors, LineState } from "./form-state.js";

const TH = "px-ds-2 py-ds-2 text-left text-small font-medium text-text-muted";
const TD = "px-ds-1 py-1 align-top";

function Err({ id, text }: { id: string; text: string | undefined }): ReactElement | null {
  return text === undefined ? null : (
    <p id={id} className="mt-1 break-words text-caption leading-snug text-danger">
      {text}
    </p>
  );
}

/**
 * The lines of a subscription invoice: Magazine, Copies per issue, Issues, Rate, Amount.
 * Amount is what the server's preview worked out for the line; Issues and Rate are prefilled by the page (see subscription-prefill.ts).
 */
export function SubscriptionLinesGrid(props: {
  lines: readonly LineState[];
  items: readonly ItemOption[];
  errors: Errors;
  amounts: ReadonlyMap<string, number>;
  dimmed: boolean;
  onChange: (key: string, patch: Partial<LineState>) => void;
  onAdd: () => void;
  onRemove: (key: string) => void;
}): ReactElement {
  const { lines, errors } = props;
  const activeItems = props.items.filter((i) => i.active);

  function pick(key: string, itemId: string): void {
    const item = props.items.find((i) => i.id === itemId);
    // Issues and Rate are refilled by the server once the magazine is known; clear the old ones meanwhile,
    // so a stale rate can never be sent as an override.
    props.onChange(key, item === undefined
      ? { itemId: "", description: "", issues: "", issuesRequired: false, rate: "" }
      : { itemId, description: item.name, issues: "", issuesRequired: false, rate: "" });
  }

  return (
    <div className="flex flex-col gap-ds-2">
      <div className="overflow-x-auto">
        <table className="w-full min-w-[780px] table-fixed border-collapse">
          <caption className="sr-only">Subscription lines</caption>
          <thead>
            <tr className="border-b border-border">
              <th scope="col" className={`${TH} w-8`}>#</th>
              <th scope="col" className={TH}>Magazine</th>
              <th scope="col" className={`${TH} w-[120px]`}>Copies per issue</th>
              <th scope="col" className={`${TH} w-[90px]`}>Issues</th>
              <th scope="col" className={`${TH} w-[130px]`}>Rate (₹)</th>
              <th scope="col" className={`${TH} w-[120px] text-right`}>Amount</th>
              <th scope="col" className={`${TH} w-10`}><span className="sr-only">Remove</span></th>
            </tr>
          </thead>
          <tbody>
            {lines.map((l, i) => {
              const n = i + 1;
              const id = `line-${l.key}`;
              const amount = props.amounts.get(l.key);
              return (
                <tr key={l.key} className="min-h-9 border-b border-border">
                  <td className={`${TD} pt-2 text-small text-text-muted`}>{n}</td>
                  <td className={TD}>
                    <Select
                      id={`${id}-item`}
                      aria-label={`Magazine, line ${n}`}
                      className="h-8"
                      value={l.itemId}
                      aria-invalid={errors[`${id}-item`] !== undefined}
                      onChange={(e) => pick(l.key, e.target.value)}
                    >
                      <option value="">Choose a magazine</option>
                      {activeItems.map((it) => (
                        <option key={it.id} value={it.id}>{it.name}</option>
                      ))}
                    </Select>
                    <Err id={`${id}-item-error`} text={errors[`${id}-item`]} />
                  </td>
                  <td className={TD}>
                    <Input
                      id={`${id}-copies`}
                      aria-label={`Copies per issue, line ${n}`}
                      inputMode="numeric"
                      className="h-8 text-right tabular-nums"
                      value={l.copies}
                      aria-invalid={errors[`${id}-copies`] !== undefined}
                      aria-describedby={errors[`${id}-copies`] !== undefined ? `${id}-copies-error` : undefined}
                      onChange={(e) => props.onChange(l.key, { copies: e.target.value })}
                    />
                    <Err id={`${id}-copies-error`} text={errors[`${id}-copies`]} />
                  </td>
                  <td className={TD}>
                    <Input
                      id={`${id}-issues`}
                      aria-label={`Issues, line ${n}`}
                      inputMode="numeric"
                      className="h-8 text-right tabular-nums"
                      value={l.issues}
                      aria-invalid={errors[`${id}-issues`] !== undefined}
                      aria-describedby={errors[`${id}-issues`] !== undefined ? `${id}-issues-error` : undefined}
                      onChange={(e) => props.onChange(l.key, { issues: e.target.value })}
                    />
                    <Err id={`${id}-issues-error`} text={errors[`${id}-issues`]} />
                  </td>
                  <td className={TD}>
                    <AmountBox
                      id={`${id}-rate`}
                      label={`Rate, line ${n}`}
                      hideLabel
                      className="w-full"
                      value={l.rate}
                      error={errors[`${id}-rate`]}
                      onChange={(v) => props.onChange(l.key, { rate: v })}
                    />
                  </td>
                  <td className={`${TD} pt-2 text-right ${props.dimmed ? "opacity-50" : ""}`}>
                    {amount === undefined ? <span aria-label="Not worked out yet">—</span> : <MoneyText paise={amount} />}
                  </td>
                  <td className={TD}>
                    <Button type="button" variant="ghost" size="icon-sm" aria-label={`Remove line ${n}`} disabled={lines.length === 1} onClick={() => props.onRemove(l.key)}>
                      <span aria-hidden="true">×</span>
                    </Button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <div>
        <Button type="button" variant="outline" size="sm" onClick={props.onAdd}>
          + Add line
        </Button>
      </div>
    </div>
  );
}
