import { useState, type ReactElement } from "react";
import { useParams } from "react-router";
import { useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { useCurrentBusiness } from "../../../app/BusinessSwitcher.js";
import { RetryIcon } from "../../../ui/icons.js";
import { useBankAccountCards } from "../accounts/api.js";
import { errorText, useRecList, type RecHeader } from "./api.js";
import { Setup } from "./Setup.js";
import { Workspace } from "./Workspace.js";

/**
 * /banking/reconcile (no account yet) and /banking/:code/reconcile (account chosen).
 * With an unfinished reconciliation on the account it opens straight into the workspace (nothing is lost);
 * after "Save for later" it shows the setup page with a Resume button instead.
 */
export function BankReconcilePage(): ReactElement {
  const { code = "" } = useParams();
  const { businessId } = useCurrentBusiness();
  return <Reconcile key={`${code}|${businessId ?? "all"}`} routeCode={code} />;
}

function Reconcile({ routeCode }: { routeCode: string }): ReactElement {
  const { companyId } = useCurrentBusiness();
  const qc = useQueryClient();
  const banks = useBankAccountCards(companyId);
  const accounts = (banks.data ?? []).filter((a) => a.active);
  const [code, setCode] = useState(routeCode);
  const [paused, setPaused] = useState(false);
  const list = useRecList(companyId, code);
  const inProgress = list.data?.find((r) => r.status === "IN_PROGRESS") ?? null;
  const name = banks.data?.find((b) => b.code === code)?.name ?? code;

  if (code !== "" && list.isPending) return <p className="text-body text-text-muted" role="status">Loading…</p>;
  if (code !== "" && list.isError) {
    return (
      <div className="flex flex-col items-start gap-ds-2" role="alert">
        <p className="text-body text-danger">{errorText(list.error)}</p>
        <Button type="button" variant="outline" size="sm" onClick={() => void list.refetch()}>
          <RetryIcon size={16} />
          Try again
        </Button>
      </div>
    );
  }

  if (code !== "" && inProgress !== null && !paused) {
    return (
      <Workspace
        key={inProgress.id}
        id={inProgress.id}
        code={code}
        accountName={name}
        onSaved={() => setPaused(true)}
        onDiscarded={() => {
          qc.setQueryData<RecHeader[]>(["reconciliations", companyId, code], (old) => (Array.isArray(old) ? old.filter((r) => r.id !== inProgress.id) : old));
        }}
      />
    );
  }

  return (
    <Setup
      key={code}
      accounts={accounts}
      code={code}
      onPick={(c) => {
        setCode(c);
        setPaused(false);
      }}
      recs={list.data}
      inProgress={inProgress}
      onResume={() => setPaused(false)}
      onStarted={() => setPaused(false)}
    />
  );
}
