// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { createMemoryRouter, Link, RouterProvider } from "react-router";
import { useLeaveGuard } from "./leave-guard.js";

afterEach(cleanup);

// jsdom's AbortSignal is not the one Node's Request accepts, and a real navigation builds a Request.
// Test-only shim: drop the signal.
const NodeRequest = globalThis.Request;
beforeAll(() => {
  globalThis.Request = class extends NodeRequest {
    constructor(input: RequestInfo | URL, init?: RequestInit) {
      super(input, init ? { ...init, signal: null } : init);
    }
  } as typeof Request;
});
afterAll(() => {
  globalThis.Request = NodeRequest;
});

function Form({ dirty }: { dirty: boolean }) {
  const guard = useLeaveGuard(dirty);
  return (
    <div>
      <p>Form page</p>
      <Link to="/other">Go elsewhere</Link>
      {guard}
    </div>
  );
}

function setup(dirty: boolean) {
  const router = createMemoryRouter(
    [
      { path: "/", element: <Form dirty={dirty} /> },
      { path: "/other", element: <p>Other page</p> },
    ],
    { initialEntries: ["/"] },
  );
  render(<RouterProvider router={router} />);
  return router;
}

describe("useLeaveGuard", () => {
  it("does not block when clean", async () => {
    const router = setup(false);
    await userEvent.click(screen.getByText("Go elsewhere"));
    expect(router.state.location.pathname).toBe("/other");
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("asks first when dirty; Keep editing stays (and has focus)", async () => {
    const router = setup(true);
    await userEvent.click(screen.getByText("Go elsewhere"));
    expect(await screen.findByRole("dialog", { name: "Leave without saving?" })).toBeTruthy();
    expect(document.activeElement?.textContent).toBe("Keep editing");
    await userEvent.click(screen.getByRole("button", { name: "Keep editing" }));
    expect(router.state.location.pathname).toBe("/");
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("Leave goes on to the other page", async () => {
    const router = setup(true);
    await userEvent.click(screen.getByText("Go elsewhere"));
    await userEvent.click(await screen.findByRole("button", { name: "Leave" }));
    expect(router.state.location.pathname).toBe("/other");
  });

  it("warns on tab close only while dirty", () => {
    setup(true);
    const ev = new Event("beforeunload", { cancelable: true });
    window.dispatchEvent(ev);
    expect(ev.defaultPrevented).toBe(true);
    cleanup();
    setup(false);
    const ev2 = new Event("beforeunload", { cancelable: true });
    window.dispatchEvent(ev2);
    expect(ev2.defaultPrevented).toBe(false);
  });
});
