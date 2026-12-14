import type { ReactElement } from "react";
import { MoneyText } from "@/components/ui/money-text";
import type { NoteTotals } from "./api.js";

const pct = (bp: number): string => String(bp / 100);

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

/** Totals exactly as the server worked them out (preview or stored). */
export function NoteTotalsPanel(props: { totals: NoteTotals | null | undefined; loading?: boolean; message?: string | undefined }): ReactElement {
  const t = props.totals;
  return (
    <section aria-label="Totals" className="flex min-w-[280px] flex-col gap-ds-2 rounded-md border border-border bg-surface-sunken p-ds-4">
      {props.message !== undefined && (
        <p role="alert" className="text-small text-danger">
          {props.message}
        </p>
      )}
      {t === undefined || t === null ? (
        <p role="status" className="text-small text-text-muted">
          Enter a return quantity or a balance to see the totals.
        </p>
      ) : (
        <dl className={`m-0 flex flex-col gap-ds-2 ${props.loading === true || props.message !== undefined ? "opacity-50" : ""}`} aria-busy={props.loading === true}>
          <Row label="Subtotal" paise={t.subtotalPaise} />
          {(t.groups ?? []).flatMap((g) => {
            if (t.taxType === "IGST") return [<Row key={`i${g.rateBasisPoints}`} label={`IGST ${pct(g.rateBasisPoints)}%`} paise={g.igstPaise} />];
            if (t.taxType === "CGST_SGST") {
              const half = pct(g.rateBasisPoints / 2);
              return [
                <Row key={`c${g.rateBasisPoints}`} label={`CGST ${half}%`} paise={g.cgstPaise} />,
                <Row key={`s${g.rateBasisPoints}`} label={`SGST ${half}%`} paise={g.sgstPaise} />,
              ];
            }
            return [];
          })}
          {t.roundOffPaise !== 0 && <Row label="Round off" paise={t.roundOffPaise} />}
          <Row label="Total" paise={t.totalPaise} strong />
        </dl>
      )}
    </section>
  );
}
