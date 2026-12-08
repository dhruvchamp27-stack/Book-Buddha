import type { ReactElement } from "react";

/** Draft (not yet turned into an invoice) or Converted. Same pill look as the invoice status chip; the word carries the meaning. */
export function QuotationChip({ converted }: { converted: boolean }): ReactElement {
  return (
    <span
      data-slot="status-chip"
      className={`inline-flex items-center gap-1 whitespace-nowrap rounded-pill px-2 py-0.5 text-caption shadow-sm ${
        converted ? "bg-success-tint text-success" : "bg-neutral-tint text-neutral"
      }`}
    >
      <span aria-hidden="true" className={`size-1.5 rounded-full ${converted ? "bg-current" : "border-[1.5px] border-current"}`} />
      {converted ? "Converted" : "Draft"}
    </span>
  );
}
