// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createMemoryRouter, RouterProvider } from "react-router";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { BusinessProvider } from "../../../app/BusinessSwitcher.js";
import { BankReviewPage } from "./BankReviewPage.js";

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
let addPreview: () => Response;
let lineData: Record<string, unknown[]>;

const json = (body: unknown, status = 200): Response => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

const line = (id: string, description: string, amountPaise: number, over: Record<string, unknown> = {}) => ({
  id, companyId: "co1", accountCode: "HDFC", txnDate: "2025-10-20", description, reference: null, amountPaise,
  businessId: "b1", projectId: null, status: "FOR_REVIEW", ...over,
});
const WILL_POST = [{ description: "Payment voucher", entryDate: "2025-10-20", lines: [
  { account: "PRINTING", accountName: "Printing", debitPaise: 118000, creditPaise: 0 },
  { account: "HDFC", accountName: "HDFC Current", debitPaise: 0, creditPaise: 118000 },
] }];

const L1 = { line: line("l1", "UPI-PRINTING HOUSE", -118000), links: [], suggestion: { ruleId: "r1", ruleName: "UPI", action: "ADD", accountCode: "PRINTING", businessId: null, projectId: null, partyName: "Printing House", memo: null } };
const L2 = { line: line("l2", "NEFT CR-ASHA SCHOOL", 2360000, { txnDate: "2025-10-08" }), links: [], suggestion: null };
const L3 = { line: line("l3", "CHGS INCL GST", -35400, { businessId: null }), links: [], suggestion: null };
const L4 = { line: line("l4", "CASH DEPOSIT-PROJECT", 1200000, { status: "ADDED" }), links: [{ lineId: "l4", journalLineId: 5, journalEntryId: "je5", linkKind: "VOUCHER", documentId: "v1", postedByFeed: true }], suggestion: null };
const L5 = { line: line("l5", "OLD CHEQUE", -5000, { status: "MATCHED" }), links: [{ lineId: "l5", journalLineId: 6, journalEntryId: "je6", linkKind: "EXISTING", documentId: null, postedByFeed: false }], suggestion: null };
const L6 = { line: line("l6", "DUPLICATE ROW", -100, { status: "EXCLUDED" }), links: [], suggestion: null };

beforeEach(() => {
  localStorage.clear();
  localStorage.setItem("bb.businessId", "b1");
  vi.clearAllMocks();
  calls = [];
  addPreview = () => json({ confirmed: false, willPost: WILL_POST, balanced: true, bankAmountPaise: 118000, allocatedPaise: 118000, differencePaise: 0 });
  lineData = { FOR_REVIEW: [L1, L2, L3], ADDED: [L4], MATCHED: [L5], TRANSFERRED: [], EXCLUDED: [L6] };
  vi.stubGlobal("fetch", vi.fn(async (input: string, init?: RequestInit) => {
    const url = new URL(input, "http://x");
    const path = url.pathname.replace(/^\/api/, "");
    const method = init?.method ?? "GET";
    const body = init?.body === undefined ? undefined : (JSON.parse(String(init.body)) as Record<string, unknown>);
    calls.push({ method, path: path + url.search, body });
    if (method === "GET") {
      if (path === "/companies") return json([{ id: "co1", name: "Lotus Books", accountingBasis: "ACCRUAL" }]);
      if (path === "/businesses") return json([{ id: "b1", companyId: "co1", name: "Book Fair" }, { id: "b2", companyId: "co1", name: "Stationery" }]);
      if (path === "/bank-accounts") return json({ bankAccounts: [
        { code: "HDFC", name: "HDFC Current", type: "ASSET", active: true, isSystem: false, balancePaise: 0 },
        { code: "SBI", name: "SBI Savings", type: "ASSET", active: true, isSystem: false, balancePaise: 0 },
      ] });
      if (path === "/accounts") return json([
        { code: "PRINTING", name: "Printing", type: "EXPENSE", role: null, active: true },
        { code: "GST_IN", name: "GST on purchases", type: "ASSET", role: null, active: true },
        { code: "CHARGES", name: "Bank charges", type: "EXPENSE", role: null, active: true },
        { code: "CASH", name: "Cash in hand", type: "ASSET", role: "CASH", active: true },
        { code: "HDFC", name: "HDFC Current", type: "ASSET", role: "BANK", active: true },
        { code: "RECEIVABLES", name: "Customers owe you", type: "ASSET", role: "RECEIVABLES", active: true },
      ]);
      if (path === "/bank-feed/lines") return json({ lines: lineData[url.searchParams.get("status") ?? "FOR_REVIEW"] ?? [] });
      if (path === "/bank-feed/lines/l2/matches") {
        return json({
          documents: [{ kind: "INVOICE", id: "inv1", number: "INV-001", partyName: "Asha School", date: "2025-09-30", businessId: "b1", businessName: "Book Fair", outstandingPaise: 2360000 }],
          postedLines: [{ journalLineId: 77, journalEntryId: "je77", entryDate: "2025-10-08", description: "Receipt RV-004", sourceType: "RECEIPT", businessId: "b1", amountPaise: 2360000 }],
        });
      }
      if (path === "/vouchers") return json([{ id: "v1", number: "RV-001" }]);
      return json({}, 404);
    }
    if (path.endsWith("/add")) {
      return body?.["confirm"] === true ? json({ confirmed: true, line: L1.line, links: [] }) : addPreview();
    }
    if (path.endsWith("/match") || path.endsWith("/transfer")) {
      if (body?.["journalLineIds"] !== undefined || body?.["confirm"] === true) return json({ confirmed: true, line: L2.line, links: [] });
      return json({ confirmed: false, willPost: WILL_POST, balanced: true });
    }
    if (path.endsWith("/exclude")) return json({ confirmed: true, line: L1.line });
    if (path.endsWith("/undo")) {
      return body?.["confirm"] === true ? json({ confirmed: true, line: L4.line, links: [] }) : json({ confirmed: false, willPost: [{ description: "Reversal of RV-001", entryDate: "2025-10-20", lines: [{ account: "HDFC", accountName: "HDFC Current", debitPaise: 0, creditPaise: 1200000 }] }] });
    }
    if (method === "PATCH") return json({ line: L3.line });
    return json({}, 404);
  }));
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function setup() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const router = createMemoryRouter(
    [
      { path: "/banking", element: <p>Bank accounts page</p> },
      { path: "/banking/rules", element: <p>Rules page</p> },
      { path: "/banking/:code/review", element: <BankReviewPage /> },
    ],
    { initialEntries: ["/banking/HDFC/review"] },
  );
  render(
    <QueryClientProvider client={client}>
      <BusinessProvider>
        <RouterProvider router={router} />
      </BusinessProvider>
    </QueryClientProvider>,
  );
}

const sent = (suffix: string): Call[] => calls.filter((c) => c.method === "POST" && c.path.endsWith(suffix));

/** The panel opens when the row is clicked (its bank text); the row's own button now decides the line. */
async function openRow(user: ReturnType<typeof userEvent.setup>, description: string) {
  await user.click(await screen.findByRole("button", { name: description }));
  return await screen.findByRole("region", { name: /^Review: / });
}

describe("BankReviewPage", () => {
  it("loads the right status for each tab and counts the lines to review", async () => {
    const user = userEvent.setup();
    setup();
    expect(await screen.findByRole("tab", { name: "Pending (3)" })).toBeTruthy();
    expect(calls.some((c) => c.path.includes("status=FOR_REVIEW"))).toBe(true);
    await user.click(screen.getByRole("tab", { name: "Posted" }));
    await screen.findByRole("button", { name: "Undo CASH DEPOSIT-PROJECT" });
    for (const s of ["ADDED", "MATCHED", "TRANSFERRED"]) expect(calls.some((c) => c.path.includes(`status=${s}`))).toBe(true);
    expect(await screen.findByRole("link", { name: "Voucher RV-001" })).toBeTruthy();
    await user.click(screen.getByRole("tab", { name: "Excluded" }));
    await screen.findByRole("button", { name: "Restore DUPLICATE ROW" });
    expect(calls.some((c) => c.path.includes("status=EXCLUDED"))).toBe(true);
  });

  it("lists money out and money in in two columns, without minus signs, and filters by text", async () => {
    const user = userEvent.setup();
    setup();
    const row = (await screen.findByText("UPI-PRINTING HOUSE")).closest("tr") as HTMLElement;
    const cells = within(row).getAllByRole("cell");
    expect(cells[4]?.textContent).toBe("1,180.00");
    expect(cells[5]?.textContent).toBe("");
    expect(screen.queryByText(/-1,180/)).toBeNull();
    await user.type(screen.getByRole("textbox", { name: "Find a bank line" }), "asha");
    expect(screen.queryByText("UPI-PRINTING HOUSE")).toBeNull();
    expect(screen.getByText("NEFT CR-ASHA SCHOOL")).toBeTruthy();
  });

  it("opens a panel under the row, and Esc closes it and returns focus to the row's button", async () => {
    const user = userEvent.setup();
    setup();
    const panel = await openRow(user, "UPI-PRINTING HOUSE");
    expect(panel.closest("tr")?.previousElementSibling?.textContent).toContain("UPI-PRINTING HOUSE");
    expect(within(panel).getByRole("tab", { name: "Categorise" })).toBeTruthy();
    await waitFor(() => expect(panel.contains(document.activeElement)).toBe(true));
    await user.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("region", { name: /^Review: / })).toBeNull());
    await waitFor(() => expect(document.activeElement?.id).toBe("line-verb-l1"));
  });

  it("Categorise then Post: previews with confirm false, shows what will post, then sends confirm true with one split for the full amount", async () => {
    const user = userEvent.setup();
    setup();
    const panel = await openRow(user, "UPI-PRINTING HOUSE");
    expect((within(panel).getByLabelText("Account (category)") as HTMLSelectElement).value).toBe("PRINTING");
    expect(screen.queryByRole("option", { name: "HDFC Current" })).toBeNull();
    expect(screen.queryByRole("option", { name: "Cash in hand" })).toBeNull();
    await user.click(within(panel).getByRole("button", { name: "Post" }));
    const dialog = await screen.findByRole("dialog", { name: "Post this line?" });
    expect(within(dialog).getByText(/Payment voucher/)).toBeTruthy();
    expect(sent("/add")).toHaveLength(1);
    expect(sent("/add")[0]?.body).toMatchObject({ confirm: false, splits: [{ accountCode: "PRINTING", amountPaise: 118000 }], partyName: "Printing House" });
    await user.click(within(dialog).getByRole("button", { name: "Post" }));
    await waitFor(() => expect(sent("/add")).toHaveLength(2));
    expect(sent("/add")[1]?.body).toEqual({ confirm: true, splits: [{ accountCode: "PRINTING", amountPaise: 118000 }], partyName: "Printing House" });
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Line posted"));
  });

  it("shows the server's refusal in words next to the panel", async () => {
    const user = userEvent.setup();
    addPreview = () => json({ error: "Choose a business for this line first.", code: "VALIDATION" }, 400);
    setup();
    const panel = await openRow(user, "CHGS INCL GST");
    await user.selectOptions(within(panel).getByLabelText("Account (category)"), "CHARGES");
    await user.click(within(panel).getByRole("button", { name: "Post" }));
    expect((await within(panel).findByRole("alert")).textContent).toBe("Choose a business for this line first.");
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("asks the back-dated question and sends confirmBackdatedMonth true on the final call", async () => {
    const user = userEvent.setup();
    addPreview = () => json({ confirmed: false, willPost: WILL_POST, backdated: true, message: "This bank line is dated 20 October 2025, in a month that has already passed. If that is what you want, confirm and post it again." });
    setup();
    const panel = await openRow(user, "UPI-PRINTING HOUSE");
    await user.click(within(panel).getByRole("button", { name: "Post" }));
    const dialog = await screen.findByRole("dialog", { name: "Post this line?" });
    expect(within(dialog).getByTestId("backdated-question").textContent).toContain("in a month that has already passed");
    await user.click(within(dialog).getByRole("button", { name: "Post anyway" }));
    await waitFor(() => expect(sent("/add")).toHaveLength(2));
    expect(sent("/add")[1]?.body).toMatchObject({ confirm: true, confirmBackdatedMonth: true });
  });

  it("Split shows the server's figures (never its own sum) and keeps Post off until the server says balanced", async () => {
    const user = userEvent.setup();
    // Not the sum of what is typed: the screen must show these.
    addPreview = () => json({ confirmed: false, willPost: [], message: "The splits add up to Rs 1,000.00 but the bank line is Rs 1,180.00.", balanced: false, bankAmountPaise: 118000, allocatedPaise: 100000, differencePaise: 18000 });
    setup();
    const panel = await openRow(user, "UPI-PRINTING HOUSE");
    await user.click(within(panel).getByRole("button", { name: "Split…" }));
    const dialog = await screen.findByRole("dialog", { name: "Split this bank line" });
    await user.type(within(dialog).getByLabelText("Amount for line 1"), "600");
    await waitFor(() => expect(within(dialog).getByTestId("so-far").textContent).toBe("₹ 1,000.00"), { timeout: 2000 });
    expect(within(dialog).getByTestId("difference").textContent).toBe("₹ 180.00");
    expect(within(dialog).getByTestId("difference-words").textContent).toBe("left to split");
    expect((within(dialog).getByRole("button", { name: "Post" }) as HTMLButtonElement).disabled).toBe(true);

    addPreview = () => json({ confirmed: false, willPost: WILL_POST, balanced: true, bankAmountPaise: 118000, allocatedPaise: 118000, differencePaise: 0 });
    await user.selectOptions(within(dialog).getAllByLabelText("Account")[1] as HTMLElement, "CHARGES");
    await user.type(within(dialog).getByLabelText("Amount for line 2"), "180");
    await waitFor(() => expect(within(dialog).getByTestId("difference").textContent).toBe("₹ 0.00"), { timeout: 2000 });
    await waitFor(() => expect((within(dialog).getByRole("button", { name: "Post" }) as HTMLButtonElement).disabled).toBe(false));
    const lastPreview = sent("/add").at(-1)?.body as { confirm: boolean; splits: unknown[] };
    expect(lastPreview.confirm).toBe(false);
    expect(lastPreview.splits).toHaveLength(2);
  });

  it("Split with 'too much' shows the amount in the warning words", async () => {
    const user = userEvent.setup();
    addPreview = () => json({ confirmed: false, willPost: [], message: "too much", balanced: false, bankAmountPaise: 118000, allocatedPaise: 130000, differencePaise: -12000 });
    setup();
    const panel = await openRow(user, "UPI-PRINTING HOUSE");
    await user.click(within(panel).getByRole("button", { name: "Split…" }));
    const dialog = await screen.findByRole("dialog", { name: "Split this bank line" });
    await user.type(within(dialog).getByLabelText("Amount for line 1"), "1300");
    await waitFor(() => expect(within(dialog).getByTestId("difference-words").textContent).toBe("too much"), { timeout: 2000 });
    expect(within(dialog).getByTestId("difference").textContent).toBe("₹ 120.00");
  });

  it("Match: an invoice for exactly the line amount is matched through documents (preview, confirm, post)", async () => {
    const user = userEvent.setup();
    setup();
    const panel = await openRow(user, "NEFT CR-ASHA SCHOOL");
    await user.click(within(panel).getByRole("tab", { name: "Match" }));
    expect(await within(panel).findByText(/exactly this bank amount/)).toBeTruthy();
    expect((within(panel).getByRole("button", { name: "Match" }) as HTMLButtonElement).disabled).toBe(true);
    await user.click(within(panel).getByRole("radio", { name: /Invoice INV-001/ }));
    await user.click(within(panel).getByRole("button", { name: "Match" }));
    const dialog = await screen.findByRole("dialog", { name: "Match this bank line?" });
    expect(sent("/match")[0]?.body).toEqual({ documents: [{ kind: "INVOICE", id: "inv1", amountPaise: 2360000 }], confirm: false });
    await user.click(within(dialog).getByRole("button", { name: "Match" }));
    await waitFor(() => expect(sent("/match")).toHaveLength(2));
    expect(sent("/match")[1]?.body).toEqual({ documents: [{ kind: "INVOICE", id: "inv1", amountPaise: 2360000 }], confirm: true });
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Line matched"));
  });

  it("Match: an entry already in the books asks first, then sends journalLineIds", async () => {
    const user = userEvent.setup();
    setup();
    const panel = await openRow(user, "NEFT CR-ASHA SCHOOL");
    await user.click(within(panel).getByRole("tab", { name: "Match" }));
    await user.click(await within(panel).findByRole("radio", { name: /Already in your books/ }));
    await user.click(within(panel).getByRole("button", { name: "Match" }));
    const dialog = await screen.findByRole("dialog", { name: "Link to the entry already in your books?" });
    expect(sent("/match")).toHaveLength(0);
    await user.click(within(dialog).getByRole("button", { name: "Link and match" }));
    await waitFor(() => expect(sent("/match")).toHaveLength(1));
    expect(sent("/match")[0]?.body).toMatchObject({ journalLineIds: [77] });
  });

  it("Find other matches shows the server's difference and enables Match only when balanced", async () => {
    const user = userEvent.setup();
    let balanced = false;
    const base = globalThis.fetch;
    vi.stubGlobal("fetch", vi.fn(async (input: string, init?: RequestInit) => {
      if (String(input).endsWith("/l2/match") && init?.method === "POST" && JSON.parse(String(init.body)).confirm === false) {
        calls.push({ method: "POST", path: "/bank-feed/lines/l2/match", body: JSON.parse(String(init.body)) });
        return balanced
          ? json({ confirmed: false, willPost: WILL_POST, balanced: true, bankAmountPaise: 2360000, allocatedPaise: 2360000, differencePaise: 0 })
          : json({ confirmed: false, willPost: [], message: "The documents add up to less.", balanced: false, bankAmountPaise: 2360000, allocatedPaise: 1000000, differencePaise: 1360000 });
      }
      return base(input, init);
    }));
    setup();
    const panel = await openRow(user, "NEFT CR-ASHA SCHOOL");
    await user.click(within(panel).getByRole("tab", { name: "Match" }));
    await within(panel).findByRole("radio", { name: /Invoice INV-001/ });
    await user.click(within(panel).getByRole("button", { name: "Find other matches…" }));
    const dialog = await screen.findByRole("dialog", { name: "Find other matches" });
    await user.click(within(dialog).getByRole("checkbox", { name: /INV-001/ }));
    await waitFor(() => expect(within(dialog).getByTestId("difference").textContent).toBe("₹ 13,600.00"), { timeout: 2000 });
    expect(within(dialog).getByTestId("difference-words").textContent).toBe("left to match");
    expect((within(dialog).getByRole("button", { name: "Match" }) as HTMLButtonElement).disabled).toBe(true);
    balanced = true;
    const amount = within(dialog).getByLabelText("Amount to match to INV-001");
    await user.clear(amount);
    await user.type(amount, "23,500"); // a new amount, so the server is asked again
    await waitFor(() => expect((within(dialog).getByRole("button", { name: "Match" }) as HTMLButtonElement).disabled).toBe(false), { timeout: 2000 });
    expect(within(dialog).getByTestId("difference").textContent).toBe("₹ 0.00");
  });

  it("Transfer previews, confirms and posts to the other money account", async () => {
    const user = userEvent.setup();
    setup();
    const panel = await openRow(user, "NEFT CR-ASHA SCHOOL");
    await user.click(within(panel).getByRole("tab", { name: "Transfer" }));
    const select = within(panel).getByLabelText("Moved from") as HTMLSelectElement;
    expect([...select.options].map((o) => o.text)).toEqual(["Choose an account", "SBI Savings", "Cash in hand"]);
    await user.selectOptions(select, "SBI");
    await user.click(within(panel).getByRole("button", { name: "Transfer" }));
    const dialog = await screen.findByRole("dialog", { name: "Record this transfer?" });
    expect(sent("/transfer")[0]?.body).toEqual({ otherAccountCode: "SBI", confirm: false });
    await user.click(within(dialog).getByRole("button", { name: "Transfer" }));
    await waitFor(() => expect(sent("/transfer")).toHaveLength(2));
    expect(sent("/transfer")[1]?.body).toEqual({ otherAccountCode: "SBI", confirm: true });
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Transfer posted"));
  });

  it("Exclude asks once, sends the reason and tells the person", async () => {
    const user = userEvent.setup();
    setup();
    const panel = await openRow(user, "UPI-PRINTING HOUSE");
    await user.click(within(panel).getByRole("button", { name: "Exclude" }));
    const dialog = await screen.findByRole("dialog", { name: "Leave this line out?" });
    await user.type(within(dialog).getByLabelText("Reason (optional)"), "duplicate");
    await user.click(within(dialog).getByRole("button", { name: "Exclude line" }));
    await waitFor(() => expect(sent("/exclude")).toHaveLength(1));
    expect(sent("/exclude")[0]?.body).toEqual({ reason: "duplicate" });
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Line excluded"));
  });

  it("Undo on a posted line says what it does, then cancels with confirm true", async () => {
    const user = userEvent.setup();
    setup();
    await user.click(await screen.findByRole("tab", { name: /Posted/ }));
    await user.click(await screen.findByRole("button", { name: "Undo CASH DEPOSIT-PROJECT" }));
    const dialog = await screen.findByRole("dialog", { name: "Undo this line?" });
    expect(within(dialog).getByText(/This cancels Voucher RV-001 by posting a reversal\. The line goes back to Pending\./)).toBeTruthy();
    await waitFor(() => expect(within(dialog).getByText(/Reversal of RV-001/)).toBeTruthy());
    expect(sent("/undo")[0]?.body).toMatchObject({ confirm: false });
    await user.click(within(dialog).getByRole("button", { name: "Undo line" }));
    await waitFor(() => expect(sent("/undo")).toHaveLength(2));
    expect(sent("/undo")[1]?.body).toMatchObject({ confirm: true });
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Line back in Pending"));
  });

  it("Restore on an excluded line asks first and then sends undo", async () => {
    const user = userEvent.setup();
    setup();
    await user.click(await screen.findByRole("tab", { name: /Excluded/ }));
    await user.click(await screen.findByRole("button", { name: "Restore DUPLICATE ROW" }));
    const dialog = await screen.findByRole("dialog", { name: "Restore this line?" });
    expect(sent("/undo")).toHaveLength(0);
    await user.click(within(dialog).getByRole("button", { name: "Restore line" }));
    await waitFor(() => expect(sent("/undo")).toHaveLength(1));
    expect(sent("/undo")[0]?.body).toEqual({ confirm: true });
  });

  it("says what will arrive when Pending is empty, with a link to the import", async () => {
    lineData = { ...lineData, FOR_REVIEW: [] };
    setup();
    expect(await screen.findByText("Nothing pending. Import a statement to bring lines in.")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Import a statement" }).getAttribute("href")).toBe("/banking/HDFC/import");
  });
});
