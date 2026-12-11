/**
 * The bearer token for the signed-in session.
 *
 * Kept in sessionStorage (S47-4, replacing S6-2's "not persisted"): a page reload keeps you signed in, but the
 * token is gone when the browser is closed, and it is NEVER written to localStorage, so a shared office PC is not
 * left holding a live session after the browser closes. The lock button, any 401 and the server's own expiry
 * still end it (endSession). On load the sign-in gate checks a kept token with the server before trusting it.
 */
const KEY = "bb.session";

/** Fallback when sessionStorage is missing or blocked: held for this page only, as before S47-4. */
let memory: string | null = null;

function storage(): Storage | null {
  try {
    return typeof sessionStorage === "undefined" ? null : sessionStorage;
  } catch {
    return null;
  }
}

function read(): string | null {
  const s = storage();
  if (s === null) return memory;
  try {
    return s.getItem(KEY);
  } catch {
    return memory;
  }
}

/** Called by the gate after a successful sign-in, and with null to sign out. */
export function setAuthToken(token: string | null): void {
  memory = token;
  const s = storage();
  if (s === null) return;
  try {
    if (token === null) s.removeItem(KEY);
    else s.setItem(KEY, token);
  } catch {
    // storage blocked: `memory` still holds it for this page
  }
}

/** True when a sign-in is kept for this browser session (it may still be expired on the server). */
export function hasSession(): boolean {
  return read() !== null;
}

/** The Authorization header, or nothing at all when no one is signed in. */
export function authHeaders(): Record<string, string> {
  const bearer = read();
  return bearer === null ? {} : { authorization: `Bearer ${bearer}` };
}

const signOutListeners = new Set<() => void>();

/** Subscribe to "the session ended" (a 401). Returns the unsubscribe function. */
export function onSessionEnded(listener: () => void): () => void {
  signOutListeners.add(listener);
  return () => {
    signOutListeners.delete(listener);
  };
}

/** Clears the token and tells the sign-in gate to show itself again. */
export function endSession(): void {
  setAuthToken(null);
  for (const listener of [...signOutListeners]) listener();
}
