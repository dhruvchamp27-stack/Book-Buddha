import { useEffect, useRef, useState, type ReactElement } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Sheet, SheetContent } from "@/components/ui/sheet";
import { FOCUS_RING, useCurrentBusiness } from "../../../app/BusinessSwitcher.js";
import { PlusIcon, RetryIcon, ChevronDownIcon } from "../../../ui/icons.js";
import { useBankAccounts } from "../../invoices/editor/editor-api.js";
import { useChart } from "../../opening/api.js";
import { useBankRules, useDeleteRule, useReorderRules, type BankRule } from "./api.js";
import { RuleDrawer } from "./RuleDrawer.js";
import { DIRECTION_WORDS, conditionsInWords } from "./words.js";

type Editing = { rule: BankRule | null } | null;

const ICON_BTN = `inline-flex size-8 items-center justify-center rounded-md border border-border-strong bg-surface text-text hover:bg-surface-sunken disabled:pointer-events-none disabled:opacity-40 ${FOCUS_RING}`;
const TEXT_BTN = `inline-flex h-8 items-center rounded-md px-ds-3 text-body-medium hover:bg-surface-sunken ${FOCUS_RING}`;

/** /banking/rules: the rules in the order they are tried, with the drawer to add or change one. Rules only suggest; nothing here posts. */
export function BankRulesPage(): ReactElement {
  const { companyId } = useCurrentBusiness();
  const rules = useBankRules(companyId);
  const banks = useBankAccounts(companyId).data;
  const chart = useChart(companyId).data;
  const reorder = useReorderRules(companyId);
  const remove = useDeleteRule(companyId);

  const [editing, setEditing] = useState<Editing>(null);
  const [deleting, setDeleting] = useState<BankRule | null>(null);
  const [announce, setAnnounce] = useState("");
  const [moveError, setMoveError] = useState<string | null>(null);
  const opener = useRef<HTMLElement | null>(null);
  const newButton = useRef<HTMLButtonElement>(null);
  const pendingFocus = useRef<string | null>(null);

  const list = rules.data;
  const accountName = (code: string | null): string => {
    if (code === null) return "All bank accounts";
    return banks?.find((b) => b.code === code)?.name ?? code;
  };
  const targetName = (r: BankRule): string => {
    const found = r.action === "ADD" ? chart?.find((a) => a.code === r.targetAccount)?.name : banks?.find((b) => b.code === r.targetAccount)?.name;
    return found ?? r.targetAccount;
  };

  const remember = (): void => {
    opener.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  };
  /** Closing a drawer or dialog: focus goes back to the button that opened it, or to "New rule" if that row is gone. */
  const returnFocus = (e: Event): void => {
    e.preventDefault();
    const o = opener.current;
    (o !== null && o.isConnected ? o : newButton.current)?.focus();
  };

  const move = (rule: BankRule, by: -1 | 1): void => {
    if (!list) return;
    const ids = list.map((r) => r.id);
    const from = ids.indexOf(rule.id);
    const to = from + by;
    if (from < 0 || to < 0 || to >= ids.length) return;
    ids.splice(from, 1);
    ids.splice(to, 0, rule.id);
    setMoveError(null);
    // After the move the row may sit at an end, where that arrow is off: focus then goes to the other arrow.
    pendingFocus.current = `${rule.id}-${by === -1 ? (to === 0 ? "down" : "up") : to === ids.length - 1 ? "up" : "down"}`;
    reorder.mutate(ids, {
      onSuccess: () => setAnnounce(`${rule.name} moved to position ${to + 1} of ${ids.length}.`),
      onError: (err) => {
        pendingFocus.current = null;
        setMoveError(err instanceof Error ? err.message : "Something went wrong. Try again.");
      },
    });
  };

  useEffect(() => {
    const id = pendingFocus.current;
    if (id === null) return;
    const el = document.getElementById(`rule-move-${id}`);
    if (el) {
      el.focus();
      pendingFocus.current = null;
    }
  }, [list]);

  let body: ReactElement;
  if (rules.isPending) {
    body = (
      <div>
        <span role="status" className="sr-only">Loading bank rules</span>
        <div aria-hidden="true" className="flex flex-col gap-ds-3">
          {[0, 1, 2].map((i) => <div key={i} className="h-[88px] rounded-md bg-surface-sunken motion-safe:animate-pulse" />)}
        </div>
      </div>
    );
  } else if (list === undefined) {
    body = (
      <div role="alert" className="mx-auto flex max-w-[520px] flex-col items-center gap-ds-4 px-ds-4 py-ds-8 text-center">
        <h2 className="text-h2">Couldn't load your bank rules</h2>
        <p className="text-body text-text-muted">Your rules are safe. Book Buddha couldn't read them just now. Check that the app is still running on this computer, then try again.</p>
        <Button type="button" variant="outline" onClick={() => void rules.refetch()}>
          <RetryIcon size={16} />
          Try again
        </Button>
      </div>
    );
  } else if (list.length === 0) {
    body = (
      <div className="mx-auto flex max-w-[560px] flex-col items-center gap-ds-4 px-ds-4 py-ds-8 text-center">
        <h2 className="text-h2">No bank rules yet</h2>
        <p className="text-body text-text-muted">
          A rule saves you typing. Say, for example, that any bank line with "UPI" in its text is probably Printing, and the next time you import a statement,
          Book Buddha fills in Printing as a suggestion for those lines. A rule never posts anything: you still check and confirm every line yourself.
        </p>
        <Button
          type="button"
          onClick={(e) => {
            opener.current = e.currentTarget;
            setEditing({ rule: null });
          }}
        >
          <PlusIcon size={16} />
          New rule
        </Button>
      </div>
    );
  } else {
    body = (
      <ol aria-label="Bank rules, in the order they are tried" className="m-0 flex list-none flex-col gap-ds-3 p-0">
        {list.map((r, i) => (
          <li key={r.id} className="flex min-w-0 flex-wrap items-start gap-ds-3 rounded-md border border-border bg-surface p-ds-4">
            <span aria-hidden="true" className="flex size-7 shrink-0 items-center justify-center rounded-full bg-surface-sunken text-small tabular-nums text-text-muted">{r.priority}</span>
            <div className="flex min-w-[240px] flex-1 flex-col gap-1">
              <div className="flex flex-wrap items-center gap-ds-2">
                <h2 className="text-body-medium">{r.name}</h2>
                <span className="sr-only">Priority {r.priority}.</span>
                {!r.active && <span className="rounded-sm bg-surface-sunken px-ds-2 text-small text-text-muted">Switched off</span>}
              </div>
              <p className="text-small text-text-muted">
                <span className="text-text">{accountName(r.accountScope)}</span> · {DIRECTION_WORDS[r.direction]}
              </p>
              <p className="text-body">{conditionsInWords(r)}</p>
              <p className="text-small text-text-muted">
                Suggests {r.action === "ADD" ? "category" : "a transfer to"} <span className="text-text">{targetName(r)}</span>
                {r.partyName !== null && <>, name <span className="text-text">{r.partyName}</span></>}
                {r.memo !== null && <>, memo <span className="text-text">{r.memo}</span></>}
              </p>
            </div>
            <div className="flex shrink-0 items-center gap-ds-1">
              <button id={`rule-move-${r.id}-up`} type="button" className={ICON_BTN} aria-label={`Move ${r.name} up`} disabled={i === 0 || reorder.isPending} onClick={() => move(r, -1)}>
                <ChevronDownIcon size={16} className="rotate-180" />
              </button>
              <button id={`rule-move-${r.id}-down`} type="button" className={ICON_BTN} aria-label={`Move ${r.name} down`} disabled={i === list.length - 1 || reorder.isPending} onClick={() => move(r, 1)}>
                <ChevronDownIcon size={16} />
              </button>
              <button
                type="button"
                className={`${TEXT_BTN} text-primary`}
                aria-label={`Edit rule ${r.name}`}
                onClick={(e) => {
                  opener.current = e.currentTarget;
                  setEditing({ rule: r });
                }}
              >
                Edit
              </button>
              <button
                type="button"
                className={`${TEXT_BTN} text-danger`}
                aria-label={`Delete rule ${r.name}`}
                onClick={(e) => {
                  opener.current = e.currentTarget;
                  remove.reset();
                  setDeleting(r);
                }}
              >
                Delete
              </button>
            </div>
          </li>
        ))}
      </ol>
    );
  }

  return (
    <div className="flex min-w-0 flex-col gap-ds-6">
      <div className="flex flex-wrap items-start justify-between gap-ds-4">
        <div className="flex min-w-0 flex-col gap-1">
          <h1 className="text-h1">Bank rules</h1>
          <p className="max-w-[640px] text-body text-text-muted">
            Rules fill in suggestions for bank lines waiting for review, trying the first rule first. They never post anything.
          </p>
        </div>
        <Button
          ref={newButton}
          type="button"
          onClick={(e) => {
            opener.current = e.currentTarget;
            setEditing({ rule: null });
          }}
        >
          <PlusIcon size={16} />
          New rule
        </Button>
      </div>
      {moveError !== null && <p role="alert" className="text-body text-danger">{moveError}</p>}
      <div role="status" aria-live="polite" className="sr-only">{announce}</div>
      <section aria-label="Bank rules" aria-busy={rules.isPending}>{body}</section>

      <Sheet open={editing !== null} onOpenChange={(open) => !open && setEditing(null)}>
        <SheetContent onCloseAutoFocus={returnFocus} className="sm:w-[min(560px,100vw)]">
          {editing !== null && <RuleDrawer key={editing.rule?.id ?? "new"} companyId={companyId} rule={editing.rule} onDone={() => setEditing(null)} />}
        </SheetContent>
      </Sheet>

      <Dialog open={deleting !== null} onOpenChange={(open) => !open && setDeleting(null)}>
        <DialogContent onCloseAutoFocus={returnFocus}>
          <DialogHeader>
            <DialogTitle>Delete the rule "{deleting?.name}"?</DialogTitle>
            <DialogDescription>
              Lines that are already posted stay as they are. This rule just stops suggesting anything for new lines. This can't be undone.
            </DialogDescription>
          </DialogHeader>
          {remove.isError && <p role="alert" className="text-small text-danger">{remove.error instanceof Error ? remove.error.message : "Something went wrong. Try again."}</p>}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setDeleting(null)}>Keep rule</Button>
            <Button
              type="button"
              variant="destructive"
              disabled={remove.isPending}
              onClick={() => {
                if (deleting === null) return;
                remove.mutate(deleting.id, {
                  onSuccess: () => {
                    toast.success(`Rule "${deleting.name}" deleted.`);
                    setDeleting(null);
                  },
                });
              }}
            >
              {remove.isPending ? "Deleting…" : "Delete rule"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
