import { useState, type ReactElement } from "react";
import { useBusinesses, useCurrentBusiness } from "../../app/BusinessSwitcher.js";
import { Tip } from "../../components/ui/tooltip.js";
import { AttentionCard } from "./AttentionCard.js";
import { useDashboard, type ProfitPeriod } from "./api.js";
import { GetStarted, useFirstSteps } from "./GetStarted.js";
import { ProfitCard } from "./ProfitCard.js";
import { Tiles } from "./Tiles.js";

const BAD = { ok: false, error: "" } as const;

/** /home: where you land. Four tiles, what needs attention, and profit. A brand-new company sees Get started instead. */
export function HomePage(): ReactElement {
  const { companyId, businessId } = useCurrentBusiness();
  const businesses = useBusinesses(companyId);
  const businessName = businessId === null ? "All businesses" : (businesses?.find((b) => b.id === businessId)?.name ?? "");
  const [period, setPeriod] = useState<ProfitPeriod>("this-month");
  const q = useDashboard(businessId, period);
  const { steps, loaded } = useFirstSteps();
  const data = q.data;
  const retry = (): void => void q.refetch();
  const allDone = steps.every((s) => s.done);
  const fresh = data?.isFresh === true;
  const failed = q.isError && data === undefined;

  return (
    <div className="flex min-w-0 flex-col gap-ds-6">
      <div className="flex min-w-0 flex-col gap-1">
        <h1 className="text-h1">Home</h1>
        <Tip whenTruncated label={businessName}>
          <p className="truncate text-body text-text-muted">{businessName}</p>
        </Tip>
      </div>
      {/* Fresh company: Get started stands in for everything. Later it stays on top until all three are ticked. */}
      {(fresh || (loaded && !allDone && data !== undefined)) && <GetStarted steps={steps} />}
      {!fresh && (
        <>
          <Tiles data={data} bad={failed} pending={q.isPending} businessId={businessId} onRetry={retry} />
          <div className="grid grid-cols-1 gap-ds-4 xl:grid-cols-2">
            <AttentionCard section={failed ? BAD : data?.attention} pending={q.isPending} onRetry={retry} />
            <ProfitCard
              section={failed ? BAD : data?.profit}
              pending={q.isPending}
              fetching={q.isFetching}
              period={period}
              onPeriod={setPeriod}
              businessId={businessId}
              onRetry={retry}
            />
          </div>
        </>
      )}
    </div>
  );
}
