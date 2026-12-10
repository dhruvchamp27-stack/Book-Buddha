// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createMemoryRouter, RouterProvider } from "react-router";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { BusinessProvider } from "../../../app/BusinessSwitcher.js";
import { BankReconcilePage } from "./BankReconcilePage.js";
import { ReconcileReportPage } from "./ReconcileReportPage.js";

const { toast } = vi.hoisted(() => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock("sonner", () => ({ toast }));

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

interface Call { method: string; path: string; body: Record<string, unknown> | undefined }
let calls: Call[];
let recList: Record<string, unknown>[];
let detail: Record<string, unknown>;
let tickReplies: Record<string, unknown>[];
let finishReply: () => Response;

const json = (body: unknown, status = 200): Response => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

const header = (over: Record<string, unknown> = {}) => ({
  id: "r2", companyId: "co1", accountCode: "HDFC", statementEndDate: "2025-11-30", statementEndingBalancePaise: 7196600,
  beginningBalancePaise: 8406600, status: "IN_PROGRESS", startedAt: "2025-12-01T10:00:00.000Z", finishedAt: null, undoneAt: null, undoReason: null, ...over,
});
const FINISHED = header({ id: "r1", statementEndDate: "2025-10-31", statementEndingBalancePaise: 8406600, beginningBalancePaise: 0, status: "FINISHED", finishedAt: "2025-11-02T09:00:00.000Z" });
const UNDONE = header({ id: "r0", statementEndDate: "2025-09-30", statementEndingBalancePaise: 100000, beginningBalancePaise: 0, status: "UNDONE", finishedAt: "2025-10-02T09:00:00.000Z", undoneAt: "2025-10-03T09:00:00.000Z", undoReason: "wrong file" });

const ln = (id: number, entryDate: string, description: string, outPaise: number, inPaise: number, over: Record<string, unknown> = {}) => ({
  journalLineId: id, journalEntryId: `je${id}`, entryDate, description, businessId: "b1", sourceType: "PAYMENT", sourceId: `s${id}`,
  isReversal: false, inPaise, outPaise, ticked: false, ...over,
});
const L1 = ln(1, "2025-10-15", "Payment for invoice INV-001", 0, 1000000);
const L2 = ln(2, "2025-10-20", "Printing House", 118000, 0, { sourceType: "VOUCHER" });
const L3 = ln(3, "2025-10-22", "Cancelled receipt", 0, 5000, { isReversal: true });

const mkDetail = (over: Record<string, unknown> = {}) => ({
  header: header(), candidates: [L1, L2, L3], clearedInPaise: 0, clearedOutPaise: 0, clearedBalancePaise: 8406600, differencePaise: -1210000, ...over,
});

beforeEach(() => {
  localStorage.clear();
  localStorage.setItem("bb.businessId", "b1");
  vi.clearAllMocks();
  calls = [];
  recList = [header(), FINISHED, UNDONE];
  detail = mkDetail();
  tickReplies = [];
  finishReply = () => json(mkDetail({ header: header({ status: "FINISHED" }) }));
  vi.stubGlobal("fetch", vi.fn(async (input: string, init?: RequestInit) => {
    const url = new URL(input, "http://x");
    const path = url.pathname.replace(/^\/api/, "");
    const method = init?.method ?? "GET";
    const body = init?.body === undefined ? undefined : (JSON.parse(String(init.body)) as Record<string, unknown>);
    calls.push({ method, path: path + url.search, body });
    if (method === "GET") {
      if (path === "/companies") return json([{ id: "co1", name: "Lotus Books", accountingBasis: "ACCRUAL" }]);
      if (path === "/businesses") return json([{ id: "b1", companyId: "co1", name: "Book Fair" }]);
      if (path === "/settings/today") return json({ today: "2025-12-01", source: "test" });
      if (path === "/bank-accounts") return json({ bankAccounts: [
        { code: "HDFC", name: "HDFC Current", type: "ASSET", active: true, isSystem: false, balancePaise: 0 },
        { code: "SBI", name: "SBI Savings", type: "ASSET", active: true, isSystem: false, balancePaise: 0 },
      ] });
      if (path === "/reconciliations") return json(url.searchParams.get("accountCode") === "HDFC" ? recList : []);
      if (path === "/reconciliations/r2") return json(detail);
      if (path === "/reconciliations/r1/report") {
        return json({
          header: FINISHED, beginningBalancePaise: 0, clearedInPaise: 9000000, clearedOutPaise: 593400, endingBalancePaise: 8406600,
          clearedLines: [ln(1, "2025-10-15", "Payment for invoice INV-001", 0, 9000000), ln(2, "2025-10-20", "Printing House", 593400, 0)],
          unclearedLines: [ln(9, "2025-10-30", "Cheque 000123 not yet banked", 25000, 0)],
          changedAfterFinishing: [{ ...ln(10, "2025-10-12", "Late receipt", 0, 7700), change: "ADDED" }],
        });
      }
      return json({}, 404);
    }
    if (method === "POST" && path === "/reconciliations") {
      recList = [header(), ...recList];
      return json(mkDetail(), 201);
    }
    if (path.endsWith("/ticks")) return json(tickReplies.shift() ?? detail);
    if (path.endsWith("/finish")) return finishReply();
    if (path.endsWith("/discard")) return json({ discarded: true });
    if (path.endsWith("/undo")) return json(mkDetail({ header: { ...FINISHED, status: "UNDONE" } }));
    if (method === "PATCH") return json(mkDetail({ header: header({ statementEndingBalancePaise: 5000000 }), differencePaise: -3406600 }));
    return json({}, 404);
  }));
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function setup(entry: string) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const router = createMemoryRouter(
    [
      { path: "/banking", element: <p>Bank accounts page</p> },
      { path: "/banking/reconcile", element: <BankReconcilePage /> },
      { path: "/banking/:code/reconcile", element: <BankReconcilePage /> },
      { path: "/banking/:code/review", element: <p>Review queue page</p> },
      { path: "/banking/reconciliations/:id", element: <ReconcileReportPage /> },
    ],
    { initialEntries: [entry] },
  );
  render(
    <QueryClientProvider client={client}>
      <BusinessProvider>
        <RouterProvider router={router} />
      </BusinessProvider>
    </QueryClientProvider>,
  );
  return router;
}

const posted = (suffix: string): Call[] => calls.filter((c) => c.method === "POST" && c.path.endsWith(suffix));
const text = (id: string): string => screen.getByTestId(id).textContent ?? "";

describe("Reconcile setup", () => {
  it("with no account chosen shows the account select and nothing else until one is picked", async () => {
    const user = userEvent.setup();
    recList = [FINISHED, UNDONE];
    setup("/banking/reconcile");
    const select = (await screen.findByLabelText("Which account do you want to reconcile?")) as HTMLSelectElement;
    expect(select.value).toBe("");
    expect(screen.queryByText("Beginning balance")).toBeNull();
    await screen.findByRole("option", { name: "HDFC Current" });
    await user.selectOptions(select, "HDFC");
    expect(await screen.findByText("Beginning balance")).toBeTruthy();
    expect(text("setup-beginning")).toContain("84,066.00");
  });

  it("preselects the account from :code and shows the last finished reconciliation's figures", async () => {
    // A saved, in-progress one is skipped over here by choosing a list with only history.
    recList = [FINISHED, UNDONE];
    setup("/banking/HDFC/reconcile");
    const select = (await screen.findByLabelText("Which account do you want to reconcile?")) as HTMLSelectElement;
    expect(select.value).toBe("HDFC");
    expect(text("setup-beginning")).toContain("84,066.00");
    expect(text("setup-last")).toBe("31/10/25");
    // History: finished with a report link and Undo; the older undone one has neither.
    expect(screen.getByRole("link", { name: "View report for 31/10/25" })).toBeTruthy();
    expect(screen.getAllByRole("button", { name: /^Undo reconciliation for/ })).toHaveLength(1);
    expect(screen.getByText("Undone")).toBeTruthy();
  });

  it("shows ₹0.00 and 'First reconciliation' when none is finished", async () => {
    recList = [];
    setup("/banking/HDFC/reconcile");
    await screen.findByText("Beginning balance");
    expect(text("setup-beginning")).toContain("0.00");
    expect(screen.getByText("First reconciliation")).toBeTruthy();
  });

  it("Start reconciling sends the account, an ISO date and the balance in paise (a minus means an overdraft)", async () => {
    const user = userEvent.setup();
    recList = [FINISHED];
    setup("/banking/HDFC/reconcile");
    const start = await screen.findByRole("button", { name: "Start reconciling" });
    expect((start as HTMLButtonElement).disabled).toBe(true);
    await user.type(screen.getByLabelText(/Statement end date/), "30/11/25");
    await user.type(screen.getByLabelText(/Statement ending balance/), "-354");
    expect((start as HTMLButtonElement).disabled).toBe(false);
    await user.click(start);
    await waitFor(() => expect(posted("/reconciliations")).toHaveLength(1));
    expect(posted("/reconciliations")[0]?.body).toEqual({
      companyId: "co1", accountCode: "HDFC", statementEndDate: "2025-11-30", statementEndingBalancePaise: -35400,
    });
    // The workspace opens straight away.
    expect(await screen.findByRole("button", { name: "Finish" })).toBeTruthy();
  });

  it("shows the server's refusal when starting fails", async () => {
    const user = userEvent.setup();
    recList = [FINISHED];
    setup("/banking/HDFC/reconcile");
    const original = globalThis.fetch;
    vi.stubGlobal("fetch", vi.fn(async (input: string, init?: RequestInit) => {
      if ((init?.method ?? "GET") === "POST") return json({ error: "The statement end date must be after 2025-10-31, the end date of the last finished reconciliation of HDFC Current." }, 400);
      return original(input, init);
    }));
    await user.type(await screen.findByLabelText(/Statement end date/), "20/10/25");
    await user.type(screen.getByLabelText(/Statement ending balance/), "100");
    await user.click(screen.getByRole("button", { name: "Start reconciling" }));
    expect((await screen.findByRole("alert")).textContent).toContain("must be after 2025-10-31");
  });

  it("Undo on the latest finished one needs a reason, then sends it", async () => {
    const user = userEvent.setup();
    recList = [FINISHED, UNDONE];
    setup("/banking/HDFC/reconcile");
    await user.click(await screen.findByRole("button", { name: "Undo reconciliation for 31/10/25" }));
    const dialog = await screen.findByRole("dialog");
    const confirm = within(dialog).getByRole("button", { name: "Undo reconciliation" }) as HTMLButtonElement;
    expect(confirm.disabled).toBe(true);
    await user.type(within(dialog).getByLabelText(/Why are you undoing it/), "Wrong statement");
    expect(confirm.disabled).toBe(false);
    await user.click(confirm);
    await waitFor(() => expect(posted("/reconciliations/r1/undo")).toHaveLength(1));
    expect(posted("/reconciliations/r1/undo")[0]?.body).toEqual({ reason: "Wrong statement" });
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });
});

describe("Reconcile workspace", () => {
  it("opens the workspace directly when one is in progress, with the server's figures", async () => {
    setup("/banking/HDFC/reconcile");
    expect(await screen.findByRole("button", { name: "Finish" })).toBeTruthy();
    expect(screen.queryByLabelText("Which account do you want to reconcile?")).toBeNull();
    expect(text("statement-ending")).toContain("71,966.00");
    expect(text("beginning")).toContain("84,066.00");
    expect(text("difference")).toContain("(12,100.00)");
    expect(screen.getAllByRole("button", { name: /^Tick \d/ })).toHaveLength(3);
  });

  it("a tick calls /ticks with the line id and the header shows the reply's figures, not a browser sum", async () => {
    const user = userEvent.setup();
    // Deliberately not what the browser would work out (-354.00 then 0.00): proves the figures come from the reply.
    tickReplies = [
      mkDetail({ candidates: [{ ...L1, ticked: true }, L2, L3], clearedInPaise: 1000000, clearedBalancePaise: 9406600, differencePaise: -35400 }),
      mkDetail({ candidates: [{ ...L1, ticked: true }, { ...L2, ticked: true }, L3], clearedInPaise: 1000000, clearedOutPaise: 118000, clearedBalancePaise: 7196600, differencePaise: 0 }),
    ];
    setup("/banking/HDFC/reconcile");
    const tick1 = await screen.findByRole("button", { name: "Tick 15/10/25 Payment for invoice INV-001 ₹10,000.00" });
    expect(tick1.getAttribute("aria-pressed")).toBe("false");
    await user.click(tick1);
    await waitFor(() => expect(text("difference")).toContain("(354.00)"));
    expect(posted("/reconciliations/r2/ticks")[0]?.body).toEqual({ journalLineIds: [1], ticked: true });
    expect(text("in-count")).toBe("1");
    expect(text("out-count")).toBe("0");
    expect(text("cleared-balance")).toContain("94,066.00");
    expect((screen.getByRole("button", { name: "Finish" }) as HTMLButtonElement).disabled).toBe(true);

    await user.click(screen.getByRole("button", { name: /^Tick 20\/10\/25 Printing House/ }));
    await waitFor(() => expect(text("difference")).not.toContain("("));
    expect(posted("/reconciliations/r2/ticks")[1]?.body).toEqual({ journalLineIds: [2], ticked: true });
    expect(text("out-count")).toBe("1");
    expect(text("difference")).toContain("0.00");
    expect((screen.getByRole("button", { name: "Finish" }) as HTMLButtonElement).disabled).toBe(false);
  });

  it("filters money out / money in and finds by text", async () => {
    const user = userEvent.setup();
    setup("/banking/HDFC/reconcile");
    await screen.findByRole("button", { name: /^Tick 15\/10\/25/ });
    await user.click(screen.getByRole("button", { name: "Money out" }));
    expect(screen.getAllByRole("button", { name: /^Tick \d/ })).toHaveLength(1);
    await user.click(screen.getByRole("button", { name: "Money in" }));
    expect(screen.getAllByRole("button", { name: /^Tick \d/ })).toHaveLength(2);
    await user.click(screen.getByRole("button", { name: "All" }));
    await user.type(screen.getByLabelText("Find a line"), "printing");
    expect(screen.getAllByRole("button", { name: /^Tick \d/ })).toHaveLength(1);
  });

  it("Finish works at zero, calls /finish and goes to the report", async () => {
    const user = userEvent.setup();
    detail = mkDetail({ differencePaise: 0 });
    setup("/banking/HDFC/reconcile");
    const finish = await screen.findByRole("button", { name: "Finish" });
    expect((finish as HTMLButtonElement).disabled).toBe(false);
    await user.click(finish);
    await waitFor(() => expect(posted("/reconciliations/r2/finish")).toHaveLength(1));
    expect(toast.success).toHaveBeenCalled();
    // Goes to /banking/reconciliations/r2, whose report is not mocked: the report page shows its own error.
    await waitFor(() => expect(calls.some((c) => c.path === "/reconciliations/r2/report")).toBe(true));
  });

  it("a finish refusal shows the 'isn't ₹0.00 yet' dialog with Go back focused and a link to the review queue", async () => {
    const user = userEvent.setup();
    detail = mkDetail({ differencePaise: 0 });
    finishReply = () => json({ error: "The difference is Rs -354.00, not zero, so this reconciliation cannot be finished. Statement Rs 1.00 against cleared Rs 2.00." }, 400);
    setup("/banking/HDFC/reconcile");
    await user.click(await screen.findByRole("button", { name: "Finish" }));
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByText("Your difference isn't ₹0.00 yet")).toBeTruthy();
    expect(within(dialog).getByTestId("finish-refusal").textContent).toContain("The difference is Rs -354.00, not zero");
    const back = within(dialog).getByRole("button", { name: "Go back" });
    await waitFor(() => expect(document.activeElement).toBe(back));
    expect(within(dialog).getByRole("link", { name: "Go to the review queue" }).getAttribute("href")).toBe("/banking/HDFC/review");
    await user.click(back);
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });

  it("Close without saving asks first, then discards", async () => {
    const user = userEvent.setup();
    setup("/banking/HDFC/reconcile");
    await user.click(await screen.findByRole("button", { name: "Close without saving" }));
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByText(/Your ticks and this reconciliation will be thrown away/)).toBeTruthy();
    const back = within(dialog).getByRole("button", { name: "Go back" });
    await waitFor(() => expect(document.activeElement).toBe(back));
    expect(posted("/discard")).toHaveLength(0);
    recList = [FINISHED, UNDONE];
    await user.click(within(dialog).getByRole("button", { name: "Close without saving" }));
    await waitFor(() => expect(posted("/reconciliations/r2/discard")).toHaveLength(1));
    // Back on the setup page.
    expect(await screen.findByText("Which account do you want to reconcile?")).toBeTruthy();
  });

  it("Save for later returns to setup with a Resume button", async () => {
    const user = userEvent.setup();
    setup("/banking/HDFC/reconcile");
    await user.click(await screen.findByRole("button", { name: "Save for later" }));
    expect(toast.success).toHaveBeenCalledWith("Saved. Pick up where you left off any time.");
    await user.click(await screen.findByRole("button", { name: "Resume" }));
    expect(await screen.findByRole("button", { name: "Finish" })).toBeTruthy();
  });

  it("Edit info PATCHes only what changed", async () => {
    const user = userEvent.setup();
    setup("/banking/HDFC/reconcile");
    await user.click(await screen.findByRole("button", { name: "Edit info" }));
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByTestId("edit-beginning").textContent).toContain("84,066.00");
    const ending = within(dialog).getByLabelText(/Statement ending balance/);
    await user.clear(ending);
    await user.type(ending, "50000");
    await user.click(within(dialog).getByRole("button", { name: "Save" }));
    await waitFor(() => expect(calls.filter((c) => c.method === "PATCH")).toHaveLength(1));
    expect(calls.find((c) => c.method === "PATCH")?.body).toEqual({ statementEndingBalancePaise: 5000000 });
    await waitFor(() => expect(text("difference")).toContain("(34,066.00)"));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  });
});

describe("Reconciliation report", () => {
  it("shows the equation, the cleared lines, the uncleared lines and what changed after finishing", async () => {
    setup("/banking/reconciliations/r1");
    await screen.findByRole("heading", { name: "Reconciliation report" });
    expect(text("report-beginning")).toContain("0.00");
    expect(text("report-in")).toContain("90,000.00");
    expect(text("report-out")).toContain("5,934.00");
    expect(text("report-ending")).toContain("84,066.00");
    const cleared = screen.getByRole("table", { name: "Lines cleared in this reconciliation" });
    expect(within(cleared).getByText(/Payment for invoice INV-001/)).toBeTruthy();
    expect(within(cleared).getByText(/Printing House/)).toBeTruthy();
    const uncleared = screen.getByRole("table", { name: "Lines not cleared when this was finished" });
    expect(within(uncleared).getByText(/Cheque 000123 not yet banked/)).toBeTruthy();
    const changed = screen.getByRole("table", { name: "Changes after this reconciliation was finished" });
    expect(within(changed).getByText("Added later")).toBeTruthy();
  });
});
