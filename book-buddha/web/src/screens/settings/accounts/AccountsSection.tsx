import { DropdownMenu } from "radix-ui";
import { useMemo, useState, type ReactElement } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Select } from "@/components/ui/select";
import { StatusDot } from "@/components/ui/status-dot";
import { FOCUS_RING, useCurrentBusiness } from "../../../app/BusinessSwitcher.js";
import { MoreIcon, PlusIcon, RetryIcon } from "../../../ui/icons.js";
import {
  messageOf,
  useChartAccounts,
  useSetAccountActive,
  useSetCashFlowSection,
  type CashFlowSection,
  type ChartAccountRow,
} from "../api.js";
import { AddAccountPanel, GROUP_WORDS, RenameDialog, TYPE_ORDER } from "./AccountPanels.js";

const TH = "h-9 border-b border-border bg-surface-sunken px-ds-2 text-left text-caption font-semibold text-text-muted";
const TD = "h-9 border-b border-border px-ds-2 text-body";

const SECTION_WORDS: Record<CashFlowSection, string> = { OPERATING: "Operating", INVESTING: "Investing", FINANCING: "Financing" };

const MENU_ITEM =
  "flex min-h-9 cursor-pointer select-none items-center gap-2 rounded-sm px-3 text-body outline-none " +
  "data-[disabled]:cursor-default data-[disabled]:opacity-50 " +
  "data-[highlighted]:bg-hover-tint data-[highlighted]:outline-2 data-[highlighted]:-outline-offset-2 data-[highlighted]:outline-primary";

/** The row's "⋯" menu, the same pattern as the Customers list. Built-in accounts have none. */
function AccountMenu({ account, busy, onRename, onToggleActive }: {
  account: ChartAccountRow;
  busy: boolean;
  onRename: () => void;
  onToggleActive: () => void;
}): ReactElement {
  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger
        aria-label={`More actions for ${account.name}`}
        className={`inline-flex size-7 items-center justify-center rounded-md text-text-muted hover:bg-surface-sunken hover:text-text ${FOCUS_RING}`}
      >
        <MoreIcon size={16} />
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content align="end" sideOffset={4} className="z-50 min-w-[200px] rounded-md border border-border bg-surface p-1 shadow-lg">
          <DropdownMenu.Item className={MENU_ITEM} onSelect={onRename}>Rename</DropdownMenu.Item>
          <DropdownMenu.Item className={MENU_ITEM} disabled={busy} onSelect={onToggleActive}>
            {account.active ? "Mark inactive" : "Mark active"}
          </DropdownMenu.Item>
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}

/** Settings: the chart of accounts, grouped by type. */
export function AccountsSection(): ReactElement {
  const { companyId } = useCurrentBusiness();
  const query = useChartAccounts(companyId);
  const setActive = useSetAccountActive();
  const setSection = useSetCashFlowSection();
  const [showInactive, setShowInactive] = useState(false);
  const [adding, setAdding] = useState(false);
  const [renaming, setRenaming] = useState<ChartAccountRow | undefined>(undefined);
  const [problem, setProblem] = useState<string | undefined>(undefined);
  /** What was chosen on this screen, because the server's list does not say yet. */
  const [chosen, setChosen] = useState<Record<string, CashFlowSection | null>>({});

  const all = useMemo(() => (Array.isArray(query.data) ? query.data : []), [query.data]);
  const visible = all.filter((a) => showInactive || a.active);

  async function toggle(a: ChartAccountRow): Promise<void> {
    setProblem(undefined);
    try {
      await setActive.mutateAsync({ code: a.code, active: !a.active });
      toast.success(a.active ? `"${a.name}" is now inactive.` : `"${a.name}" is active again.`);
    } catch (e) {
      setProblem(messageOf(e));
    }
  }

  async function changeSection(a: ChartAccountRow, value: string): Promise<void> {
    setProblem(undefined);
    const section = value === "" ? null : (value as CashFlowSection);
    try {
      await setSection.mutateAsync({ code: a.code, section });
      setChosen((c) => ({ ...c, [a.code]: section }));
    } catch (e) {
      setProblem(messageOf(e));
    }
  }

  let body: ReactElement;
  if (companyId === null || query.isPending) {
    body = <p className="p-ds-4 text-body text-text-muted" aria-busy="true">Loading…</p>;
  } else if (query.isError) {
    body = (
      <div role="alert" className="flex flex-col items-start gap-ds-3 p-ds-4">
        <p className="text-body text-danger">Couldn't load your accounts.</p>
        <Button type="button" variant="outline" onClick={() => void query.refetch()}>
          <RetryIcon size={16} />
          Try again
        </Button>
      </div>
    );
  } else {
    body = (
      <div className="flex flex-col gap-ds-6 p-ds-4">
        {TYPE_ORDER.map((type) => {
          const rows = visible.filter((a) => a.type === type);
          if (rows.length === 0) return null;
          return (
            <div key={type} className="overflow-x-auto">
              <h2 className="mb-ds-2 text-h2">{GROUP_WORDS[type]}</h2>
              <table className="w-full min-w-[400px] table-fixed border-collapse">
                <caption className="sr-only">{GROUP_WORDS[type]}</caption>
                <thead>
                  <tr>
                    <th scope="col" className={TH}>Account</th>
                    <th scope="col" className={`${TH} w-[150px]`}>Cash-flow section</th>
                    <th scope="col" className={`${TH} w-[96px]`}>Status</th>
                    <th scope="col" className={`${TH} w-[48px]`}><span className="sr-only">Actions</span></th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((a) => {
                    const section = a.code in chosen ? chosen[a.code] : a.cashFlowSection;
                    return (
                      <tr key={a.code}>
                        <td className={`${TD} py-ds-1`}>
                          <span className="flex min-w-0 flex-wrap items-center gap-x-ds-2">
                            <span className="min-w-0 break-words">{a.name}</span>
                            {a.system && <span className="whitespace-nowrap rounded-sm bg-surface-sunken px-ds-2 text-caption text-text-muted">Built-in</span>}
                          </span>
                          <span className="block truncate font-mono text-caption text-text-muted" title={a.code}>{a.code}</span>
                        </td>
                        <td className={TD}>
                          {a.system ? (
                            <span className="text-text-muted">Fixed</span>
                          ) : (
                            <Select
                              aria-label={`Cash-flow section for ${a.name}`}
                              className="h-8"
                              value={section === undefined ? "?" : (section ?? "")}
                              onChange={(e) => void changeSection(a, e.target.value)}
                            >
                              {section === undefined && <option value="?" disabled>Choose…</option>}
                              <option value="">Automatic</option>
                              {(Object.keys(SECTION_WORDS) as CashFlowSection[]).map((s) => <option key={s} value={s}>{SECTION_WORDS[s]}</option>)}
                            </Select>
                          )}
                        </td>
                        <td className={TD}>
                          <StatusDot tone={a.active ? "success" : "neutral"} hollow={!a.active}>{a.active ? "Active" : "Inactive"}</StatusDot>
                        </td>
                        <td className={`${TD} text-right`}>
                          {!a.system && (
                            <AccountMenu account={a} busy={setActive.isPending} onRename={() => setRenaming(a)} onToggleActive={() => void toggle(a)} />
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          );
        })}
        {visible.length === 0 && <p className="text-body text-text-muted">No accounts to show.</p>}
      </div>
    );
  }

  return (
    <div className="flex min-w-0 flex-col gap-ds-6">
      <div className="flex flex-wrap items-end gap-ds-4">
        <h1 className="min-w-0 flex-[1_1_240px] text-h1">Chart of accounts</h1>
        <label className="flex min-h-6 items-center gap-ds-2 text-body">
          <Checkbox checked={showInactive} onCheckedChange={(v) => setShowInactive(v === true)} />
          Show inactive
        </label>
        <Button type="button" disabled={companyId === null || query.isPending} onClick={() => setAdding(true)}>
          <PlusIcon size={16} />
          Add account
        </Button>
      </div>
      {problem !== undefined && (
        <p role="alert" className="m-0 rounded-md border border-danger bg-danger-tint px-ds-3 py-ds-2 text-small text-danger">{problem}</p>
      )}
      <section aria-label="Accounts" aria-busy={query.isPending} className="overflow-hidden rounded-md border border-border bg-surface shadow-md">
        {body}
      </section>
      {adding && companyId !== null && <AddAccountPanel companyId={companyId} accounts={all} onClose={() => setAdding(false)} />}
      {renaming !== undefined && <RenameDialog account={renaming} onClose={() => setRenaming(undefined)} />}
    </div>
  );
}
