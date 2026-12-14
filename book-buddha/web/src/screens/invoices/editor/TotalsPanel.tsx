import { useState, type ReactElement } from "react";
import { MoneyText } from "@/components/ui/money-text";
import type { InvoiceTotals } from "./editor-api.js";
import { bpToPercent } from "./form-state.js";

function Row(props: { label: string; paise: number; strong?: boolean }): ReactElement {
  return (
    <div className={`flex items-baseline justify-between gap-ds-4 ${props.strong === true ? "border-t border-border pt-ds-2 text-h2" : "text-body"}`}>
      <dt>{props.label}</dt>
      <dd className="m-0 text-right">
        <MoneyText paise={props.paise} />
      </dd>
    </div>
  );
}

/** Totals exactly as the server worked them out. `state` explains why there may be no figures. */
export function TotalsPanel(props: {
  totals: InvoiceTotals | undefined;
  loading: boolean;
  /** "idle" nothing to total yet; "unavailable" the route answered 404; "error" a plain message. */
  state: "ok" | "idle" | "unavailable" | "error";
  message?: string | undefined;
  /** What the idle state says. Default is the invoice wording. */
  idleText?: string;
  /** A subscription invoice is never rounded, so the row is left out. */
  hideRoundOff?: boolean;
}): ReactElement {
  const [math, setMath] = useState(false);
  const t = props.totals;
  return (
    <section aria-label="Totals" className="flex min-w-[280px] flex-col gap-ds-2 rounded-md border border-border bg-surface-sunken p-ds-4">
      {props.state === "unavailable" && (
        <p role="status" className="text-small text-text-muted">
          Figures appear here when the totals service is ready.
        </p>
      )}
      {props.state === "error" && (
        <p role="alert" className="text-small text-danger">
          {props.message}
        </p>
      )}
      {props.state === "idle" && (
        <p role="status" className="text-small text-text-muted">
          {props.idleText ?? "Choose a customer and fill in a line to see the totals."}
        </p>
      )}
      {t !== undefined && props.state !== "unavailable" && (
        <dl className={`m-0 flex flex-col gap-ds-2 ${props.loading || props.state === "error" ? "opacity-50" : ""}`} aria-busy={props.loading}>
          <Row label="Subtotal" paise={t.subtotalPaise} />
          {t.discountPaise > 0 && <Row label="Discount" paise={-t.discountPaise} />}
          {t.extraChargePaise > 0 && <Row label="Extra charge" paise={t.extraChargePaise} />}
          {t.groups.flatMap((g) => {
            const pct = bpToPercent(g.rateBasisPoints);
            if (t.taxType === "IGST") return [<Row key={`i${g.rateBasisPoints}`} label={`IGST ${pct}%`} paise={g.igstPaise} />];
            if (t.taxType === "CGST_SGST") {
              const half = bpToPercent(g.rateBasisPoints / 2);
              return [
                <Row key={`c${g.rateBasisPoints}`} label={`CGST ${half}%`} paise={g.cgstPaise} />,
                <Row key={`s${g.rateBasisPoints}`} label={`SGST ${half}%`} paise={g.sgstPaise} />,
              ];
            }
            return [];
          })}
          {t.subscriptionSettlementsPaise !== undefined && <Row label="Previous subscription balance" paise={t.subscriptionSettlementsPaise} />}
          {props.hideRoundOff !== true && <Row label="Round off" paise={t.roundOffPaise} />}
          <Row label="Total" paise={t.totalPaise} strong />
        </dl>
      )}
      {t !== undefined && props.state !== "unavailable" && t.groups.length > 0 && (
        <div>
          <button type="button" className="text-small text-primary underline" aria-expanded={math} onClick={() => setMath((m) => !m)}>
            Show the math
          </button>
          {math && (
            <ul className="mt-ds-2 flex flex-col gap-1 text-small text-text-muted">
              {t.groups.map((g) => (
                <li key={g.rateBasisPoints}>
                  Taxable amount at {bpToPercent(g.rateBasisPoints)}%: <MoneyText paise={g.taxablePaise} />
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </section>
  );
}
