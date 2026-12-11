import { useMutation } from "@tanstack/react-query";
import { useState, type ReactElement } from "react";
import { useBusinesses, useCurrentBusiness } from "../../../app/BusinessSwitcher.js";
import { Button } from "../../../components/ui/button.js";
import { MoneyText } from "../../../components/ui/money-text.js";
import { apiGet } from "../../../lib/api.js";
import { formatDate } from "../../../lib/format.js";
import { CheckIcon, WarningIcon } from "../../../ui/icons.js";
import { messageOf } from "../api.js";

export interface IntegrityCheck {
  key: string;
  label: string;
  ok: boolean;
  detail: string;
  figures?: {
    leftLabel: string;
    leftPaise: number;
    rightLabel: string;
    rightPaise: number;
    differencePaise: number;
  };
}
export interface IntegrityResult {
  ok: boolean;
  checkedAt: string;
  checks: IntegrityCheck[];
}

/** Settings: run the books check and read the result line by line. */
export function BooksCheckSection(): ReactElement {
  const { companyId, businessId } = useCurrentBusiness();
  const businesses = useBusinesses(companyId);
  const scopeKey = `${companyId ?? ""}|${businessId ?? ""}`;
  const [result, setResult] = useState<{ scope: string; data: IntegrityResult } | undefined>(undefined);
  const run = useMutation({
    mutationFn: (v: { companyId: string; businessId: string | null }) =>
      apiGet<IntegrityResult>("/integrity-check", {
        companyId: v.companyId,
        ...(v.businessId !== null ? { businessId: v.businessId } : {}),
      }),
  });

  const businessName = businesses?.find((b) => b.id === businessId)?.name;
  const scopeWords = businessId === null ? "all your businesses" : businessName ?? "this business";
  const shown = result !== undefined && result.scope === scopeKey ? result.data : undefined;
  const failing = shown?.checks.filter((c) => !c.ok).length ?? 0;

  async function check(): Promise<void> {
    if (companyId === null) return;
    run.reset();
    try {
      const data = await run.mutateAsync({ companyId, businessId });
      setResult({ scope: scopeKey, data });
    } catch {
      // shown from run.error
    }
  }

  return (
    <div className="flex min-w-0 flex-col gap-ds-6">
      <h1 className="text-h1">Books check</h1>
      <section aria-label="Books check" className="flex max-w-[720px] flex-col gap-ds-4 rounded-md border border-border bg-surface p-ds-4 shadow-md">
        <p className="text-body text-text-muted">
          Checks that the books add up: debits equal credits, what customers and suppliers owe matches the ledger, and the change history is untouched. It looks at {scopeWords}.
        </p>
        <div>
          <Button type="button" disabled={companyId === null || run.isPending} aria-busy={run.isPending} onClick={() => void check()}>
            {run.isPending ? "Checking…" : "Check my books"}
          </Button>
        </div>
        {run.isError && (
          <p role="alert" className="m-0 rounded-md border border-danger bg-danger-tint px-ds-3 py-ds-2 text-small text-danger">{messageOf(run.error)}</p>
        )}
        {shown !== undefined && (
          <>
            <p role="status" className={`text-h2 ${failing === 0 ? "text-success" : "text-danger"}`}>
              {failing === 0 ? "Everything ties" : `${failing} ${failing === 1 ? "check needs" : "checks need"} a look`}
            </p>
            <p className="text-small text-text-muted">Checked {formatDate(shown.checkedAt.slice(0, 10))}</p>
            <ul className="m-0 flex list-none flex-col gap-ds-3 p-0">
              {shown.checks.map((c) => (
                <li key={c.key} data-testid={`check-${c.key}`} className="flex items-start gap-ds-3">
                  <span className={`mt-[2px] shrink-0 ${c.ok ? "text-success" : "text-danger"}`}>
                    {c.ok ? <CheckIcon size={16} /> : <WarningIcon size={16} />}
                    <span className="sr-only">{c.ok ? "Passed:" : "Needs a look:"}</span>
                  </span>
                  <div className="flex min-w-0 flex-col gap-ds-1">
                    <p className="text-body-medium">{c.label}</p>
                    <p className="text-body text-text-muted">{c.detail}</p>
                    {c.figures !== undefined && (
                      <p className="text-body">
                        {c.figures.leftLabel}: <MoneyText paise={c.figures.leftPaise} withSign /> · {c.figures.rightLabel}:{" "}
                        <MoneyText paise={c.figures.rightPaise} withSign /> · Difference: <MoneyText paise={c.figures.differencePaise} withSign />
                      </p>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          </>
        )}
      </section>
    </div>
  );
}
