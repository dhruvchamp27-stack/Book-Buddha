import { useState, type ReactElement } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Sheet, SheetBody, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { messageOf, useCreateAccount, useRenameAccount, type AccountType, type ChartAccountRow } from "../api.js";

export const TYPE_ORDER: readonly AccountType[] = ["INCOME", "EXPENSE", "ASSET", "LIABILITY", "EQUITY"];
/** The heading over each group. */
export const GROUP_WORDS: Record<AccountType, string> = {
  INCOME: "Income",
  EXPENSE: "Expenses",
  ASSET: "Assets",
  LIABILITY: "Liabilities",
  EQUITY: "Equity",
};
/** The word in the Type column (one account). */
export const TYPE_WORDS: Record<AccountType, string> = {
  INCOME: "Income",
  EXPENSE: "Expense",
  ASSET: "Asset",
  LIABILITY: "Liability",
  EQUITY: "Equity",
};

const labelClass = "text-small text-text-muted";
const errorBox = "m-0 rounded-md border border-danger bg-danger-tint px-ds-3 py-ds-2 text-small text-danger";

/** Add account: a side panel. The server decides whether the code is free and the parent fits. */
export function AddAccountPanel(props: { companyId: string; accounts: readonly ChartAccountRow[]; onClose: () => void }): ReactElement {
  const create = useCreateAccount();
  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [type, setType] = useState<AccountType | "">("");
  const [parent, setParent] = useState("");
  const [errors, setErrors] = useState<{ code?: string; name?: string; type?: string }>({});
  const [top, setTop] = useState<string | undefined>(undefined);
  const [asking, setAsking] = useState(false);
  const busy = create.isPending;
  const dirty = code !== "" || name !== "" || type !== "" || parent !== "";

  function requestClose(): void {
    if (busy) return;
    if (dirty) setAsking(true);
    else props.onClose();
  }

  async function save(): Promise<void> {
    if (busy) return;
    const found: typeof errors = {};
    if (code.trim() === "") found.code = "Enter a short code for the account.";
    else if (!/^[A-Za-z][A-Za-z0-9_]{1,39}$/.test(code.trim())) found.code = "Use 2 to 40 letters, numbers or underscores, starting with a letter.";
    if (name.trim() === "") found.name = "Enter a name for the account.";
    if (type === "") found.type = "Choose what kind of account this is.";
    setErrors(found);
    setTop(undefined);
    if (found.code !== undefined || found.name !== undefined || type === "") return;
    try {
      const body: { companyId: string; code: string; name: string; type: AccountType; parentCode?: string } = {
        companyId: props.companyId, code: code.trim().toUpperCase(), name: name.trim(), type,
      };
      if (parent !== "") body.parentCode = parent;
      await create.mutateAsync(body);
      toast.success(`Account "${body.name}" added.`);
      props.onClose();
    } catch (e) {
      setTop(messageOf(e));
    }
  }

  const parents = props.accounts.filter((a) => a.active && a.type === type);
  const star = <span aria-hidden="true" className="text-danger"> *</span>;

  return (
    <Sheet open onOpenChange={() => undefined}>
      <SheetContent
        aria-describedby="account-form-intro"
        onEscapeKeyDown={(e) => { e.preventDefault(); requestClose(); }}
        onInteractOutside={(e) => { e.preventDefault(); requestClose(); }}
      >
        <SheetHeader>
          <div className="flex flex-col gap-1">
            <SheetTitle>Add account</SheetTitle>
            <SheetDescription id="account-form-intro">A new line in your chart of accounts.</SheetDescription>
          </div>
          <Button type="button" variant="ghost" size="sm" onClick={requestClose} disabled={busy}>Close</Button>
        </SheetHeader>
        <SheetBody className="flex flex-col gap-ds-4">
          {top !== undefined && <p role="alert" className={errorBox}>{top}</p>}
          <div className="flex flex-col gap-1">
            <label htmlFor="acct-code" className={labelClass}>Code{star}</label>
            <Input id="acct-code" value={code} autoComplete="off" aria-invalid={errors.code !== undefined} aria-describedby="acct-code-note" onChange={(e) => { setCode(e.target.value); setErrors((x) => ({ ...x, code: undefined })); }} />
            <p id="acct-code-note" className={errors.code !== undefined ? "text-small text-danger" : "text-small text-text-muted"}>
              {errors.code ?? "Letters, numbers and underscores, such as TRAVEL_COSTS. It cannot be changed later."}
            </p>
          </div>
          <div className="flex flex-col gap-1">
            <label htmlFor="acct-name" className={labelClass}>Name{star}</label>
            <Input id="acct-name" value={name} autoComplete="off" aria-invalid={errors.name !== undefined} aria-describedby={errors.name ? "acct-name-error" : undefined} onChange={(e) => { setName(e.target.value); setErrors((x) => ({ ...x, name: undefined })); }} />
            {errors.name !== undefined && <p id="acct-name-error" className="text-small text-danger">{errors.name}</p>}
          </div>
          <div className="flex flex-col gap-1">
            <label htmlFor="acct-type" className={labelClass}>Type{star}</label>
            <Select id="acct-type" value={type} aria-invalid={errors.type !== undefined} aria-describedby={errors.type ? "acct-type-error" : undefined} onChange={(e) => { setType(e.target.value as AccountType | ""); setParent(""); setErrors((x) => ({ ...x, type: undefined })); }}>
              <option value="">Select a type…</option>
              {TYPE_ORDER.map((t) => <option key={t} value={t}>{TYPE_WORDS[t]}</option>)}
            </Select>
            {errors.type !== undefined && <p id="acct-type-error" className="text-small text-danger">{errors.type}</p>}
          </div>
          <div className="flex flex-col gap-1">
            <label htmlFor="acct-parent" className={labelClass}>Sits under (optional)</label>
            <Select id="acct-parent" value={parent} disabled={type === ""} onChange={(e) => setParent(e.target.value)}>
              <option value="">No parent account</option>
              {parents.map((a) => <option key={a.code} value={a.code}>{a.name}</option>)}
            </Select>
          </div>
        </SheetBody>
        <SheetFooter className="flex-row items-center justify-end">
          {asking ? (
            <div role="alertdialog" aria-label="Discard changes?" className="flex flex-1 flex-wrap items-center justify-between gap-ds-3">
              <p className="m-0 text-body">Discard changes?</p>
              <div className="flex gap-ds-2">
                <Button type="button" variant="outline" onClick={props.onClose}>Discard</Button>
                <Button type="button" onClick={() => setAsking(false)} autoFocus>Keep editing</Button>
              </div>
            </div>
          ) : (
            <>
              <Button type="button" variant="outline" onClick={requestClose} disabled={busy}>Cancel</Button>
              <Button type="button" onClick={() => void save()} disabled={busy}>Save account</Button>
            </>
          )}
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}

export function RenameDialog(props: { account: ChartAccountRow; onClose: () => void }): ReactElement {
  const rename = useRenameAccount();
  const [name, setName] = useState(props.account.name);
  const [error, setError] = useState<string | undefined>(undefined);

  async function save(): Promise<void> {
    if (name.trim() === "") {
      setError("Enter a name for the account.");
      return;
    }
    if (name.trim() === props.account.name) {
      props.onClose();
      return;
    }
    try {
      await rename.mutateAsync({ code: props.account.code, name: name.trim() });
      toast.success("Account renamed.");
      props.onClose();
    } catch (e) {
      setError(messageOf(e));
    }
  }

  return (
    <Dialog open onOpenChange={(o) => { if (!o && !rename.isPending) props.onClose(); }}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Rename account</DialogTitle>
          <DialogDescription>The code {props.account.code} stays the same; old entries keep pointing to this account.</DialogDescription>
        </DialogHeader>
        {error !== undefined && <p role="alert" className={errorBox}>{error}</p>}
        <form className="flex flex-col gap-ds-4" onSubmit={(e) => { e.preventDefault(); void save(); }}>
          <div className="flex flex-col gap-1">
            <label htmlFor="rename-name" className={labelClass}>Name</label>
            <Input id="rename-name" value={name} autoComplete="off" onChange={(e) => { setName(e.target.value); setError(undefined); }} />
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={props.onClose} disabled={rename.isPending}>Cancel</Button>
            <Button type="submit" disabled={rename.isPending}>Save</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
