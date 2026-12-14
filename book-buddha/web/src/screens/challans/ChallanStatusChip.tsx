import type { ReactElement } from "react";
import { StatusDot } from "@/components/ui/status-dot";
import type { ChallanStatus } from "./api.js";

/** A challan's status as a dot and a word (Finalised, not Issued: nothing is "sent" with a challan). */
export function ChallanStatusChip({ status }: { status: ChallanStatus }): ReactElement {
  if (status === "DRAFT") return <StatusDot tone="neutral" hollow>Draft</StatusDot>;
  if (status === "FINALIZED") return <StatusDot tone="success">Finalised</StatusDot>;
  return <StatusDot tone="neutral">Cancelled</StatusDot>;
}
