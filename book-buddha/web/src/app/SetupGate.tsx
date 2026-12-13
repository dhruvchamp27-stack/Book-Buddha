import { useQueries, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState, type ReactElement, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { FieldError } from "@/components/ui/field";
import { apiGet } from "../lib/api.js";
import { SetupFrame } from "../screens/setup/SetupFrame.js";
import { SetupWizard } from "../screens/setup/SetupWizard.js";
import { useBusinessesQuery, useCompany, useCompanyQuery } from "./BusinessSwitcher.js";
import { BrandLoader } from "@/components/brand/BrandLoader";

/**
 * Between sign-in and the app: if the books are not set up yet, show the first-run wizard
 * instead. Where it starts depends on what already exists:
 *   no company -> step 1 · company, no business -> step 2 · a business with no financial year -> step 3.
 * Once the wizard has appeared it stays until "Finish" (creating the company would otherwise
 * make this gate drop out after step 1), and after Finish it renders the app for good.
 */
export function SetupGate({
  children,
  onFinished,
}: {
  children: ReactNode;
  onFinished?: () => void;
}): ReactElement {
  const qc = useQueryClient();
  const companies = useCompanyQuery();
  const company = useCompany();
  const businesses = useBusinessesQuery(company?.id ?? null);
  const list = businesses.data ?? [];
  const years = useQueries({
    queries: list.map((b) => ({
      queryKey: ["financial-years", b.id],
      queryFn: () => apiGet<unknown[]>("/financial-years", { businessId: b.id }),
    })),
  });
  const [latchedStep, setLatchedStep] = useState<number | null>(null);
  const [finished, setFinished] = useState(false);

  const failed =
    companies.isError || (company !== undefined && businesses.isError) || years.some((q) => q.isError);
  const loading =
    companies.isPending || (company !== undefined && businesses.isPending) || years.some((q) => q.isPending);

  let needed: number | null = null;
  if (!failed && !loading) {
    if (company === undefined) needed = 1;
    else if (list.length === 0) needed = 2;
    else if (years.some((q) => q.data?.length === 0)) needed = 3;
  }

  useEffect(() => {
    if (needed !== null && latchedStep === null) setLatchedStep(needed);
  }, [needed, latchedStep]);

  if (finished) return <>{children}</>;

  const wizardStep = latchedStep ?? needed;
  if (wizardStep !== null) {
    return (
      <SetupWizard
        initialStep={wizardStep}
        onFinish={() => {
          setFinished(true);
          onFinished?.();
        }}
      />
    );
  }

  if (failed) {
    const firstError = [companies, businesses, ...years].find((q) => q.isError)?.error;
    const message = firstError instanceof Error && firstError.message !== "" ? firstError.message : "Could not reach Book Buddha.";
    return (
      <SetupFrame>
        <div className="flex flex-col items-center gap-4">
          <FieldError className="text-center">{message}</FieldError>
          <Button type="button" variant="outline" onClick={() => void qc.invalidateQueries()}>
            Try again
          </Button>
        </div>
      </SetupFrame>
    );
  }

  if (loading) {
    return (
      <SetupFrame>
        <BrandLoader variant="glow" label="Checking your books…" showLabel />
      </SetupFrame>
    );
  }

  return <>{children}</>;
}
