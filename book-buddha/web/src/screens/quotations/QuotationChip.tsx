import type { ReactElement } from "react";
import { StatusDot } from "@/components/ui/status-dot";

/** Draft (not yet turned into an invoice) or Converted. Same dot as the invoice status; the word carries the meaning. */
export function QuotationChip({ converted }: { converted: boolean }): ReactElement {
  return converted ? <StatusDot tone="success">Converted</StatusDot> : <StatusDot tone="neutral" hollow>Draft</StatusDot>;
}
