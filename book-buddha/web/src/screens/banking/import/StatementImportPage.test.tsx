// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createMemoryRouter, RouterProvider } from "react-router";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { BusinessProvider } from "../../../app/BusinessSwitcher.js";
import { StatementImportPage } from "./StatementImportPage.js";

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
let committed: boolean;
let refuseInspect: string | undefined;
let refuseCommit: string | undefined;

const json = (body: unknown, status = 200): Response => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

// The October HDFC statement, as the server's own figures (paise).
const INSPECTION = {
  format: "CSV", encoding: "UTF-8", delimiter: ",",
  headers: ["Date", "Narration", "Chq./Ref.No.", "Value Dt", "Withdrawal Amt.", "Deposit Amt.", "Closing Balance"],
  rowCount: 4,
  sampleRows: [
    { rowNumber: 2, cells: ["03/10/25", "CASH DEPOSIT-PROJECT", "", "03/10/25", "", "12,000.00", "62,000.00"] },
    { rowNumber: 3, cells: ["08/10/25", "NEFT CR-ASHA SCHOOL", "UTR8OCT", "08/10/25", "", "23,600.00", "85,600.00"] },
  ],
  suggestedMap: { date: "Date", description: "Narration", reference: "Chq./Ref.No.", withdrawal: "Withdrawal Amt.", deposit: "Deposit Amt.", balance: "Closing Balance" },
};
const OUTCOMES = [
  { rowNumber: 2, txnDate: "2025-10-03", amountPaise: 1200000, description: "CASH DEPOSIT-PROJECT" },
  { rowNumber: 3, txnDate: "2025-10-08", amountPaise: 2360000, description: "NEFT CR-ASHA SCHOOL" },
  { rowNumber: 4, txnDate: "2025-10-20", amountPaise: -118000, description: "UPI-PRINTING HOUSE" },
  { rowNumber: 5, txnDate: "2025-10-31", amountPaise: -35400, description: "CHGS INCL GST" },
];
const run = (mode: string, again: boolean) => ({
  mode, rowsInFile: 4, added: again ? 0 : 4, duplicates: again ? 4 : 0, failed: 0,
  outcomes: OUTCOMES.map((o) => ({ ...o, status: again ? "DUPLICATE" : "ADDED", ...(again ? { message: "Already imported." } : {}) })),
  totalInPaise: again ? 0 : 3560000, totalOutPaise: again ? 0 : 153400, order: "OLDEST_FIRST", balanceBreaks: [], importId: mode === "COMMIT" ? "imp1" : null,
});

beforeEach(() => {
  localStorage.clear();
  localStorage.setItem("bb.businessId", "b1");
  calls = [];
  committed = false;
  refuseInspect = undefined;
  refuseCommit = undefined;
  vi.stubGlobal("fetch", vi.fn(async (input: string, init?: RequestInit) => {
    const url = new URL(input, "http://x");
    const path = url.pathname.replace(/^\/api/, "");
    const method = init?.method ?? "GET";
    const body = init?.body === undefined ? undefined : (JSON.parse(String(init.body)) as Record<string, unknown>);
    calls.push({ method, path: path + url.search, body });
    if (method === "GET") {
      if (path === "/companies") return json([{ id: "co1", name: "Lotus Books", accountingBasis: "ACCRUAL" }]);
      if (path === "/businesses") return json([{ id: "b1", companyId: "co1", name: "Book Fair" }]);
      if (path === "/bank-accounts") return json({ bankAccounts: [{ code: "HDFC", name: "HDFC Current", type: "ASSET", active: true }] });
      if (path === "/bank-statements/imports") {
        return json({ imports: committed ? [{ id: "imp1", fileName: "hdfc-oct.csv", rowsInFile: 4, linesAdded: 4, linesSkipped: 0, importedAt: "2025-11-02T10:00:00.000Z" }] : [] });
      }
      return json({}, 404);
    }
    if (path === "/bank-statements/inspect") return refuseInspect === undefined ? json(INSPECTION) : json({ error: refuseInspect }, 400);
    if (path === "/bank-statements/preview") return json(run("PREVIEW", committed));
    if (path === "/bank-statements/commit") {
      if (refuseCommit !== undefined) return json({ error: refuseCommit }, 400);
      const again = committed;
      committed = true;
      return json(run("COMMIT", again));
    }
    return json({}, 404);
  }));
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const CSV = "Date,Narration,Chq./Ref.No.,Value Dt,Withdrawal Amt.,Deposit Amt.,Closing Balance\r\n03/10/25,CASH DEPOSIT-PROJECT,,03/10/25,,\"12,000.00\",\"62,000.00\"";

function setup() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const router = createMemoryRouter(
    [
      { path: "/banking", element: <p>Bank accounts page</p> },
      { path: "/banking/:code/import", element: <StatementImportPage /> },
      { path: "/banking/:code/review", element: <p>Review page</p> },
    ],
    { initialEntries: ["/banking/HDFC/import"] },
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

async function upload(user: ReturnType<typeof userEvent.setup>, name = "hdfc-oct.csv") {
  const input = await screen.findByLabelText("Bank statement file");
  await user.upload(input, new File([CSV], name, { type: "text/csv" }));
}

async function toPreview(user: ReturnType<typeof userEvent.setup>) {
  await upload(user);
  await screen.findByText(/is ready: 4 rows found/);
  await user.click(screen.getByRole("button", { name: "Next" }));
  await screen.findByRole("heading", { name: "Match the columns" });
  await user.click(screen.getByRole("button", { name: "Next" }));
  await screen.findByRole("heading", { name: "Check what will be imported" });
}

describe("StatementImportPage: the October HDFC statement", () => {
  it("offers a keyboard-reachable file button and a real file input", async () => {
    setup();
    const input = (await screen.findByLabelText("Bank statement file")) as HTMLInputElement;
    expect(input.type).toBe("file");
    expect(screen.getByRole("button", { name: "Choose a file" })).toBeTruthy();
    expect(await screen.findByText("Nothing has been imported into this account yet.")).toBeTruthy();
  });

  it("sends the file as base64, previews the server's totals, and imports 4 lines", async () => {
    const router = setup();
    const user = userEvent.setup();
    await toPreview(user);

    const inspectCall = calls.find((c) => c.path === "/bank-statements/inspect");
    expect(inspectCall?.body).toEqual({ fileName: "hdfc-oct.csv", contentBase64: Buffer.from(CSV, "utf8").toString("base64") });
    const previewCall = calls.find((c) => c.path === "/bank-statements/preview");
    expect(previewCall?.body).toMatchObject({
      companyId: "co1", accountCode: "HDFC", businessId: "b1", fileName: "hdfc-oct.csv", dateFormat: "DD/MM/YYYY",
      columnMap: INSPECTION.suggestedMap,
    });

    const totals = screen.getByRole("group", { name: "Totals of the lines to import" });
    expect(within(totals).getByText("35,600.00")).toBeTruthy();
    expect(within(totals).getByText("1,534.00")).toBeTruthy();
    expect(within(totals).getByText("4", { selector: "span" })).toBeTruthy();
    const table = screen.getByRole("table", { name: "The lines in the file" });
    expect(within(table).getAllByRole("row")).toHaveLength(5);
    expect(within(table).getByRole("columnheader", { name: "Money out" })).toBeTruthy();
    expect(within(table).getByRole("columnheader", { name: "Money in" })).toBeTruthy();
    expect(calls.some((c) => c.path === "/bank-statements/commit")).toBe(false);

    await user.click(screen.getByRole("button", { name: "Import 4 lines" }));
    expect(await screen.findByText("4 lines added, 0 already imported.")).toBeTruthy();
    expect(calls.filter((c) => c.path === "/bank-statements/commit")).toHaveLength(1);
    const link = screen.getByRole("link", { name: "Review them" });
    await user.click(link);
    expect(router.state.location.pathname).toBe("/banking/HDFC/review");
  });

  it("importing the same file again shows 0 to add and 4 already imported, and offers no Import", async () => {
    setup();
    const user = userEvent.setup();
    await toPreview(user);
    await user.click(screen.getByRole("button", { name: "Import 4 lines" }));
    await screen.findByText("4 lines added, 0 already imported.");
    cleanup();

    setup();
    await toPreview(user);
    expect(screen.getByText("There is nothing new in this file: every line is already imported.")).toBeTruthy();
    expect(screen.getAllByText("Already imported").length).toBeGreaterThanOrEqual(5);
    expect((screen.getByRole("button", { name: "Import" }) as HTMLButtonElement).disabled).toBe(true);
    // the earlier import is listed on the first step
    await user.click(screen.getByRole("button", { name: "Back" }));
    await user.click(screen.getByRole("button", { name: "Back" }));
    expect(await screen.findByText("hdfc-oct.csv", { selector: "td" })).toBeTruthy();
  });

  it("Cancel before Import sends no commit call and leaves for Bank accounts", async () => {
    const router = setup();
    const user = userEvent.setup();
    await toPreview(user);
    await user.click(screen.getByRole("button", { name: "Cancel" }));
    expect(router.state.location.pathname).toBe("/banking");
    expect(calls.some((c) => c.path === "/bank-statements/commit")).toBe(false);
  });

  it("shows the server's refusal of a commit in words, and stays on the check step", async () => {
    refuseCommit = "HDFC Current is a cash account; only a bank account has a statement.";
    setup();
    const user = userEvent.setup();
    await toPreview(user);
    await user.click(screen.getByRole("button", { name: "Import 4 lines" }));
    expect((await screen.findByRole("alert")).textContent).toBe(refuseCommit);
    expect(screen.getByRole("heading", { name: "Check what will be imported" })).toBeTruthy();
  });

  it("shows the server's refusal of an unreadable file", async () => {
    refuseInspect = "bad.csv: The file is empty.";
    setup();
    const user = userEvent.setup();
    await upload(user, "bad.csv");
    expect((await screen.findByRole("alert")).textContent).toBe(refuseInspect);
    expect((screen.getByRole("button", { name: "Next" }) as HTMLButtonElement).disabled).toBe(true);
  });

  it("refuses a file of the wrong kind before sending anything", async () => {
    setup();
    const user = userEvent.setup({ applyAccept: false });
    await upload(user, "photo.png");
    expect((await screen.findByRole("alert")).textContent).toContain("can't be read");
    await waitFor(() => expect(calls.some((c) => c.path === "/bank-statements/inspect")).toBe(false));
  });
});
