// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { onSessionEnded } from "../session.js";
import { IdleSignOut } from "./IdleSignOut.js";

const MIN = 60_000;
const calls: string[] = [];
let ended: ReturnType<typeof vi.fn>;
let off: () => void;

beforeEach(() => {
  vi.useFakeTimers();
  calls.length = 0;
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init?: RequestInit) => {
      calls.push(`${init?.method ?? "GET"} ${url}`);
      return new Response("{}", { status: 200, headers: { "content-type": "application/json" } });
    }),
  );
  ended = vi.fn();
  off = onSessionEnded(ended);
});
afterEach(() => {
  off();
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

async function advance(ms: number): Promise<void> {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });
}

describe("IdleSignOut", () => {
  it("shows the warning with a live countdown after 59 minutes idle", async () => {
    render(<IdleSignOut />);
    await advance(59 * MIN - 5000);
    expect(screen.queryByRole("dialog")).toBeNull();
    await advance(6000);
    expect(screen.getByRole("dialog")).toBeTruthy();
    expect(screen.getByText("Still there?")).toBeTruthy();
    expect(screen.getByRole("dialog").textContent).toContain("Signing out in 59 seconds.");
    await advance(10_000);
    expect(screen.getByRole("dialog").textContent).toContain("Signing out in 49 seconds.");
  });

  it("Stay signed in closes it, resets the clock and calls /auth/session once", async () => {
    render(<IdleSignOut />);
    await advance(59 * MIN + 1000);
    fireEvent.click(screen.getByRole("button", { name: "Stay signed in" }));
    await advance(0);
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(calls).toEqual(["GET /api/auth/session"]);
    await advance(30 * MIN);
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(ended).not.toHaveBeenCalled();
    await advance(30 * MIN);
    expect(screen.getByRole("dialog")).toBeTruthy();
  });

  it("at 60 minutes logs out on the server and ends the session", async () => {
    render(<IdleSignOut />);
    await advance(60 * MIN + 1000);
    expect(calls).toContain("POST /api/auth/logout");
    expect(ended).toHaveBeenCalledTimes(1);
  });

  it("still ends the session when the logout call fails", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("{}", { status: 500 })));
    render(<IdleSignOut />);
    await advance(60 * MIN + 1000);
    expect(ended).toHaveBeenCalledTimes(1);
  });

  it("activity before 59 minutes postpones the warning", async () => {
    render(<IdleSignOut />);
    await advance(40 * MIN);
    fireEvent.keyDown(document.body, { key: "a" });
    await advance(40 * MIN);
    expect(screen.queryByRole("dialog")).toBeNull();
    await advance(20 * MIN);
    expect(screen.getByRole("dialog")).toBeTruthy();
  });

  it("activity while the dialog is open does not close it or postpone sign-out", async () => {
    render(<IdleSignOut />);
    await advance(59 * MIN + 1000);
    fireEvent.pointerDown(document.body);
    fireEvent.keyDown(document.body, { key: "Escape" });
    fireEvent.click(document.body);
    await advance(0);
    expect(screen.getByRole("dialog")).toBeTruthy();
    await advance(MIN);
    expect(ended).toHaveBeenCalledTimes(1);
  });

  it("takes the two durations as props", async () => {
    render(<IdleSignOut warnAfterMs={5000} signOutAfterMs={8000} />);
    await advance(6000);
    expect(screen.getByRole("dialog")).toBeTruthy();
    await advance(3000);
    expect(ended).toHaveBeenCalledTimes(1);
  });

  it("keeps the server in step: activity at minute 10 sends one keep-alive", async () => {
    render(<IdleSignOut />);
    await advance(10 * MIN);
    fireEvent.keyDown(document.body, { key: "a" });
    await advance(2000);
    expect(calls).toEqual(["GET /api/auth/session"]);
  });

  it("sends no keep-alive when there is no activity", async () => {
    render(<IdleSignOut />);
    await advance(50 * MIN);
    expect(calls).toEqual([]);
  });

  it("two activities a minute apart still send only one keep-alive in the window", async () => {
    render(<IdleSignOut />);
    await advance(10 * MIN);
    fireEvent.keyDown(document.body, { key: "a" });
    await advance(MIN);
    fireEvent.keyDown(document.body, { key: "b" });
    await advance(3 * MIN);
    expect(calls).toEqual(["GET /api/auth/session"]);
  });
});
