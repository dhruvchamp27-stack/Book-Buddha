import { useMemo, useState, type ReactElement } from "react";
import { AmountBox } from "@/components/ui/amount-box";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { FOCUS_RING } from "../../../app/BusinessSwitcher.js";
import { parseRupees } from "../../../lib/format.js";
import { CloseIcon, PlusIcon } from "../../../ui/icons.js";
import type { ChartAccount } from "../../opening/api.js";
import { postAdd, useLivePreview, type AddBody, type Split, type StatementLine } from "./api.js";
import { DifferenceFooter } from "./DifferenceFooter.js";
import { usePostFlow } from "./post-flow.js";

interface Row {
  key: number;
  accountCode: string;
  amount: string;
  description: string;
}
let nextKey = 1;
const blank = (accountCode = ""): Row => ({ key: nextKey++, accountCode, amount: "", description: "" });

/**
 * Split one bank line over several accounts. The footer's "Split so far" and "Difference" are the server's preview
 * (POST add, confirm:false, 300 ms after the last keystroke); the browser never adds the rows up.
 */
export function SplitDialog(props: {
  open: boolean;
  onClose: () => void;
  line: StatementLine;
  categories: ChartAccount[];
  firstAccount: string;
  partyName: string;
  memo: string;
  onPosted: (message: string) => void | Promise<void>;
}): ReactElement {
  const { line, categories } = props;
  const [rows, setRows] = useState<Row[]>(() => [blank(props.firstAccount), blank()]);

  const update = (key: number, patch: Partial<Row>): void => setRows((rs) => rs.map((r) => (r.key === key ? { ...r, ...patch } : r)));

  // Rows with nothing in them are ignored; a row with only half filled in blocks Post and says what is missing.
  const analysis = useMemo(() => {
    const splits: Split[] = [];
    const problems = new Map<number, string>();
    for (const r of rows) {
      const empty = r.accountCode === "" && r.amount.trim() === "" && r.description.trim() === "";
      if (empty) continue;
      const paise = parseRupees(r.amount);
      if (r.accountCode === "") problems.set(r.key, "Choose an account.");
      else if (paise === null || paise <= 0) problems.set(r.key, "Enter an amount above zero, like 150 or 150.50.");
      else splits.push({ accountCode: r.accountCode, amountPaise: paise, ...(r.description.trim() !== "" ? { description: r.description.trim() } : {}) });
    }
    return { splits, problems };
  }, [rows]);

  const body: AddBody | null = analysis.splits.length > 0
    ? { splits: analysis.splits, ...(props.partyName.trim() !== "" ? { partyName: props.partyName.trim() } : {}), ...(props.memo.trim() !== "" ? { narration: props.memo.trim() } : {}) }
    : null;
  const live = useLivePreview("add", line.id, body);
  const flow = usePostFlow(props.onPosted);

  const canPost = live.fresh && live.reply?.balanced === true && analysis.problems.size === 0 && body !== null && !flow.busy;

  const post = (): void => {
    if (body === null) return;
    void flow.start({
      getPreview: async () => live.reply ?? (await postAdd(line.id, { ...body, confirm: false })),
      send: (backdated) => postAdd(line.id, { ...body, confirm: true, ...(backdated ? { confirmBackdatedMonth: true } : {}) }),
      title: "Post this split?",
      confirmLabel: "Post",
      done: "Line posted",
    });
  };

  return (
    <Dialog open={props.open} onOpenChange={(o) => { if (!o) props.onClose(); }}>
      <DialogContent className="flex max-h-[90vh] w-[min(880px,calc(100%-32px))] flex-col gap-0 overflow-hidden p-0">
        <DialogHeader className="px-ds-6 pt-ds-6 pb-ds-3">
          <DialogTitle>Split this bank line</DialogTitle>
          <DialogDescription>
            Share the bank amount between accounts, for example Printing and GST. Post is available when the difference reaches zero.
          </DialogDescription>
        </DialogHeader>
        <div className="flex-1 overflow-y-auto px-ds-6 pb-ds-4">
          <ul className="m-0 flex list-none flex-col gap-ds-3 p-0">
            {rows.map((r, i) => {
              const problem = analysis.problems.get(r.key);
              return (
                <li key={r.key} className="flex flex-wrap items-start gap-ds-2">
                  <div className="flex min-w-[200px] flex-[2_1_200px] flex-col gap-1">
                    <label htmlFor={`split-account-${r.key}`} className="text-small text-text-muted">Account</label>
                    <Select id={`split-account-${r.key}`} value={r.accountCode} onChange={(e) => update(r.key, { accountCode: e.target.value })}>
                      <option value="">Choose an account</option>
                      {categories.map((a) => <option key={a.code} value={a.code}>{a.name}</option>)}
                    </Select>
                  </div>
                  <AmountBox id={`split-amount-${r.key}`} label="Amount" accessibleName={`Amount for line ${i + 1}`} value={r.amount} onChange={(v) => update(r.key, { amount: v })} {...(problem !== undefined && r.accountCode !== "" ? { error: problem } : {})} />
                  <div className="flex min-w-[160px] flex-[2_1_160px] flex-col gap-1">
                    <label htmlFor={`split-desc-${r.key}`} className="text-small text-text-muted">Description (optional)</label>
                    <Input id={`split-desc-${r.key}`} value={r.description} onChange={(e) => update(r.key, { description: e.target.value })} />
                  </div>
                  <button
                    type="button"
                    aria-label={`Remove line ${i + 1}`}
                    disabled={rows.length <= 1}
                    onClick={() => setRows((rs) => rs.filter((x) => x.key !== r.key))}
                    className={`mt-6 inline-flex size-8 items-center justify-center rounded-md border border-border-strong bg-surface hover:bg-surface-sunken disabled:opacity-40 ${FOCUS_RING}`}
                  >
                    <CloseIcon size={16} />
                  </button>
                  {problem !== undefined && r.accountCode === "" && <p className="w-full text-small text-danger">{problem}</p>}
                </li>
              );
            })}
          </ul>
          <Button type="button" variant="ghost" size="sm" className="mt-ds-3" onClick={() => setRows((rs) => [...rs, blank()])}>
            <PlusIcon size={16} />
            Add line
          </Button>
          {(live.error ?? flow.error) !== null && <p role="alert" className="mt-ds-3 text-body text-danger">{live.error ?? flow.error}</p>}
        </div>
        <DifferenceFooter bankPaise={line.amountPaise} preview={body === null ? null : live.reply} soFarLabel="Split so far" leftWord="left to split" loading={live.loading} />
        <div className="flex justify-end gap-ds-2 border-t border-border px-ds-6 py-ds-3">
          <Button type="button" variant="outline" onClick={props.onClose}>Cancel</Button>
          <Button type="button" disabled={!canPost} onClick={post}>Post</Button>
        </div>
        {flow.dialog}
      </DialogContent>
    </Dialog>
  );
}
