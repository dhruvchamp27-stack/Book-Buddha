import type { ReactElement } from "react";
import { MoneyText } from "@/components/ui/money-text";
import type { PreviewReply } from "./api.js";

/**
 * The pinned footer of the Split and Find other matches dialogs: Bank line, so far, Difference.
 * Every figure except the bank line (one number from the lines list) comes from the server's preview; nothing is added here.
 * Above zero the money is still to be placed; below zero too much has been placed.
 */
export function DifferenceFooter(props: {
  bankPaise: number;
  preview: PreviewReply | null;
  soFarLabel: string;
  leftWord: string;
  loading: boolean;
}): ReactElement {
  const { preview } = props;
  const allocated = preview?.allocatedPaise;
  const diff = preview?.differencePaise;
  const balanced = preview?.balanced === true;
  const warn = diff !== undefined && diff !== 0;
  let words = "Fill in the lines to see what is left.";
  if (diff !== undefined) {
    if (diff > 0) words = `${props.leftWord}`;
    else if (diff < 0) words = "too much";
    else words = "nothing left, it adds up";
  }
  return (
    <div className="flex flex-wrap items-end justify-between gap-ds-4 border-t border-border bg-surface-sunken px-ds-4 py-ds-3" data-testid="difference-footer">
      <dl className="m-0 flex flex-wrap gap-x-ds-6 gap-y-ds-2">
        <div className="flex flex-col">
          <dt className="text-small text-text-muted">Bank line</dt>
          <dd className="m-0 text-body-medium"><MoneyText paise={Math.abs(props.bankPaise)} withSign /></dd>
        </div>
        <div className="flex flex-col">
          <dt className="text-small text-text-muted">{props.soFarLabel}</dt>
          <dd className="m-0 text-body-medium" data-testid="so-far">
            {allocated === undefined ? <span className="text-text-muted">—</span> : <MoneyText paise={allocated} withSign />}
          </dd>
        </div>
      </dl>
      <div className="flex flex-col items-end text-right" aria-live="polite" aria-busy={props.loading}>
        <span className="text-small text-text-muted">Difference</span>
        <span className={`text-h1 ${warn ? "text-warning" : balanced ? "text-success" : "text-text"}`} data-testid="difference">
          {diff === undefined ? <span className="text-text-muted">—</span> : <MoneyText paise={Math.abs(diff)} withSign />}
        </span>
        <span className={`text-small ${warn ? "text-warning" : "text-text-muted"}`} data-testid="difference-words">{words}</span>
      </div>
    </div>
  );
}
