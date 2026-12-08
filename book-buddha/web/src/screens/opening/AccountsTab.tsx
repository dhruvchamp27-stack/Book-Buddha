import { useMemo, useState, type ReactElement } from "react";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import { formatDate, formatRupees } from "../../lib/format.js";
import { PlusIcon, CloseIcon } from "../../ui/icons.js";
import { isTypable, saveSet, type ChartAccount, type OpeningLine, type OpeningSet } from "./api.js";
import { AmountBox, checkAmount } from "@/components/ui/amount-box";
import { ReverseButton, SectionCard, StatusChip, TD, TDR, TH, THR } from "./fields.js";
import { useWriter } from "./writer.js";

/** Plain words for which side an account is on. Assets are what we have; the rest is what we owe or own. */
export function sideWords(type: string | undefined, side: "debit" | "credit"): string {
  if (type === "ASSET" || type === undefined) return side === "debit" ? "We have" : "Overdrawn";
  return side === "credit" ? "We owe / capital" : "In our favour";
}

interface Row {
  key: number;
  account: string;
  amount: string;
  /** True when the row is the opposite of the account's usual side (an overdrawn bank, say). */
  opposite: boolean;
}

type RowErrors = { account?: string; amount?: string };

let nextKey = 1;
const blankRow = (): Row => ({ key: nextKey++, account: "", amount: "", opposite: false });

/** Which column a row goes in: assets usually debit, everything else credit; "opposite" flips it. */
function sideOf(type: string | undefined, opposite: boolean): "debit" | "credit" {
  const usual = type === "ASSET" || type === undefined ? "debit" : "credit";
  if (!opposite) return usual;
  return usual === "debit" ? "credit" : "debit";
}

/**
 * Typed rows -> the lines to send, and the live preview. Integer paise throughout. A row that is
 * completely blank is skipped; a half-filled or bad row is reported in `errors` and left out of the sums.
 */
export function buildLines(
  rows: readonly Row[],
  typeOf: (code: string) => string | undefined,
): { lines: OpeningLine[]; errors: Record<number, RowErrors>; gapPaise: number } {
  const lines: OpeningLine[] = [];
  const errors: Record<number, RowErrors> = {};
  let debit = 0;
  let credit = 0;
  for (const row of rows) {
    if (row.account === "" && row.amount.trim() === "") continue;
    const problem: RowErrors = {};
    if (row.account === "") problem.account = "Pick an account.";
    const checked = checkAmount(row.amount);
    if ("error" in checked) problem.amount = checked.error;
    if (problem.account !== undefined || problem.amount !== undefined || !("paise" in checked)) {
      errors[row.key] = problem;
      continue;
    }
    const side = sideOf(typeOf(row.account), row.opposite);
    lines.push({ account: row.account, debitPaise: side === "debit" ? checked.paise : 0, creditPaise: side === "credit" ? checked.paise : 0 });
    if (side === "debit") debit += checked.paise;
    else credit += checked.paise;
  }
  return { lines, errors, gapPaise: debit - credit };
}

export function AccountsTab({
  businessId,
  chart,
  sets,
  requireDate,
}: {
  businessId: string;
  chart: readonly ChartAccount[];
  sets: readonly OpeningSet[];
  /** The opening date as ISO, or null (the page then shows what is wrong with the date). */
  requireDate: () => string | null;
}): ReactElement {
  const writer = useWriter();
  const [rows, setRows] = useState<Row[]>(() => [blankRow()]);
  const [shown, setShown] = useState(false);

  const typable = useMemo(() => chart.filter(isTypable), [chart]);
  const byCode = useMemo(() => new Map(chart.map((a) => [a.code, a])), [chart]);
  const built = buildLines(rows, (code) => byCode.get(code)?.type);
  const hasLive = sets.some((s) => s.reversedAt === null);
  const anyTyped = rows.some((r) => r.account !== "" || r.amount.trim() !== "");

  const update = (key: number, patch: Partial<Row>): void =>
    setRows((prev) => prev.map((r) => (r.key === key ? { ...r, ...patch } : r)));

  const save = (): void => {
    setShown(true);
    if (Object.keys(built.errors).length > 0 || built.lines.length === 0) return;
    const asAt = requireDate();
    if (asAt === null) return;
    const body = { businessId, asAt, lines: built.lines };
    writer.run({
      send: (flags) => saveSet({ ...body, ...flags }),
      onDone: () => {
        setRows([blankRow()]);
        setShown(false);
      },
      doneText: "Saved.",
    });
  };

  const gap = built.gapPaise;
  const gapNote = gap === 0 ? "nothing to park, it balances" : gap > 0 ? "we have more than we owe" : "we owe more than we have";

  return (
    <div className="flex min-w-0 flex-col gap-ds-6">
      <SectionCard
        title="What the business had and owed"
        hint="Pick each account and type its balance on the opening date. Customers and suppliers go in their own tabs."
      >
        {hasLive ? (
          <p role="status" className="rounded-md border border-border bg-surface-sunken px-ds-4 py-ds-3 text-body">
            These balances are already saved. To change them, reverse the set below, then enter the corrected one.
          </p>
        ) : (
          <>
            <ul className="flex flex-col gap-ds-3" aria-label="Account balances">
              {rows.map((row, i) => {
                const type = byCode.get(row.account)?.type;
                const err = shown ? built.errors[row.key] : undefined;
                return (
                  <li key={row.key} className="flex flex-wrap items-start gap-ds-3">
                    <div className="flex min-w-[220px] flex-1 flex-col gap-1">
                      <label htmlFor={`op-acc-${row.key}`} className="sr-only">{`Account ${i + 1}`}</label>
                      <Select
                        id={`op-acc-${row.key}`}
                        value={row.account}
                        onChange={(e) => update(row.key, { account: e.target.value, opposite: false })}
                        aria-invalid={err?.account !== undefined}
                      >
                        <option value="">Select an account…</option>
                        {typable.map((a) => (
                          <option key={a.code} value={a.code}>
                            {a.name}
                          </option>
                        ))}
                      </Select>
                      {err?.account !== undefined && <p className="text-small text-danger">{err.account}</p>}
                    </div>
                    <div className="flex w-[170px] flex-col gap-1">
                      <label htmlFor={`op-side-${row.key}`} className="sr-only">{`Side for row ${i + 1}`}</label>
                      <Select
                        id={`op-side-${row.key}`}
                        value={row.opposite ? "opposite" : "usual"}
                        disabled={row.account === ""}
                        onChange={(e) => update(row.key, { opposite: e.target.value === "opposite" })}
                      >
                        <option value="usual">{sideWords(type, sideOf(type, false))}</option>
                        <option value="opposite">{sideWords(type, sideOf(type, true))}</option>
                      </Select>
                    </div>
                    <AmountBox
                      id={`op-amt-${row.key}`}
                      label={`Amount for row ${i + 1}`}
                      hideLabel
                      value={row.amount}
                      onChange={(v) => update(row.key, { amount: v })}
                      error={err?.amount}
                    />
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      aria-label={`Remove row ${i + 1}`}
                      disabled={rows.length === 1 && !anyTyped}
                      onClick={() => setRows((prev) => (prev.length === 1 ? [blankRow()] : prev.filter((r) => r.key !== row.key)))}
                    >
                      <CloseIcon size={16} />
                    </Button>
                  </li>
                );
              })}
            </ul>
            <div>
              <Button type="button" variant="outline" onClick={() => setRows((prev) => [...prev, blankRow()])}>
                <PlusIcon size={16} />
                Add row
              </Button>
            </div>
            <p aria-label="Preview" className="flex flex-wrap items-baseline justify-between gap-ds-3 border-t border-border pt-ds-4 text-body">
              <span className="text-text-muted">Preview of what you have typed. Parked in Opening Balance Equity (the difference):</span>
              <span className="text-body-medium tabular-nums">
                {`₹${formatRupees(Math.abs(gap))}`} <span className="text-small font-normal text-text-muted">({gapNote})</span>
              </span>
            </p>
            <div className="flex justify-end">
              <Button type="button" onClick={save} disabled={writer.busy} className="min-w-[96px]">
                {writer.busy ? "Saving…" : "Save balances"}
              </Button>
            </div>
          </>
        )}
      </SectionCard>

      <SectionCard title="Saved balances">
        {sets.length === 0 ? (
          <p className="text-body text-text-muted">No opening balances yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse">
              <thead>
                <tr className="border-b border-border">
                  <th scope="col" className={TH}>As at</th>
                  <th scope="col" className={TH}>What was entered</th>
                  <th scope="col" className={TH}>Status</th>
                  <th scope="col" className={THR}>
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {sets.map((s) => (
                  <tr key={s.id} className="border-b border-border align-top">
                    <td className={TD}>{formatDate(s.asAt)}</td>
                    <td className={TD}>
                      <ul className="flex flex-col gap-0.5">
                        {s.lines.map((l, i) => {
                          const a = byCode.get(l.account);
                          const side = l.debitPaise > 0 ? "debit" : "credit";
                          return (
                            <li key={i}>
                              {`${a?.name ?? l.account}: ₹${formatRupees(l.debitPaise > 0 ? l.debitPaise : l.creditPaise)} (${sideWords(a?.type, side)})`}
                            </li>
                          );
                        })}
                        {s.balancingLine !== null && (
                          <li className="text-text-muted">
                            {`Parked in Opening Balance Equity: ₹${formatRupees(s.balancingLine.debitPaise > 0 ? s.balancingLine.debitPaise : s.balancingLine.creditPaise)}`}
                          </li>
                        )}
                      </ul>
                    </td>
                    <td className={TD}>
                      <StatusChip reversed={s.reversedAt !== null} />
                    </td>
                    <td className={TDR}>{s.reversedAt === null && <ReverseButton route="sets" id={s.id} what="these opening balances" />}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </SectionCard>
    </div>
  );
}
