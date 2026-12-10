import { useMemo, useState, type ReactElement } from "react";
import { AmountBox } from "@/components/ui/amount-box";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { MoneyText } from "@/components/ui/money-text";
import { formatDateShort } from "../../../lib/date-entry.js";
import { formatRupees, parseRupees } from "../../../lib/format.js";
import { postMatch, useLivePreview, type DocumentMatch, type StatementLine } from "./api.js";
import { DifferenceFooter } from "./DifferenceFooter.js";
import { usePostFlow } from "./post-flow.js";

const docKey = (d: DocumentMatch): string => `${d.kind}:${d.id}`;

/**
 * "Find other matches": pick several invoices (or bills) and say how much of the bank line goes to each.
 * Matched so far and the difference are the server's match preview; Match waits for a difference of zero.
 */
export function MatchDialog(props: {
  open: boolean;
  onClose: () => void;
  line: StatementLine;
  documents: DocumentMatch[];
  onPosted: (message: string) => void | Promise<void>;
}): ReactElement {
  const { line, documents } = props;
  const [picked, setPicked] = useState<Record<string, string>>({});

  const analysis = useMemo(() => {
    const docs: { kind: "INVOICE" | "BILL"; id: string; amountPaise: number }[] = [];
    const problems = new Map<string, string>();
    for (const d of documents) {
      const text = picked[docKey(d)];
      if (text === undefined) continue;
      const paise = parseRupees(text);
      if (paise === null || paise <= 0) problems.set(docKey(d), "Enter an amount above zero, like 150 or 150.50.");
      else docs.push({ kind: d.kind, id: d.id, amountPaise: paise });
    }
    return { docs, problems };
  }, [documents, picked]);

  const body = analysis.docs.length > 0 ? { documents: analysis.docs } : null;
  const live = useLivePreview("match", line.id, body);
  const flow = usePostFlow(props.onPosted);
  const canMatch = live.fresh && live.reply?.balanced === true && analysis.problems.size === 0 && body !== null && !flow.busy;

  const match = (): void => {
    if (body === null) return;
    void flow.start({
      getPreview: async () => live.reply ?? (await postMatch(line.id, { ...body, confirm: false })),
      send: (backdated) => postMatch(line.id, { ...body, confirm: true, ...(backdated ? { confirmBackdatedMonth: true } : {}) }),
      title: "Match this bank line?",
      confirmLabel: "Match",
      done: "Line matched",
    });
  };

  return (
    <Dialog open={props.open} onOpenChange={(o) => { if (!o) props.onClose(); }}>
      <DialogContent className="flex max-h-[90vh] w-[min(880px,calc(100%-32px))] flex-col gap-0 overflow-hidden p-0">
        <DialogHeader className="px-ds-6 pt-ds-6 pb-ds-3">
          <DialogTitle>Find other matches</DialogTitle>
          <DialogDescription>
            Tick the {line.amountPaise > 0 ? "invoices" : "bills"} this {line.amountPaise > 0 ? "money in" : "money out"} pays and say how much goes to each. Match is available when the difference reaches zero.
          </DialogDescription>
        </DialogHeader>
        <div className="flex-1 overflow-y-auto px-ds-6 pb-ds-4">
          {documents.length === 0 ? (
            <p className="text-body text-text-muted">
              No open {line.amountPaise > 0 ? "invoices" : "bills"} to match. Money coming in can only be matched to invoices, and money going out to bills.
            </p>
          ) : (
            <ul className="m-0 flex list-none flex-col gap-ds-2 p-0">
              {documents.map((d) => {
                const k = docKey(d);
                const on = picked[k] !== undefined;
                const problem = analysis.problems.get(k);
                return (
                  <li key={k} className="flex flex-wrap items-start gap-ds-3 rounded-md border border-border p-ds-3">
                    <Checkbox
                      id={`pick-${k}`}
                      className="mt-1"
                      checked={on}
                      onCheckedChange={(c) =>
                        setPicked((p) => {
                          const next = { ...p };
                          if (c === true) next[k] = formatRupees(d.outstandingPaise);
                          else delete next[k];
                          return next;
                        })
                      }
                    />
                    <label htmlFor={`pick-${k}`} className="flex min-w-[220px] flex-1 cursor-pointer flex-col">
                      <span className="text-body-medium">{d.kind === "INVOICE" ? "Invoice" : "Bill"} {d.number} · {d.partyName}</span>
                      <span className="text-small text-text-muted">
                        {formatDateShort(d.date)} · {d.businessName} · still due <MoneyText paise={d.outstandingPaise} />
                      </span>
                    </label>
                    {on && (
                      <AmountBox
                        id={`match-amount-${k}`}
                        label="Amount to match"
                        accessibleName={`Amount to match to ${d.number}`}
                        value={picked[k] ?? ""}
                        onChange={(v) => setPicked((p) => ({ ...p, [k]: v }))}
                        {...(problem !== undefined ? { error: problem } : {})}
                      />
                    )}
                  </li>
                );
              })}
            </ul>
          )}
          {(live.error ?? flow.error) !== null && <p role="alert" className="mt-ds-3 text-body text-danger">{live.error ?? flow.error}</p>}
        </div>
        <DifferenceFooter bankPaise={line.amountPaise} preview={body === null ? null : live.reply} soFarLabel="Matched so far" leftWord="left to match" loading={live.loading} />
        <div className="flex justify-end gap-ds-2 border-t border-border px-ds-6 py-ds-3">
          <Button type="button" variant="outline" onClick={props.onClose}>Cancel</Button>
          <Button type="button" disabled={!canMatch} onClick={match}>Match</Button>
        </div>
        {flow.dialog}
      </DialogContent>
    </Dialog>
  );
}
