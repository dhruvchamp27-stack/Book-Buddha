import { Dialog } from "radix-ui";
import { useCallback, useEffect, useRef, useState, type ReactElement } from "react";
import { Button } from "../components/ui/button.js";
import { apiGet, apiPost } from "../lib/api.js";
import { endSession } from "../session.js";

/** Spec 15.2 (S10.11): warn after 59 minutes idle, sign out at 60. */
export const IDLE_WARN_MS = 59 * 60_000;
export const IDLE_SIGN_OUT_MS = 60 * 60_000;

/** While the person is active, ping the server at most this often so its 1 hour idle expiry keeps in step. */
export const KEEP_ALIVE_MS = 5 * 60_000;

const ACTIVITY_EVENTS = ["keydown", "click", "pointerdown", "wheel", "touchstart"] as const;

/**
 * Signs the person out after an hour without a key press or click, with a one minute warning.
 *
 * Server side: every authenticated request moves the session's idle expiry forward (the auth hook
 * runs validateSession, which sets last_seen_at = now), and GET /auth/session is the cheapest such
 * call, so "Stay signed in" makes that one request.
 *
 * Known limit (pass 2): signing out unmounts the screens, so unsaved typed work is not yet
 * preserved. The spec wants it preserved.
 */
export function IdleSignOut({
  warnAfterMs = IDLE_WARN_MS,
  signOutAfterMs = IDLE_SIGN_OUT_MS,
  keepAliveMs = KEEP_ALIVE_MS,
}: {
  keepAliveMs?: number;
  warnAfterMs?: number;
  signOutAfterMs?: number;
}): ReactElement {
  const lastActivity = useRef(Date.now());
  const warningRef = useRef(false);
  const signingOut = useRef(false);
  const lastKeepAlive = useRef(Date.now());
  const activeSinceKeepAlive = useRef(false);
  const pinging = useRef(false);
  const [secondsLeft, setSecondsLeft] = useState<number | null>(null);

  useEffect(() => {
    const onActivity = (): void => {
      // Once the warning is up, only the button counts, so a stray mouse move cannot hide it.
      if (!warningRef.current) {
        lastActivity.current = Date.now();
        activeSinceKeepAlive.current = true;
      }
    };
    for (const name of ACTIVITY_EVENTS) document.addEventListener(name, onActivity, true);

    const timer = setInterval(() => {
      const idle = Date.now() - lastActivity.current;
      if (idle >= signOutAfterMs) {
        if (signingOut.current) return;
        signingOut.current = true;
        void (async () => {
          try {
            await apiPost("/auth/logout", {});
          } catch {
            // the local session is ended below regardless
          } finally {
            warningRef.current = false;
            endSession();
          }
        })();
      } else if (idle < warnAfterMs) {
        // Typing for hours sends no request, so the server session would lapse under the person.
        if (activeSinceKeepAlive.current && !pinging.current && Date.now() - lastKeepAlive.current >= keepAliveMs) {
          pinging.current = true;
          activeSinceKeepAlive.current = false;
          lastKeepAlive.current = Date.now();
          void apiGet("/auth/session")
            .catch(() => undefined)
            .finally(() => {
              pinging.current = false;
            });
        }
      } else {
        warningRef.current = true;
        setSecondsLeft(Math.max(1, Math.ceil((signOutAfterMs - idle) / 1000)));
      }
    }, 1000);

    return () => {
      for (const name of ACTIVITY_EVENTS) document.removeEventListener(name, onActivity, true);
      clearInterval(timer);
    };
  }, [warnAfterMs, signOutAfterMs, keepAliveMs]);

  const stay = useCallback(async (): Promise<void> => {
    lastActivity.current = Date.now();
    lastKeepAlive.current = Date.now();
    activeSinceKeepAlive.current = false;
    warningRef.current = false;
    setSecondsLeft(null);
    try {
      await apiGet("/auth/session");
    } catch {
      // a refused call ends the session through the api helper; nothing more to do here
    }
  }, []);

  return (
    <Dialog.Root open={secondsLeft !== null}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-40 bg-[rgba(31,42,36,0.4)]" />
        <Dialog.Content
          onEscapeKeyDown={(e) => e.preventDefault()}
          onPointerDownOutside={(e) => e.preventDefault()}
          onInteractOutside={(e) => e.preventDefault()}
          className="fixed left-1/2 top-1/2 z-50 w-[min(480px,calc(100%-32px))] -translate-x-1/2 -translate-y-1/2 rounded-md border border-border bg-surface p-ds-6 shadow-lg"
        >
          <Dialog.Title className="text-h2">Still there?</Dialog.Title>
          <Dialog.Description className="mt-ds-2 text-body text-text-muted">
            For your safety, Book Buddha signs you out after an hour without activity. Signing out in{" "}
            {secondsLeft ?? 0} seconds.
          </Dialog.Description>
          <div className="mt-ds-6 flex justify-end">
            <Button type="button" onClick={() => void stay()}>
              Stay signed in
            </Button>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
