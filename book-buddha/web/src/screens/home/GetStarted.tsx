import type { ReactElement } from "react";
import { Link } from "react-router";
import { FOCUS_RING, useCurrentBusiness } from "../../app/BusinessSwitcher.js";
import { CheckIcon } from "../../ui/icons.js";
import { useBankAccountCards } from "../banking/accounts/api.js";
import { useCustomers } from "../customers/api.js";
import { useInvoices } from "../invoices/api.js";
import { Card } from "./cards.js";

interface Step { key: string; label: string; to: string; done: boolean }

/** What is done so far, from the lists the app already reads (counts only). Not loaded yet counts as not done. */
export function useFirstSteps(): { steps: Step[]; loaded: boolean } {
  const { companyId } = useCurrentBusiness();
  const customers = useCustomers(companyId);
  const invoices = useInvoices({ businessId: undefined });
  const banks = useBankAccountCards(companyId);
  const steps: Step[] = [
    { key: "customer", label: "Add a customer", to: "/customers/new", done: (customers.data?.length ?? 0) > 0 },
    { key: "invoice", label: "Create your first invoice", to: "/invoices/new", // A draft or a quotation is not an invoice yet: the step ticks once one is issued (seen in the 11.3 fresh walk).
      done: (invoices.data ?? []).some((i) => i.status !== "DRAFT" && i.status !== "QUOTATION") },
    { key: "bank", label: "Set up your bank account", to: "/banking/accounts/new", done: (banks.data ?? []).some((a) => !a.isSystem) },
  ];
  return { steps, loaded: customers.isSuccess && invoices.isSuccess && banks.isSuccess };
}

export function GetStarted({ steps }: { steps: Step[] }): ReactElement {
  return (
    <Card title="Get started">
      <p className="m-0 mb-ds-3 text-body text-text-muted">Three steps to your first invoice. Each one ticks itself off when it is done.</p>
      <ol className="m-0 flex list-none flex-col gap-ds-2 p-0">
        {steps.map((s) => (
          <li key={s.key} className="flex items-center gap-ds-3">
            <span
              aria-hidden="true"
              className={`flex size-6 shrink-0 items-center justify-center rounded-full border ${s.done ? "border-primary bg-primary text-primary-contrast" : "border-border-strong"}`}
            >
              {s.done && <CheckIcon size={16} />}
            </span>
            <Link to={s.to} className={`text-body-medium text-primary hover:underline ${FOCUS_RING} ${s.done ? "text-text-muted line-through" : ""}`}>
              {s.label}
            </Link>
            {s.done && <span className="text-small text-text-muted">Done</span>}
          </li>
        ))}
      </ol>
    </Card>
  );
}
