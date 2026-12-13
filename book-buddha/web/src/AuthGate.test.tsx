// @vitest-environment jsdom
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AuthGate } from "./AuthGate.js";
import { setAuthToken } from "./session.js";

type Reply = { status?: number; body: unknown };
let routes: Record<string, Reply>;
let calls: { url: string; body: unknown }[];

function json(reply: Reply): Response {
  return new Response(JSON.stringify(reply.body), {
    status: reply.status ?? 200,
    headers: { "content-type": "application/json" },
  });
}

beforeEach(() => {
  calls = [];
  routes = { "/api/auth/status": { body: { configured: true, locked: false } } };
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init?: RequestInit) => {
      calls.push({ url, body: init?.body === undefined ? undefined : JSON.parse(String(init.body)) });
      const reply = routes[url];
      return reply === undefined ? new Response("{}", { status: 404 }) : json(reply);
    }),
  );
});
afterEach(() => {
  cleanup();
  setAuthToken(null);
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

function renderGate(): void {
  render(
    <AuthGate>
      <p>The books</p>
    </AuthGate>,
  );
}

const posts = (): string[] => calls.filter((c) => c.body !== undefined).map((c) => c.url);

describe("AuthGate", () => {
  it("setup: mismatched passwords show the message and send no request", async () => {
    routes["/api/auth/status"] = { body: { configured: false, locked: false } };
    renderGate();
    const user = userEvent.setup();
    await user.type(await screen.findByLabelText("Password"), "abc12345");
    await user.type(screen.getByLabelText("Confirm password"), "different1");
    await user.click(screen.getByRole("button", { name: "Create and sign in" }));
    expect((await screen.findByRole("alert")).textContent).toBe("The two passwords do not match.");
    expect(posts()).toEqual([]);
  });

  it("setup: success shows the recovery code, then the app after 'I have written it down'", async () => {
    routes["/api/auth/status"] = { body: { configured: false, locked: false } };
    routes["/api/auth/setup"] = { status: 201, body: { id: "u1", recoveryCode: "AAAA-BBBB-CCCC" } };
    routes["/api/auth/login"] = { body: { token: "t", expiresAt: "2030-01-01T00:00:00Z" } };
    renderGate();
    const user = userEvent.setup();
    await user.type(await screen.findByLabelText("Password"), "abc12345");
    await user.type(screen.getByLabelText("Confirm password"), "abc12345");
    await user.click(screen.getByRole("button", { name: "Create and sign in" }));
    expect(await screen.findByText("AAAA-BBBB-CCCC")).toBeTruthy();
    expect(screen.getByText("Save this code. It's the only way back in if you forget your password.")).toBeTruthy();
    expect(screen.queryByText("The books")).toBeNull();
    await user.click(screen.getByRole("button", { name: "I have written it down" }));
    expect(await screen.findByText("The books")).toBeTruthy();
  });

  it("setup: the code is still shown when the sign-in after it fails", async () => {
    routes["/api/auth/status"] = { body: { configured: false, locked: false } };
    routes["/api/auth/setup"] = { status: 201, body: { id: "u1", recoveryCode: "ZZZZ-1111" } };
    routes["/api/auth/login"] = { status: 500, body: { error: "disk on fire" } };
    renderGate();
    const user = userEvent.setup();
    await user.type(await screen.findByLabelText("Password"), "abc12345");
    await user.type(screen.getByLabelText("Confirm password"), "abc12345");
    await user.click(screen.getByRole("button", { name: "Create and sign in" }));
    expect(await screen.findByText("ZZZZ-1111")).toBeTruthy();
    expect(screen.getByText(/signing in afterwards did not work/)).toBeTruthy();
  });

  it("login: success renders the children", async () => {
    routes["/api/auth/login"] = { body: { token: "t", expiresAt: "2030-01-01T00:00:00Z" } };
    renderGate();
    const user = userEvent.setup();
    await user.type(await screen.findByLabelText("Password"), "abc12345{Enter}");
    expect(await screen.findByText("The books")).toBeTruthy();
    expect(calls.find((c) => c.url === "/api/auth/login")?.body).toEqual({ password: "abc12345" });
  });

  it("reload (S47-4): a sign-in kept for this browser session opens the app without asking again", async () => {
    setAuthToken("kept");
    routes["/api/auth/session"] = { body: { ok: true } };
    renderGate();
    expect(await screen.findByText("The books")).toBeTruthy();
    expect(screen.queryByLabelText("Password")).toBeNull();
  });

  it("reload (S47-4): a kept sign-in the server no longer accepts is dropped and the sign-in shows", async () => {
    setAuthToken("stale");
    routes["/api/auth/session"] = { status: 401, body: { error: "Your session has expired. Please sign in again." } };
    renderGate();
    expect(await screen.findByLabelText("Password")).toBeTruthy();
    expect(sessionStorage.getItem("bb.session")).toBeNull();
  });

  it("login: a wrong password shows the server's text and clears the field", async () => {
    routes["/api/auth/login"] = { status: 401, body: { error: "That password is not right." } };
    renderGate();
    const user = userEvent.setup();
    const field = (await screen.findByLabelText("Password")) as HTMLInputElement;
    await user.type(field, "wrongpass1");
    await user.click(screen.getByRole("button", { name: "Sign in" }));
    expect((await screen.findByRole("alert")).textContent).toBe("That password is not right.");
    expect((screen.getByLabelText("Password") as HTMLInputElement).value).toBe("");
  });

  it("locked: shows the lock alert and disables Sign in", async () => {
    const until = new Date(Date.now() + 10 * 60_000).toISOString();
    routes["/api/auth/status"] = { body: { configured: true, locked: true, lockedUntil: until } };
    renderGate();
    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toMatch(/^Too many wrong tries\. You can try again after .+\.$/);
    const user = userEvent.setup();
    await user.type(screen.getByLabelText("Password"), "abc12345");
    expect((screen.getByRole("button", { name: "Sign in" }) as HTMLButtonElement).disabled).toBe(true);
  });

  it("locked: re-checks the status by itself when the lock expires", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const until = new Date(Date.now() + 5_000).toISOString();
    routes["/api/auth/status"] = { body: { configured: true, locked: true, lockedUntil: until } };
    renderGate();
    await screen.findByRole("alert");
    routes["/api/auth/status"] = { body: { configured: true, locked: false } };
    await vi.advanceTimersByTimeAsync(6_000);
    await waitFor(() => expect(screen.queryByRole("alert")).toBeNull());
    expect(screen.queryByText(/Too many wrong tries/)).toBeNull();
  });

  it("locked: the server's stale error does not reappear when the lock lifts", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const until = new Date(Date.now() + 5_000).toISOString();
    routes["/api/auth/status"] = { body: { configured: true, locked: false } };
    routes["/api/auth/login"] = { status: 401, body: { error: "Wrong password." } };
    renderGate();
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    await user.type(await screen.findByLabelText("Password"), "wrongpass1");
    routes["/api/auth/status"] = { body: { configured: true, locked: true, lockedUntil: until } };
    await user.keyboard("{Enter}");
    // The failed try re-reads the status, which now reports the lock.
    expect(await screen.findByText(/Too many wrong tries/)).toBeTruthy();
    routes["/api/auth/status"] = { body: { configured: true, locked: false } };
    await vi.advanceTimersByTimeAsync(6_000);
    await waitFor(() => expect(screen.queryByText(/Too many wrong tries/)).toBeNull());
    expect(screen.queryByText("Wrong password.")).toBeNull();
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("locked, then recovered: the lock is gone from the login screen and Sign in works", async () => {
    const until = new Date(Date.now() + 10 * 60_000).toISOString();
    routes["/api/auth/status"] = { body: { configured: true, locked: true, lockedUntil: until } };
    routes["/api/auth/recover"] = { body: { ok: true, recoveryCode: "NEW-CODE-1" } };
    renderGate();
    const user = userEvent.setup();
    await screen.findByText(/Too many wrong tries/);
    await user.click(screen.getByRole("button", { name: "Forgot your password?" }));
    // The server clears the lock on a successful recovery.
    routes["/api/auth/status"] = { body: { configured: true, locked: false } };
    await user.type(screen.getByLabelText("Recovery code"), "OLD");
    await user.type(screen.getByLabelText("New password"), "newpass123");
    await user.type(screen.getByLabelText("Confirm new password"), "newpass123");
    await user.click(screen.getByRole("button", { name: "Reset password" }));
    expect(await screen.findByText("NEW-CODE-1")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "I have written it down" }));
    expect(await screen.findByText("Password changed. Sign in with your new password.")).toBeTruthy();
    expect(screen.queryByText(/Too many wrong tries/)).toBeNull();
    await user.type(screen.getByLabelText("Password"), "newpass123");
    expect((screen.getByRole("button", { name: "Sign in" }) as HTMLButtonElement).disabled).toBe(false);
  });

  it("forgot password: recover shows the NEW code, then login with the success line", async () => {
    routes["/api/auth/recover"] = { body: { ok: true, recoveryCode: "NEW-CODE-9999" } };
    renderGate();
    const user = userEvent.setup();
    await user.click(await screen.findByRole("button", { name: "Forgot your password?" }));
    expect(screen.getByRole("heading", { name: "Reset your password" })).toBeTruthy();
    expect(screen.getByText(/No recovery code\?/)).toBeTruthy();
    await user.type(screen.getByLabelText("Recovery code"), "OLD-CODE-1111");
    await user.type(screen.getByLabelText("New password"), "newpass123");
    await user.type(screen.getByLabelText("Confirm new password"), "newpass123");
    await user.click(screen.getByRole("button", { name: "Reset password" }));
    expect(await screen.findByText("NEW-CODE-9999")).toBeTruthy();
    expect(screen.queryByText(/signing in afterwards did not work/)).toBeNull();
    expect(calls.find((c) => c.url === "/api/auth/recover")?.body).toEqual({
      recoveryCode: "OLD-CODE-1111",
      newPassword: "newpass123",
    });
    await user.click(screen.getByRole("button", { name: "I have written it down" }));
    expect(await screen.findByRole("heading", { name: "Sign in" })).toBeTruthy();
    expect(screen.getByText("Password changed. Sign in with your new password.")).toBeTruthy();
  });

  it("recover: a refused code shows the server's error", async () => {
    routes["/api/auth/recover"] = { status: 400, body: { error: "That recovery code is not valid." } };
    renderGate();
    const user = userEvent.setup();
    await user.click(await screen.findByRole("button", { name: "Forgot your password?" }));
    await user.type(screen.getByLabelText("Recovery code"), "WRONG");
    await user.type(screen.getByLabelText("New password"), "newpass123");
    await user.type(screen.getByLabelText("Confirm new password"), "newpass123");
    await user.click(screen.getByRole("button", { name: "Reset password" }));
    expect((await screen.findByRole("alert")).textContent).toBe("That recovery code is not valid.");
    await user.click(screen.getByRole("button", { name: "Back to sign in" }));
    expect(await screen.findByRole("heading", { name: "Sign in" })).toBeTruthy();
  });

  it("unreachable API: shows the error and a Try again button", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new TypeError("network");
      }),
    );
    renderGate();
    expect((await screen.findByRole("alert")).textContent).toMatch(/Could not reach Book Buddha/);
    expect(screen.getByRole("button", { name: "Try again" })).toBeTruthy();
  });

  it("locked: the lock line also names the way out", async () => {
    const until = new Date(Date.now() + 10 * 60_000).toISOString();
    routes["/api/auth/status"] = { body: { configured: true, locked: true, lockedUntil: until } };
    renderGate();
    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toMatch(/, or reset your password with your recovery code\.$/);
    expect((screen.getByLabelText("Password") as HTMLInputElement).disabled).toBe(true);
  });

  it("login: the screen opens with the Password field focused", async () => {
    renderGate();
    const field = await screen.findByLabelText("Password");
    await waitFor(() => expect(document.activeElement).toBe(field));
  });

  it("login: after a wrong password the field is focused again and marked invalid", async () => {
    routes["/api/auth/login"] = { status: 401, body: { error: "That password is not right." } };
    renderGate();
    const user = userEvent.setup();
    await user.type(await screen.findByLabelText("Password"), "wrongpass1{Enter}");
    const alert = await screen.findByRole("alert");
    const field = screen.getByLabelText("Password");
    await waitFor(() => expect(document.activeElement).toBe(field));
    expect(field.getAttribute("aria-invalid")).toBe("true");
    expect(field.getAttribute("aria-describedby")).toBe(alert.id);
  });

  it("setup: the password rule is the Password field's description", async () => {
    routes["/api/auth/status"] = { body: { configured: false, locked: false } };
    renderGate();
    const field = await screen.findByLabelText("Password");
    const hintId = field.getAttribute("aria-describedby");
    expect(hintId).not.toBeNull();
    expect(document.getElementById(hintId ?? "")?.textContent).toBe(
      "At least 8 characters, including a letter and a number.",
    );
    expect(screen.getByLabelText("Confirm password").getAttribute("aria-describedby")).toBeNull();
  });

  it("the right-hand panel holds the still logo with its halo glow, hidden from screen readers", async () => {
    const { container } = render(
      <AuthGate>
        <p>x</p>
      </AuthGate>,
    );
    await screen.findByRole("heading", { name: "Sign in" });
    const panel = screen.getByTestId("auth-panel");
    expect(panel.getAttribute("aria-hidden")).toBe("true");
    expect(panel.querySelector("img")?.getAttribute("src")).toBe("/brand/book-buddha-logo.png");
    expect(panel.querySelector('[data-testid="logo-glow"]')).not.toBeNull();
    // Sign-in is not the first run: no arrival animation.
    expect(panel.querySelector(".bb-reveal")).toBeNull();
    expect(container.querySelector(".bb-legacy")).toBeNull();
  });

  it("the top-left shows the logo beside the name; the logo adds no extra spoken name", async () => {
    render(
      <AuthGate>
        <p>x</p>
      </AuthGate>,
    );
    await screen.findByRole("heading", { name: "Sign in" });
    const brand = screen.getByTestId("auth-brand");
    expect(brand.textContent).toBe("Book Buddha");
    const img = brand.querySelector("img");
    expect(img?.getAttribute("src")).toBe("/brand/book-buddha-logo.png");
    expect(img?.getAttribute("alt")).toBe("");
  });

  it("first run (setup): the panel logo arrives gently, once", async () => {
    routes["/api/auth/status"] = { body: { configured: false, locked: false } };
    renderGate();
    await screen.findByLabelText("Confirm password");
    expect(screen.getByTestId("auth-panel").querySelector(".bb-reveal")).not.toBeNull();
  });
});
