import { useEffect, useState, type KeyboardEvent, type ReactElement } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { AmountBox } from "@/components/ui/amount-box";
import { MoneyText } from "@/components/ui/money-text";
import { formatRupees } from "../../../lib/format.js";
import { bpToPercent, type Errors, type LineState } from "./form-state.js";
import type { ItemOption } from "./editor-api.js";
import { NewItemDialog } from "./NewItemDialog.js";
import { refocus } from "./PartyPicker.js";

/** The value of the "+ New item" choice. Never stored; it only opens the form. */
const NEW = "__new__";

const TH = "px-ds-2 py-ds-2 text-left text-small font-medium text-text-muted";
const TD = "px-ds-1 py-1 align-top";

function Err({ id, text }: { id: string; text: string | undefined }): ReactElement | null {
  return text === undefined ? null : (
    // Stays inside its own column (S49): a short message, wrapped, never spilling over the next field.
    <p id={id} className="mt-1 break-words text-caption leading-snug text-danger">
      {text}
    </p>
  );
}

/** The line table. The Amount column shows what the server worked out for the line, never a figure made here. */
export function LineItemsGrid(props: {
  lines: readonly LineState[];
  items: readonly ItemOption[];
  errors: Errors;
  /** Server amount for a line key, when the latest totals have one. */
  amounts: ReadonlyMap<string, number>;
  dimmed: boolean;
  onChange: (key: string, patch: Partial<LineState>) => void;
  /** Called after an item is picked, so the page can react to its GST rate. */
  onItemPicked?: (item: ItemOption) => void;
  onAdd: () => void;
  onRemove: (key: string) => void;
  /** Screen-reader caption. Default "Invoice lines". */
  caption?: string;
  /** The rate (paise) an item fills in when picked. Default: its selling price. */
  rateFor?: (item: ItemOption) => number | null;
  /** Adds a first "+ New item" choice to each line's item list; it opens the item form and puts the saved item on that line. */
  allowNewItem?: boolean;
}): ReactElement {
  const { lines, errors } = props;
  const activeItems = props.items.filter((i) => i.active);
  // The line a new item is being made for, and the item just saved (picked once the refreshed list has it).
  const [creatingFor, setCreatingFor] = useState<string | null>(null);
  const [justAdded, setJustAdded] = useState<{ key: string; itemId: string } | null>(null);
  useEffect(() => {
    if (justAdded === null) return;
    if (!props.items.some((i) => i.id === justAdded.itemId)) return;
    pick(justAdded.key, justAdded.itemId);
    setJustAdded(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [justAdded, props.items]);

  function pick(key: string, itemId: string): void {
    const item = props.items.find((i) => i.id === itemId);
    if (item === undefined) {
      props.onChange(key, { itemId: "" });
      return;
    }
    const patch: Partial<LineState> = { itemId, description: item.name };
    const rateP = props.rateFor !== undefined ? props.rateFor(item) : (item.currentPricePaise ?? item.sellingPricePaise);
    if (rateP !== null) patch.rate = formatRupees(rateP);
    if (item.defaultTaxRateBasisPoints !== null && item.defaultTaxRateBasisPoints !== undefined) patch.gst = bpToPercent(item.defaultTaxRateBasisPoints);
    props.onChange(key, patch);
    props.onItemPicked?.(item);
  }

  function enterAdds(e: KeyboardEvent<HTMLInputElement>, index: number): void {
    if (e.key === "Enter" && index === lines.length - 1) {
      e.preventDefault();
      props.onAdd();
    }
  }

  return (
    <div className="flex flex-col gap-ds-2">
      {/* Fixed columns add up to 660px; the floor keeps Description at 200px or more, and a narrow window scrolls the grid sideways instead of crushing it (S49). */}
      <div className="overflow-x-auto">
      <table className="w-full min-w-[860px] table-fixed border-collapse">
        <caption className="sr-only">{props.caption ?? "Invoice lines"}</caption>
        <thead>
          <tr className="border-b border-border">
            <th scope="col" className={`${TH} w-8`}>
              #
            </th>
            <th scope="col" className={`${TH} w-[170px]`}>
              Item
            </th>
            <th scope="col" className={TH}>
              Description
            </th>
            <th scope="col" className={`${TH} w-[84px]`}>
              Qty
            </th>
            <th scope="col" className={`${TH} w-[130px]`}>
              Rate (₹)
            </th>
            <th scope="col" className={`${TH} w-[84px]`}>
              GST %
            </th>
            <th scope="col" className={`${TH} w-[120px] text-right`}>
              Amount
            </th>
            <th scope="col" className={`${TH} w-10`}>
              <span className="sr-only">Remove</span>
            </th>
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
                    aria-label={`Item, line ${n}`}
                    className="h-8"
                    value={l.itemId}
                    onChange={(e) => {
                      // The select never stays on "+ New item": its value is ours, so it keeps showing the previous choice.
                      if (e.target.value === NEW) setCreatingFor(l.key);
                      else pick(l.key, e.target.value);
                    }}
                  >
                    {props.allowNewItem === true && <option value={NEW}>+ New item</option>}
                    <option value="">No item</option>
                    {activeItems.map((it) => (
                      <option key={it.id} value={it.id}>
                        {it.name}
                      </option>
                    ))}
                  </Select>
                </td>
                <td className={TD}>
                  <Input
                    id={`${id}-description`}
                    aria-label={`Description, line ${n}`}
                    className="h-8"
                    value={l.description}
                    aria-invalid={errors[`${id}-description`] !== undefined}
                    aria-describedby={errors[`${id}-description`] !== undefined ? `${id}-description-error` : undefined}
                    onChange={(e) => props.onChange(l.key, { description: e.target.value })}
                  />
                  <Err id={`${id}-description-error`} text={errors[`${id}-description`]} />
                </td>
                <td className={TD}>
                  <Input
                    id={`${id}-quantity`}
                    aria-label={`Quantity, line ${n}`}
                    inputMode="numeric"
                    className="h-8 text-right tabular-nums"
                    value={l.quantity}
                    aria-invalid={errors[`${id}-quantity`] !== undefined}
                    aria-describedby={errors[`${id}-quantity`] !== undefined ? `${id}-quantity-error` : undefined}
                    onChange={(e) => props.onChange(l.key, { quantity: e.target.value })}
                  />
                  <Err id={`${id}-quantity-error`} text={errors[`${id}-quantity`]} />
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
                <td className={TD}>
                  <Input
                    id={`${id}-gst`}
                    aria-label={`GST percent, line ${n}`}
                    inputMode="decimal"
                    className="h-8 text-right tabular-nums"
                    value={l.gst}
                    placeholder="Default"
                    aria-invalid={errors[`${id}-gst`] !== undefined}
                    aria-describedby={errors[`${id}-gst`] !== undefined ? `${id}-gst-error` : undefined}
                    onChange={(e) => props.onChange(l.key, { gst: e.target.value })}
                    onKeyDown={(e) => enterAdds(e, i)}
                  />
                  <Err id={`${id}-gst-error`} text={errors[`${id}-gst`]} />
                </td>
                <td className={`${TD} pt-2 text-right ${props.dimmed ? "opacity-50" : ""}`}>
                  {amount === undefined ? <span aria-label="Not worked out yet">—</span> : <MoneyText paise={amount} />}
                </td>
                <td className={TD}>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    aria-label={`Remove line ${n}`}
                    disabled={lines.length === 1}
                    onClick={() => props.onRemove(l.key)}
                  >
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
      {creatingFor !== null && (
        <NewItemDialog
          onCancel={() => {
            refocus(`line-${creatingFor}-item`);
            setCreatingFor(null);
          }}
          onSaved={(itemId) => {
            refocus(`line-${creatingFor}-item`);
            setJustAdded({ key: creatingFor, itemId });
            setCreatingFor(null);
          }}
        />
      )}
    </div>
  );
}
