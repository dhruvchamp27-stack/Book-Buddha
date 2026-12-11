// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { authHeaders, endSession, hasSession, onSessionEnded, setAuthToken } from "./session.js";

afterEach(() => {
  setAuthToken(null);
  localStorage.clear();
});

describe("session (S47-4: kept for this browser session only)", () => {
  it("a sign-in is kept in sessionStorage, so a reload still has it", () => {
    setAuthToken("abc");
    expect(sessionStorage.getItem("bb.session")).toBe("abc");
    expect(authHeaders()).toEqual({ authorization: "Bearer abc" });
    expect(hasSession()).toBe(true);
  });

  it("never writes the token to localStorage (it must not outlive the browser)", () => {
    setAuthToken("abc");
    expect(Object.keys(localStorage)).toEqual([]);
  });

  it("signing out clears it and tells the gate", () => {
    const ended = vi.fn();
    const off = onSessionEnded(ended);
    setAuthToken("abc");
    endSession();
    expect(sessionStorage.getItem("bb.session")).toBeNull();
    expect(authHeaders()).toEqual({});
    expect(hasSession()).toBe(false);
    expect(ended).toHaveBeenCalledTimes(1);
    off();
  });
});
