import { useQueryClient } from "@tanstack/react-query";
import { useState, type ReactElement } from "react";
import { toast } from "sonner";
import { checkAmount, AmountBox } from "@/components/ui/amount-box";
import { Button } from "@/components/ui/button";
import { DateInput } from "@/components/ui/date-input";
import { ITEM_QUERY_KEYS, addItemPrice, itemPricesKey, messageOf, removeItemPrice, useItemPrices, useToday, type ItemRow } from "./api.js";
import { formatDateShort } from "../../lib/date-entry.js";
import { formatRupees } from "../../lib/format.js";

/** Dated price list of one saved item: newest first, add a price from a date, remove one. Money comes from the server. */
export function DatedPrices({ item }: { item: ItemRow }): ReactElement {
  const qc = useQueryClient();
  const prices = useItemPrices(item.id);
  const today = useToday();
  const [from, setFrom] = useState("");
  const [amount, setAmount] = useState("");
  const [errors, setErrors] = useState<{ from?: string; amount?: string }>({});
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  const refresh = async (): Promise<void> => {
    await Promise.all([qc.invalidateQueries({ queryKey: itemPricesKey(item.id) }), ...ITEM_QUERY_KEYS.map((queryKey) => qc.invalidateQueries({ queryKey }))]);
  };

  const add = async (): Promise<void> => {
    if (busy) return;
    const found: { from?: string; amount?: string } = {};
    if (from === "") found.from = "Enter the date the price starts.";
    const checked = checkAmount(amount);
    if ("error" in checked) found.amount = checked.error;
    setErrors(found);
    if (found.from !== undefined || "error" in checked) return;
    setBusy(true);
    setProblem(null);
    try {
      const result = await addItemPrice(item.id, { pricePaise: checked.paise, effectiveFrom: from });
      setFrom("");
      setAmount("");
      await refresh();
      const n = result.frozenChallans;
      toast.success(n === 1 ? "Saved. 1 delivered challan keeps its old rate." : n > 1 ? `Saved. ${n} delivered challans keep their old rate.` : "Saved.");
    } catch (e) {
      setProblem(messageOf(e));
    } finally {
      setBusy(false);
    }
  };

  const remove = async (priceId: string): Promise<void> => {
    if (busy) return;
    setBusy(true);
    setProblem(null);
    try {
      await removeItemPrice(item.id, priceId);
      await refresh();
    } catch (e) {
      setProblem(messageOf(e));
    } finally {
      setBusy(false);
    }
  };

  const rows = prices.data ?? [];
  const showCurrent = item.currentPricePaise != null && item.currentPricePaise !== item.sellingPricePaise;

  return (
    <div className="flex flex-col gap-ds-3">
      {showCurrent && (
        <p className="text-body">
          Current price <span className="tabular-nums">₹{formatRupees(item.currentPricePaise)}</span>
        </p>
      )}
      {rows.length > 0 && (
        <table className="w-full max-w-[420px] text-body">
          <caption className="sr-only">Dated prices</caption>
          <thead>
            <tr className="text-small text-text-muted">
              <th scope="col" className="py-ds-1 text-left font-normal">From</th>
              <th scope="col" className="py-ds-1 text-right font-normal">Price</th>
              <th scope="col" className="py-ds-1"><span className="sr-only">Remove</span></th>
            </tr>
          </thead>
          <tbody>
            {rows.map((p) => (
              <tr key={p.id} className="border-t border-border">
                <td className="py-ds-2 tabular-nums">{formatDateShort(p.effectiveFrom)}</td>
                <td className="py-ds-2 text-right tabular-nums">₹{formatRupees(p.pricePaise)}</td>
                <td className="py-ds-2 text-right">
                  <Button type="button" variant="ghost" size="sm" disabled={busy} aria-label={`Remove price from ${formatDateShort(p.effectiveFrom)}`} onClick={() => void remove(p.id)}>
                    Remove
                  </Button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <div className="flex flex-wrap items-start gap-x-ds-4 gap-y-ds-3">
        <DateInput id="item-price-from" label="Price from" value={from} today={today.data?.today ?? ""} error={errors.from} onChange={(iso) => { setFrom(iso); setErrors((p) => ({ ...p, from: undefined })); }} />
        <AmountBox id="item-price-amount" label="New price" value={amount} onChange={(v) => { setAmount(v); setErrors((p) => ({ ...p, amount: undefined })); }} error={errors.amount} />
        <div className="pt-ds-6">
          <Button type="button" variant="outline" disabled={busy} onClick={() => void add()}>
            Add price
          </Button>
        </div>
      </div>
      {problem !== null && (
        <p role="alert" className="text-small text-danger">
          {problem}
        </p>
      )}
    </div>
  );
}
