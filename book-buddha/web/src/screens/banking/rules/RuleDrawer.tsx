import { useId, useMemo, useState, type ReactElement } from "react";
import { toast } from "sonner";
import { AmountBox, checkAmount } from "@/components/ui/amount-box";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { SheetBody, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { FOCUS_RING } from "../../../app/BusinessSwitcher.js";
import { formatRupees } from "../../../lib/format.js";
import { useDebounced, useBankAccounts } from "../../invoices/editor/editor-api.js";
import { useChart } from "../../opening/api.js";
import { PlusIcon, CloseIcon } from "../../../ui/icons.js";
import {
  isCategory,
  useRuleMatchCount,
  useSaveRule,
  type BankRule,
  type ConditionField,
  type ConditionOperator,
  type Direction,
  type MatchMode,
  type RuleAction,
  type RuleCondition,
  type RuleDraft,
} from "./api.js";
import { DIRECTION_WORDS, FIELD_WORDS, OPERATOR_WORDS, operatorsFor } from "./words.js";

interface Row {
  key: number;
  field: ConditionField;
  operator: ConditionOperator;
  text: string;
}

let nextKey = 1;
const blankRow = (): Row => ({ key: nextKey++, field: "DESCRIPTION", operator: "CONTAINS", text: "" });

function rowsOf(rule: BankRule | null): Row[] {
  if (rule === null || rule.conditions.length === 0) return [blankRow()];
  return rule.conditions.map((c) => ({
    key: nextKey++,
    field: c.field,
    operator: c.operator,
    text: c.field === "AMOUNT" ? formatRupees(c.valuePaise) : (c.valueText ?? ""),
  }));
}

/** The rows as the server wants them, or null while any row is unfinished. */
function conditionsOf(rows: Row[]): RuleCondition[] | null {
  const out: RuleCondition[] = [];
  for (const r of rows) {
    if (r.field === "AMOUNT") {
      const a = checkAmount(r.text);
      if ("error" in a) return null;
      out.push({ field: r.field, operator: r.operator, valueText: null, valuePaise: a.paise });
    } else {
      if (r.text.trim() === "") return null;
      out.push({ field: r.field, operator: r.operator, valueText: r.text.trim(), valuePaise: null });
    }
  }
  return out.length > 0 ? out : null;
}

const SENTENCE = "text-body text-text";

/** The right-hand drawer, read as one sentence. It only ever fills in suggestions: there is no way to post from here. */
export function RuleDrawer(props: { companyId: string | null; rule: BankRule | null; onDone: () => void }): ReactElement {
  const { companyId, rule, onDone } = props;
  const id = useId();
  const banks = (useBankAccounts(companyId).data ?? []).filter((b) => b.active);
  const chart = useChart(companyId).data ?? [];

  const [name, setName] = useState(rule?.name ?? "");
  const [direction, setDirection] = useState<Direction>(rule?.direction ?? "OUT");
  const [scope, setScope] = useState(rule?.accountScope ?? "");
  const [matchMode, setMatchMode] = useState<MatchMode>(rule?.matchMode ?? "ALL");
  const [rows, setRows] = useState<Row[]>(() => rowsOf(rule));
  const [action, setAction] = useState<RuleAction>(rule?.action ?? "ADD");
  const [target, setTarget] = useState(rule?.targetAccount ?? "");
  const [party, setParty] = useState(rule?.partyName ?? "");
  const [memo, setMemo] = useState(rule?.memo ?? "");
  const [tried, setTried] = useState(false);
  const save = useSaveRule(companyId, rule?.id ?? null);

  const categories = useMemo(() => {
    const list = chart.filter(isCategory);
    // A rule saved earlier keeps showing its account even if it has since been switched off.
    if (rule?.action === "ADD" && target !== "" && !list.some((a) => a.code === target)) {
      const own = chart.find((a) => a.code === target);
      if (own) list.push(own);
    }
    return list;
  }, [chart, rule, target]);
  const transferTargets = banks.filter((b) => b.code !== scope);

  const conditions = conditionsOf(rows);
  const draft: RuleDraft | null =
    conditions === null
      ? null
      : {
          name: name.trim(),
          accountScope: scope === "" ? null : scope,
          direction,
          matchMode,
          action,
          targetAccount: target,
          partyName: party.trim() === "" ? null : party.trim(),
          memo: memo.trim() === "" ? null : memo.trim(),
          conditions,
        };

  // The match count does not depend on what the rule suggests, but the server insists on a valid target:
  // until one is chosen, any real one stands in for the count.
  const standIn = action === "ADD" ? categories[0]?.code : transferTargets[0]?.code;
  const testDraft: RuleDraft | null =
    draft === null || (draft.targetAccount === "" && standIn === undefined)
      ? null
      : { ...draft, name: draft.name === "" ? "Draft rule" : draft.name, targetAccount: draft.targetAccount === "" ? (standIn ?? "") : draft.targetAccount };
  const debounced = useDebounced(testDraft, 350);
  const accountCodes = scope === "" ? banks.map((b) => b.code) : [scope];
  const count = useRuleMatchCount(companyId, debounced, accountCodes);

  const patchRow = (key: number, change: Partial<Row>): void => setRows((rs) => rs.map((r) => (r.key === key ? { ...r, ...change } : r)));
  const changeField = (key: number, field: ConditionField): void =>
    patchRow(key, { field, operator: operatorsFor(field)[0] ?? "EQUALS", text: "" });

  const problem = (): string | null => {
    if (name.trim() === "") return "Give the rule a name.";
    if (conditions === null) return "Finish each condition: type the text or amount to look for.";
    if (target === "") return action === "ADD" ? "Choose the category to suggest." : "Choose the bank account to suggest.";
    return null;
  };
  const issue = problem();

  const submit = (): void => {
    setTried(true);
    if (issue !== null || draft === null) return;
    save.mutate(draft, {
      onSuccess: () => {
        toast.success(rule === null ? `Rule "${draft.name}" saved.` : `Rule "${draft.name}" updated.`);
        onDone();
      },
    });
  };

  const n = count.data;
  const matchText =
    testDraft === null
      ? "Fill in the conditions to see how many lines this rule would suggest for."
      : count.isError
        ? "Couldn't count the matching lines just now."
        : n === undefined
          ? "Counting the lines waiting for review…"
          : `This rule matches ${n} ${n === 1 ? "line" : "lines"} waiting for review.`;

  return (
    <>
      <SheetHeader>
        <div className="flex min-w-0 flex-col gap-1">
          <SheetTitle>{rule === null ? "New bank rule" : "Edit bank rule"}</SheetTitle>
          <SheetDescription>Rules only fill in suggestions for lines waiting for review. They never post anything.</SheetDescription>
        </div>
        <button type="button" onClick={onDone} aria-label="Close" className={`ml-ds-4 inline-flex size-8 shrink-0 items-center justify-center rounded-md text-text-muted hover:bg-surface-sunken ${FOCUS_RING}`}>
          <CloseIcon size={20} />
        </button>
      </SheetHeader>
      <SheetBody>
        <form
          id={`${id}-form`}
          onSubmit={(e) => {
            e.preventDefault();
            submit();
          }}
          className="flex flex-col gap-ds-6"
          noValidate
        >
          <div className="flex flex-col gap-1">
            <label htmlFor={`${id}-name`} className="text-small text-text-muted">Rule name</label>
            <Input id={`${id}-name`} value={name} onChange={(e) => setName(e.target.value)} placeholder="For example, UPI payments" aria-invalid={tried && name.trim() === ""} />
          </div>

          <fieldset className="flex flex-col gap-ds-3">
            <legend className="mb-ds-2 text-body-medium">Apply to lines that are</legend>
            <div className="flex flex-wrap items-center gap-ds-2">
              <label htmlFor={`${id}-dir`} className="sr-only">Money direction</label>
              <Select id={`${id}-dir`} className="w-[190px]" value={direction} onChange={(e) => setDirection(e.target.value as Direction)}>
                <option value="OUT">{DIRECTION_WORDS.OUT}</option>
                <option value="IN">{DIRECTION_WORDS.IN}</option>
                <option value="ANY">{DIRECTION_WORDS.ANY}</option>
              </Select>
              <span className={SENTENCE}>in</span>
              <label htmlFor={`${id}-scope`} className="sr-only">Bank account</label>
              <Select id={`${id}-scope`} className="w-[220px]" value={scope} onChange={(e) => setScope(e.target.value)}>
                <option value="">All bank accounts</option>
                {banks.map((b) => <option key={b.code} value={b.code}>{b.name}</option>)}
              </Select>
            </div>
          </fieldset>

          <fieldset className="flex flex-col gap-ds-3">
            <legend className="mb-ds-2 flex flex-wrap items-center gap-ds-2 text-body-medium">
              <span>and match</span>
              <label htmlFor={`${id}-mode`} className="sr-only">Match all or any of the conditions</label>
              <Select id={`${id}-mode`} className="inline-block w-[90px]" value={matchMode} onChange={(e) => setMatchMode(e.target.value as MatchMode)}>
                <option value="ALL">All</option>
                <option value="ANY">Any</option>
              </Select>
              <span>of these:</span>
            </legend>
            <ul className="flex list-none flex-col gap-ds-3 p-0">
              {rows.map((r, i) => (
                <li key={r.key} className="flex flex-wrap items-start gap-ds-2">
                  <div>
                    <label htmlFor={`${id}-f${r.key}`} className="sr-only">Condition {i + 1}: what to look at</label>
                    <Select id={`${id}-f${r.key}`} className="w-[120px]" value={r.field} onChange={(e) => changeField(r.key, e.target.value as ConditionField)}>
                      {(["DESCRIPTION", "REFERENCE", "AMOUNT"] as const).map((f) => <option key={f} value={f}>{FIELD_WORDS[f]}</option>)}
                    </Select>
                  </div>
                  <div>
                    <label htmlFor={`${id}-o${r.key}`} className="sr-only">Condition {i + 1}: how to compare</label>
                    <Select id={`${id}-o${r.key}`} className="w-[150px]" value={r.operator} onChange={(e) => patchRow(r.key, { operator: e.target.value as ConditionOperator })}>
                      {operatorsFor(r.field).map((o) => <option key={o} value={o}>{OPERATOR_WORDS[o]}</option>)}
                    </Select>
                  </div>
                  {r.field === "AMOUNT" ? (
                    <AmountBox
                      id={`${id}-v${r.key}`}
                      label={`Condition ${i + 1}: amount`}
                      hideLabel
                      value={r.text}
                      onChange={(text) => patchRow(r.key, { text })}
                      error={tried && r.text.trim() !== "" && "error" in checkAmount(r.text) ? "Enter rupees above zero, like 500." : undefined}
                      className="w-[140px]"
                    />
                  ) : (
                    <div className="min-w-[140px] flex-1">
                      <label htmlFor={`${id}-v${r.key}`} className="sr-only">Condition {i + 1}: text to look for</label>
                      <Input id={`${id}-v${r.key}`} value={r.text} onChange={(e) => patchRow(r.key, { text: e.target.value })} placeholder="Text to look for" aria-invalid={tried && r.text.trim() === ""} />
                    </div>
                  )}
                  {rows.length > 1 && (
                    <button type="button" aria-label={`Remove condition ${i + 1}`} onClick={() => setRows((rs) => rs.filter((x) => x.key !== r.key))} className={`inline-flex size-9 shrink-0 items-center justify-center rounded-md text-text-muted hover:bg-surface-sunken ${FOCUS_RING}`}>
                      <CloseIcon size={16} />
                    </button>
                  )}
                </li>
              ))}
            </ul>
            <div>
              <button type="button" onClick={() => setRows((rs) => [...rs, blankRow()])} className={`inline-flex h-8 items-center gap-1 rounded-md px-ds-2 text-body-medium text-primary hover:bg-primary-tint ${FOCUS_RING}`}>
                <PlusIcon size={16} />
                Add a condition
              </button>
            </div>
          </fieldset>

          <fieldset className="flex flex-col gap-ds-3">
            <legend className="mb-ds-2 text-body-medium">Then suggest:</legend>
            <div className="flex flex-col gap-1">
              <label htmlFor={`${id}-action`} className="text-small text-text-muted">What to suggest</label>
              <Select
                id={`${id}-action`}
                value={action}
                onChange={(e) => {
                  setAction(e.target.value as RuleAction);
                  setTarget("");
                }}
              >
                <option value="ADD">A category for the line</option>
                <option value="TRANSFER">A transfer to another bank account</option>
              </Select>
            </div>
            <div className="flex flex-col gap-1">
              <label htmlFor={`${id}-target`} className="text-small text-text-muted">{action === "ADD" ? "Category" : "Move the money to"}</label>
              <Select id={`${id}-target`} value={target} onChange={(e) => setTarget(e.target.value)} aria-invalid={tried && target === ""}>
                <option value="">{action === "ADD" ? "Choose a category" : "Choose a bank account"}</option>
                {action === "ADD"
                  ? categories.map((a) => <option key={a.code} value={a.code}>{a.name}</option>)
                  : transferTargets.map((b) => <option key={b.code} value={b.code}>{b.name}</option>)}
              </Select>
            </div>
            <div className="flex flex-col gap-1">
              <label htmlFor={`${id}-party`} className="text-small text-text-muted">Customer or supplier name (optional)</label>
              <Input id={`${id}-party`} value={party} onChange={(e) => setParty(e.target.value)} />
            </div>
            <div className="flex flex-col gap-1">
              <label htmlFor={`${id}-memo`} className="text-small text-text-muted">Memo (optional)</label>
              <Input id={`${id}-memo`} value={memo} onChange={(e) => setMemo(e.target.value)} />
            </div>
          </fieldset>

          <p role="status" aria-live="polite" className="rounded-md bg-surface-sunken px-ds-3 py-ds-3 text-body">{matchText}</p>
        </form>
      </SheetBody>
      <SheetFooter>
        {tried && issue !== null && <p role="alert" className="text-small text-danger">{issue}</p>}
        {save.isError && <p role="alert" className="text-small text-danger">{save.error instanceof Error ? save.error.message : "Something went wrong. Try again."}</p>}
        <div className="flex justify-end gap-ds-2">
          <Button type="button" variant="outline" onClick={onDone}>Cancel</Button>
          <Button type="submit" form={`${id}-form`} disabled={save.isPending}>{save.isPending ? "Saving…" : "Save"}</Button>
        </div>
      </SheetFooter>
    </>
  );
}
