import { useState, type ReactElement } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { useLeaveGuard } from "@/components/ui/leave-guard";
import { CheckIcon } from "../../../ui/icons.js";
import { messageOf, useChangePassword, useNewRecoveryCode } from "../api.js";

/** The server's own rule, said before sending so the person is not sent to and fro. */
export function passwordProblem(password: string): string | undefined {
  if (password.length < 8) return "Use at least 8 characters.";
  if (!/[A-Za-z]/.test(password)) return "Include at least one letter.";
  if (!/[0-9]/.test(password)) return "Include at least one number.";
  return undefined;
}

const card = "flex max-w-[640px] flex-col gap-ds-4 rounded-md border border-border bg-surface p-ds-4 shadow-md";
const labelClass = "text-small text-text-muted";

/** Settings: change the password, and make a new recovery code. */
export function SecuritySection(): ReactElement {
  return (
    <div className="flex min-w-0 flex-col gap-ds-6">
      <h1 className="text-h1">Sign-in and security</h1>
      <PasswordCard />
      <RecoveryCard />
    </div>
  );
}

function PasswordCard(): ReactElement {
  const change = useChangePassword();
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [again, setAgain] = useState("");
  const [errors, setErrors] = useState<{ next?: string; again?: string }>({});
  const [top, setTop] = useState<string | undefined>(undefined);
  const dirty = current !== "" || next !== "" || again !== "";
  const guard = useLeaveGuard(dirty);

  async function save(): Promise<void> {
    setTop(undefined);
    const found: typeof errors = {};
    const problem = passwordProblem(next);
    if (problem !== undefined) found.next = problem;
    else if (again !== next) found.again = "The two new passwords are not the same.";
    setErrors(found);
    if (current === "") {
      setTop("Enter your current password.");
      return;
    }
    if (found.next !== undefined || found.again !== undefined) return;
    try {
      await change.mutateAsync({ currentPassword: current, newPassword: next });
      setCurrent("");
      setNext("");
      setAgain("");
      toast.success("Password changed. Other places you were signed in have been signed out.");
    } catch (e) {
      setTop(messageOf(e));
    }
  }

  return (
    <section aria-label="Change password" className={card}>
      {guard}
      <h2 className="text-h2">Change password</h2>
      {top !== undefined && (
        <p role="alert" className="m-0 rounded-md border border-danger bg-danger-tint px-ds-3 py-ds-2 text-small text-danger">{top}</p>
      )}
      <div className="flex flex-col gap-1">
        <label htmlFor="pw-current" className={labelClass}>Current password</label>
        <Input id="pw-current" type="password" autoComplete="current-password" value={current} onChange={(e) => { setCurrent(e.target.value); setTop(undefined); }} />
      </div>
      <div className="flex flex-col gap-1">
        <label htmlFor="pw-new" className={labelClass}>New password</label>
        <Input id="pw-new" type="password" autoComplete="new-password" aria-invalid={errors.next !== undefined} aria-describedby="pw-new-hint" value={next} onChange={(e) => { setNext(e.target.value); setErrors((x) => ({ ...x, next: undefined })); }} />
        <p id="pw-new-hint" className={errors.next !== undefined ? "text-small text-danger" : "text-small text-text-muted"}>
          {errors.next ?? "At least 8 characters, with a letter and a number."}
        </p>
      </div>
      <div className="flex flex-col gap-1">
        <label htmlFor="pw-again" className={labelClass}>Type the new password again</label>
        <Input id="pw-again" type="password" autoComplete="new-password" aria-invalid={errors.again !== undefined} aria-describedby={errors.again ? "pw-again-error" : undefined} value={again} onChange={(e) => { setAgain(e.target.value); setErrors((x) => ({ ...x, again: undefined })); }} />
        {errors.again !== undefined && <p id="pw-again-error" className="text-small text-danger">{errors.again}</p>}
      </div>
      <div className="flex justify-end">
        <Button type="button" disabled={!dirty || change.isPending} onClick={() => void save()}>Save password</Button>
      </div>
    </section>
  );
}

function RecoveryCard(): ReactElement {
  const [asking, setAsking] = useState(false);
  const [code, setCode] = useState<string | undefined>(undefined);
  return (
    <section aria-label="Recovery code" className={card}>
      <h2 className="text-h2">Recovery code</h2>
      <p className="text-body text-text-muted">
        If you forget your password, the recovery code is the only way back in. Making a new one stops the old one from working.
      </p>
      <div>
        <Button type="button" variant="outline" onClick={() => setAsking(true)}>Make a new recovery code</Button>
      </div>
      {asking && (
        <AskDialog
          onClose={() => setAsking(false)}
          onCode={(c) => { setAsking(false); setCode(c); }}
        />
      )}
      {code !== undefined && <ShowCodeDialog code={code} onDone={() => setCode(undefined)} />}
    </section>
  );
}

function AskDialog({ onClose, onCode }: { onClose: () => void; onCode: (code: string) => void }): ReactElement {
  const make = useNewRecoveryCode();
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | undefined>(undefined);

  async function submit(): Promise<void> {
    if (password === "") {
      setError("Enter your current password.");
      return;
    }
    try {
      const made = await make.mutateAsync({ currentPassword: password });
      onCode(made.recoveryCode);
    } catch (e) {
      setError(messageOf(e));
    }
  }

  return (
    <Dialog open onOpenChange={(o) => { if (!o && !make.isPending) onClose(); }}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Make a new recovery code</DialogTitle>
          <DialogDescription>Enter your current password to make sure it is you.</DialogDescription>
        </DialogHeader>
        {error !== undefined && (
          <p role="alert" className="m-0 rounded-md border border-danger bg-danger-tint px-ds-3 py-ds-2 text-small text-danger">{error}</p>
        )}
        <form
          className="flex flex-col gap-ds-4"
          onSubmit={(e) => { e.preventDefault(); void submit(); }}
        >
          <div className="flex flex-col gap-1">
            <label htmlFor="rc-password" className={labelClass}>Current password</label>
            <Input id="rc-password" type="password" autoComplete="current-password" value={password} onChange={(e) => { setPassword(e.target.value); setError(undefined); }} />
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose} disabled={make.isPending}>Cancel</Button>
            <Button type="submit" disabled={make.isPending}>Make the code</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function ShowCodeDialog({ code, onDone }: { code: string; onDone: () => void }): ReactElement {
  const [copied, setCopied] = useState(false);

  async function copy(): Promise<void> {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
    } catch {
      toast.error("Couldn't copy. Write the code down instead.");
    }
  }

  // No outside click or Escape: the code is shown once, so closing must be a deliberate choice.
  return (
    <Dialog open onOpenChange={() => undefined}>
      <DialogContent onEscapeKeyDown={(e) => e.preventDefault()} onInteractOutside={(e) => e.preventDefault()}>
        <DialogHeader>
          <DialogTitle>Your new recovery code</DialogTitle>
          <DialogDescription>Write this down; it will not be shown again.</DialogDescription>
        </DialogHeader>
        <p data-testid="recovery-code" className="m-0 break-all rounded-md border border-border bg-surface-sunken p-ds-4 text-center text-h2 font-semibold tracking-wide">{code}</p>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => void copy()}>
            {copied && <CheckIcon size={16} />}
            {copied ? "Copied" : "Copy"}
          </Button>
          <Button type="button" onClick={onDone}>I have written it down</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
