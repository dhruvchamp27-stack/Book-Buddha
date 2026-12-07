import { useCallback, useEffect, useState, type FormEvent, type ReactElement, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { onSessionEnded, setAuthToken } from "./session.js";

/**
 * The sign-in gate: nothing in the app renders until someone has signed in.
 *
 * The API refuses every financial route without a session, so the gate asks
 * `GET /auth/status` which way to go, then shows one of these screens in the
 * two-column sign-in layout (form on the left, an empty panel on the right where
 * the logo and animation will go):
 *
 *  - setup    — no administrator yet: choose a password (`POST /auth/setup`), then
 *               sign in with it straight away;
 *  - login    — the normal sign-in (`POST /auth/login`). While the account is
 *               locked after too many wrong tries the same screen shows when it
 *               unlocks, disables the button, and re-checks by itself at that time;
 *  - recover  — "Forgot your password?": a recovery code plus a new password
 *               (`POST /auth/recover`);
 *  - code     — the one-time recovery-code screen, shown after setup and after a
 *               recovery, because every new code is shown exactly once;
 *  - checking — asking the API, or saying it cannot be reached (with Try again).
 *
 * The token goes into `session.ts`, where the `api()` helper picks it up. Once
 * signed in the gate renders `{children}` and nothing else — never wrapped.
 */

interface AuthStatus {
  configured: boolean;
  locked: boolean;
  lockedUntil?: string;
}

/**
 * Mirrors `passwordPolicyProblem` in src/auth/password.ts. It is restated here
 * rather than imported because that module imports node:crypto, which must not be
 * pulled into the browser bundle. This text is only a hint — the server stays the
 * single enforcer, and its own message is what gets shown when a password is
 * refused, so the two cannot disagree in front of the user.
 */
const POLICY_HINT = "At least 8 characters, including a letter and a number.";

type Phase = "checking" | "setup" | "login" | "recover" | "code" | "ready";

const UNREACHABLE = "Could not reach Book Buddha. Is the API running on port 3000?";

async function readError(response: Response, fallback: string): Promise<string> {
  try {
    const body = (await response.json()) as { error?: string };
    return body.error ?? fallback;
  } catch {
    return fallback;
  }
}

/** The page frame: form column on the left, an empty (for now) panel on the right. */
function Frame({ children }: { children: ReactNode }): ReactElement {
  return (
    <div className="grid min-h-svh bg-background lg:grid-cols-2">
      <div className="flex flex-col gap-4 p-6 md:p-10">
        <div className="font-display font-semibold text-foreground">Book Buddha</div>
        <div className="flex flex-1 items-center justify-center">
          <div className="w-full max-w-xs">{children}</div>
        </div>
      </div>
      <div className="relative hidden bg-muted lg:block" aria-hidden="true" />
    </div>
  );
}

function Heading({ title, line }: { title: string; line?: string }): ReactElement {
  return (
    <div className="flex flex-col items-center gap-1 text-center">
      <h1 className="font-display text-2xl font-bold text-foreground">{title}</h1>
      {line !== undefined && <p className="text-sm text-balance text-muted-foreground">{line}</p>}
    </div>
  );
}

export function AuthGate({ children }: { children: ReactNode }): ReactElement {
  const [phase, setPhase] = useState<Phase>("checking");
  const [lockedUntil, setLockedUntil] = useState<string | null>(null);
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [recoveryInput, setRecoveryInput] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  // Held only long enough to show it once. It is never stored anywhere.
  const [recoveryCode, setRecoveryCode] = useState<string | null>(null);
  // Where acknowledging the code leads. "ready" once signed in; "login" when the
  // account was created but the sign-in after it did not succeed, or after a recovery.
  const [afterCode, setAfterCode] = useState<"ready" | "login">("ready");
  // Which flow issued the code on screen: the "workspace created" note applies to setup only.
  const [codeOrigin, setCodeOrigin] = useState<"setup" | "recover">("setup");

  const check = useCallback(async (): Promise<void> => {
    try {
      const response = await fetch("/api/auth/status");
      if (!response.ok) {
        setError(await readError(response, "Book Buddha is not responding."));
        return;
      }
      const status = (await response.json()) as AuthStatus;
      setLockedUntil(status.locked ? (status.lockedUntil ?? null) : null);
      setPhase((current) => {
        if (!status.configured) return "setup";
        // A re-check (the lock expiring, a failed sign-in) must not throw the
        // person out of the recovery or code screens they are on.
        return current === "recover" || current === "code" ? current : "login";
      });
    } catch {
      // The API is a separate local process; it may simply not be running yet.
      setError(UNREACHABLE);
    }
  }, []);

  useEffect(() => {
    void check();
  }, [check]);

  // A 401 anywhere in the app ends the session: show the sign-in again.
  useEffect(
    () =>
      onSessionEnded(() => {
        setPassword("");
        setConfirmPassword("");
        setRecoveryInput("");
        setError(null);
        setNotice(null);
        setPhase("checking");
        void check();
      }),
    [check],
  );

  // While locked, look again when the lock is due to expire so the screen unlocks
  // by itself. Cleared on unmount and whenever the lock or the screen changes.
  useEffect(() => {
    if (lockedUntil === null || phase !== "login") return;
    const wait = Math.max(new Date(lockedUntil).getTime() - Date.now(), 0) + 500;
    const timer = setTimeout(() => {
      // The error stored by the wrong try that caused the lock is stale once it lifts.
      setError(null);
      void check();
    }, Math.min(wait, 2_000_000_000));
    return () => clearTimeout(timer);
  }, [lockedUntil, phase, check]);

  const goTo = useCallback((next: Phase): void => {
    setPassword("");
    setConfirmPassword("");
    setRecoveryInput("");
    setError(null);
    setNotice(null);
    setPhase(next);
  }, []);

  const submit = useCallback(
    async (event: FormEvent): Promise<void> => {
      event.preventDefault();
      setBusy(true);
      setError(null);
      setNotice(null);
      let issuedCode: string | null = null;
      try {
        if (phase === "recover") {
          if (password !== confirmPassword) {
            setError("The two passwords do not match.");
            return;
          }
          const recovered = await fetch("/api/auth/recover", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ recoveryCode: recoveryInput.trim(), newPassword: password }),
          });
          if (!recovered.ok) {
            setError(await readError(recovered, "Could not reset the password."));
            return;
          }
          // The old code is burned and a NEW one issued, shown once. Held in state
          // before anything else happens, exactly as after setup.
          const body = (await recovered.json()) as { recoveryCode?: string };
          setPassword("");
          setConfirmPassword("");
          setRecoveryInput("");
          setNotice("Password changed. Sign in with your new password.");
          // The server clears any lock on a successful recovery; re-read it so a
          // stale lock is not shown beside the success line.
          void check();
          if (body.recoveryCode !== undefined) {
            setRecoveryCode(body.recoveryCode);
            setCodeOrigin("recover");
            setAfterCode("login");
            setPhase("code");
          } else {
            setPhase("login");
          }
          return;
        }

        if (phase === "setup") {
          if (password !== confirmPassword) {
            setError("The two passwords do not match.");
            return;
          }
          const created = await fetch("/api/auth/setup", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ password }),
          });
          if (!created.ok) {
            setError(await readError(created, "Could not create the administrator."));
            return;
          }
          // Shown once and never again — only its hash is stored (S6-3). Held in
          // state IMMEDIATELY, before the sign-in that follows: if that sign-in
          // fails, the account still exists and this is the only copy of its code
          // in existence, so it must not be lost with the failed request.
          const body = (await created.json()) as { recoveryCode?: string };
          issuedCode = body.recoveryCode ?? null;
          if (issuedCode !== null) {
            setRecoveryCode(issuedCode);
            setCodeOrigin("setup");
            // Until the sign-in below succeeds, acknowledging leads to the sign-in
            // form, not into the page.
            setAfterCode("login");
          }
        }

        const signedIn = await fetch("/api/auth/login", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ password }),
        });
        if (!signedIn.ok) {
          setError(await readError(signedIn, "Sign in failed."));
          // A wrong password clears the field; it may also have just locked the
          // account, so re-read the status to show the lock and its expiry.
          setPassword("");
          await check();
          // If an account was just created, its code exists only here. Show it even
          // though the sign-in failed, or it is gone for good.
          if (issuedCode !== null) setPhase("code");
          return;
        }
        const body = (await signedIn.json()) as { token?: string };
        if (body.token === undefined) {
          setError("Book Buddha did not return a session token.");
          if (issuedCode !== null) setPhase("code");
          return;
        }
        setAuthToken(body.token);
        setPassword("");
        setConfirmPassword("");
        // A code was just issued, so it has to be put in front of the owner before
        // the page opens. It cannot be retrieved later.
        if (issuedCode !== null) {
          setAfterCode("ready");
          setPhase("code");
          return;
        }
        setPhase("ready");
      } catch {
        setError(UNREACHABLE);
      } finally {
        setBusy(false);
      }
    },
    [phase, password, confirmPassword, recoveryInput, check],
  );

  if (phase === "ready") return <>{children}</>;

  if (phase === "code" && recoveryCode !== null) {
    return (
      <Frame>
        <FieldGroup>
          <Heading title="Your recovery code" />
          <p className="text-sm text-muted-foreground">
            This is the only thing that can reset your password if you forget it. It is shown once and
            cannot be retrieved later, because Book Buddha keeps only a scrambled copy. Write it on paper
            and keep it away from this PC.
          </p>
          <p className="rounded-md bg-muted px-4 py-3 text-center font-mono text-lg tracking-widest break-all text-foreground select-all">
            {recoveryCode}
          </p>
          <p className="text-sm text-destructive">
            If you lose both the password and this code, the books in this workspace cannot be opened
            again.
          </p>
          {afterCode === "login" && codeOrigin === "setup" && (
            <p className="text-sm text-destructive">
              Your workspace was created, but signing in afterwards did not work
              {error === null ? "" : `: ${error}`}. Write the code down first — you will be asked to sign
              in next.
            </p>
          )}
          <Field>
            <Button
              type="button"
              onClick={() => {
                setRecoveryCode(null);
                setPhase(afterCode);
              }}
            >
              I have written it down
            </Button>
          </Field>
        </FieldGroup>
      </Frame>
    );
  }

  if (phase === "checking") {
    return (
      <Frame>
        <FieldGroup>
          {error === null ? (
            <p className="text-center text-sm text-muted-foreground">Checking this workspace…</p>
          ) : (
            <>
              <FieldError className="text-center">{error}</FieldError>
              <Field>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    setError(null);
                    void check();
                  }}
                >
                  Try again
                </Button>
              </Field>
            </>
          )}
        </FieldGroup>
      </Frame>
    );
  }

  const isSetup = phase === "setup";
  const isRecover = phase === "recover";
  const locked = lockedUntil !== null && !isSetup && !isRecover;
  const lockTime =
    lockedUntil === null
      ? ""
      : new Date(lockedUntil).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

  const title = isSetup ? "Set up Book Buddha" : isRecover ? "Reset your password" : "Sign in";
  const line = isSetup
    ? "Choose the administrator password. It protects your books on this PC."
    : isRecover
      ? "Enter the recovery code you wrote down when Book Buddha was set up."
      : "Enter your password. Your books stay on this PC.";
  const submitLabel = busy
    ? "Working…"
    : isSetup
      ? "Create and sign in"
      : isRecover
        ? "Reset password"
        : "Sign in";
  const missing = isRecover
    ? recoveryInput.trim() === "" || password === "" || confirmPassword === ""
    : isSetup
      ? password === "" || confirmPassword === ""
      : password === "";

  return (
    <Frame>
      <form key={phase} className="flex flex-col gap-6" onSubmit={(event) => void submit(event)}>
        <FieldGroup>
          <Heading title={title} line={line} />
          {notice !== null && (
            <p role="status" className="text-center text-sm text-foreground">
              {notice}
            </p>
          )}
          {locked && (
            <FieldError>{`Too many wrong tries. You can try again after ${lockTime}.`}</FieldError>
          )}
          {isRecover && (
            <Field>
              <FieldLabel htmlFor="recovery-code">Recovery code</FieldLabel>
              <Input
                id="recovery-code"
                type="text"
                value={recoveryInput}
                autoComplete="off"
                spellCheck={false}
                onChange={(event) => setRecoveryInput(event.target.value)}
                disabled={busy}
              />
            </Field>
          )}
          <Field>
            {phase === "login" ? (
              <div className="flex items-center">
                <FieldLabel htmlFor="password">Password</FieldLabel>
                <Button
                  type="button"
                  variant="link"
                  className="ml-auto h-auto p-0 text-sm"
                  onClick={() => goTo("recover")}
                  disabled={busy}
                >
                  Forgot your password?
                </Button>
              </div>
            ) : (
              <FieldLabel htmlFor="password">{isRecover ? "New password" : "Password"}</FieldLabel>
            )}
            <Input
              id="password"
              type="password"
              value={password}
              autoComplete={phase === "login" ? "current-password" : "new-password"}
              onChange={(event) => setPassword(event.target.value)}
              disabled={busy}
            />
          </Field>
          {(isSetup || isRecover) && (
            <Field>
              <FieldLabel htmlFor="confirm-password">
                {isRecover ? "Confirm new password" : "Confirm password"}
              </FieldLabel>
              <Input
                id="confirm-password"
                type="password"
                value={confirmPassword}
                autoComplete="new-password"
                onChange={(event) => setConfirmPassword(event.target.value)}
                disabled={busy}
              />
              <FieldDescription>{POLICY_HINT}</FieldDescription>
            </Field>
          )}
          {error !== null && !locked && <FieldError>{error}</FieldError>}
          <Field>
            <Button type="submit" disabled={busy || locked || missing}>
              {submitLabel}
            </Button>
            {isRecover && (
              <Button type="button" variant="link" onClick={() => goTo("login")} disabled={busy}>
                Back to sign in
              </Button>
            )}
          </Field>
          {isRecover && (
            <FieldDescription className="text-center">
              No recovery code? Without it the password cannot be reset, and the books in this workspace
              cannot be opened.
            </FieldDescription>
          )}
        </FieldGroup>
      </form>
    </Frame>
  );
}
