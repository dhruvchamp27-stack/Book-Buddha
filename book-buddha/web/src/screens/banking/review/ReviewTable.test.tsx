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
let pending: unknown[];
let summaries: unknown[];
let needBackdatedConfirm: boolean;
let batchBackdated: boolean;
let batchRefusal: string | null;

const json = (body: unknown, status = 200): Response => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
const line = (id: string, description: string, amountPaise: number, over: Record<string, unknown> = {}) => ({
  id, companyId: "co1", accountCode: "HDFC", txnDate: "2026-12-05", description, reference: null, amountPaise,
  businessId: "b1", projectId: null, status: "FOR_REVIEW", ...over,
});
const entry = (l: ReturnType<typeof line>, suggestion: unknown = null) => ({ line: l, links: [], suggestion });
const rule = (over: Record<string, unknown>) => ({ ruleId: "r1", ruleName: "My rule", action: "ADD", accountCode: "PRINTING", businessId: null, projectId: null, partyName: null, memo: null, ...over });
const INV = { kind: "INVOICE", id: "inv1", number: "INV-001", partyName: "Raman Books", date: "2026-11-30", businessId: "b1", businessName: "Book Fair", outstandingPaise: 2360000 };

const NEFT = entry(line("n1", "NEFT CR-RAMAN BOOKS", 2360000));
const CHGS = entry(line("c1", "CHGS INCL GST", -35400));
const UPI = entry(line("u1", "UPI-PRINTING HOUSE", -118000), rule({ ruleName: "UPI printing", partyName: "Printing House" }));
const NOBIZ = entry(line("b0", "NO BUSINESS LINE", -5000, { businessId: null }));
const TWICE = entry(line("t2", "TWO INVOICES SAME", 100000));
const TOSBI = entry(line("s1", "TO SBI SAVINGS", -200000), rule({ ruleName: "To SBI", action: "TRANSFER", accountCode: "SBI" }));

beforeEach(() => {
  localStorage.clear();
  localStorage.setItem("bb.businessId", "b1");
  vi.clearAllMocks();
  calls = [];
  pending = [NEFT, CHGS, UPI];
  summaries = [
    { lineId: "n1", exactCount: 1, best: { kind: "DOCUMENT", document: INV } },
    { lineId: "c1", exactCount: 0, best: null },
    { lineId: "u1", exactCount: 0, best: null },
  ];
  needBackdatedConfirm = false;
  batchBackdated = false;
  batchRefusal = null;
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
        { code: "CHARGES", name: "Bank charges", type: "EXPENSE", role: null, active: true },
        { code: "SALES", name: "Sales", type: "INCOME", role: null, active: true },
        { code: "CAPITAL", name: "Capital", type: "EQUITY", role: null, active: true },
        { code: "HDFC", name: "HDFC Current", type: "ASSET", role: "BANK", active: true },
      ]);
      if (path === "/customers") return json([{ id: "cu1", name: "Raman Books", active: true }]);
      if (path === "/suppliers") return json([{ id: "su1", name: "Printing House", active: true }]);
      if (path === "/bank-feed/match-summary") return json({ lines: summaries });
      if (path === "/bank-feed/lines") return json({ lines: url.searchParams.get("status") === "FOR_REVIEW" ? pending : [] });
      return json({}, 404);
    }
    if (path === "/bank-feed/batch") {
      const items = (body?.["items"] ?? []) as { lineId: string; kind: string }[];
      if (batchRefusal !== null) return json({ error: batchRefusal, code: "VALIDATION" }, 400);
      if (body?.["confirm"] !== true) return json({ confirmed: false, results: items.map((i) => ({ lineId: i.lineId, willPost: [], ...(batchBackdated ? { backdated: true, message: "Back-dated: earlier month." } : {}) })) });
      const ids = items.map((i) => i.lineId);
      pending = pending.filter((e) => !ids.includes((e as { line: { id: string } }).line.id));
      return json({ confirmed: true, lineIds: ids });
    }
    const id = path.split("/")[3] ?? "";
    if (path.endsWith("/undo")) return json({ confirmed: true, line: line(id, "x", 0), links: [] });
    if (path.endsWith("/add") || path.endsWith("/match") || path.endsWith("/transfer")) {
      if (needBackdatedConfirm && body?.["confirmBackdatedMonth"] !== true) {
        return json({ error: "Dated in an earlier month.", code: "CONFIRMATION_REQUIRED", details: { needs: ["BACKDATED_MONTH"] } }, 400);
      }
      pending = pending.filter((e) => (e as { line: { id: string } }).line.id !== id);
      return json({ confirmed: true, line: line(id, "x", 0), links: [] });
    }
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
const rowOf = async (description: string): Promise<HTMLElement> => (await screen.findByRole("button", { name: description })).closest("tr") as HTMLElement;
const posting = (): Call[] => calls.filter((c) => c.method === "POST");

describe("ReviewTable (Pending tab)", () => {
  it("shows the columns in order: tick, Date, Bank text, Payee, Category or match, Money out, Money in, Action", async () => {
    setup();
    await rowOf("CHGS INCL GST");
    const heads = screen.getAllByRole("columnheader").map((h) => h.textContent);
    expect(heads).toEqual(["Select", "Date", "Bank text", "Payee", "Category or match", "Money out", "Money in", "Action"]);
    const cols = [...document.querySelectorAll("col")].map((c) => (c as HTMLElement).style.width);
    expect(cols).toEqual(["36px", "72px", "", "150px", "186px", "100px", "100px", "128px"]);
  });

  it("asks the server once for all match summaries of this account", async () => {
    setup();
    await rowOf("CHGS INCL GST");
    await waitFor(() => expect(calls.some((c) => c.path === "/bank-feed/match-summary?companyId=co1&accountCode=HDFC")).toBe(true));
    expect(calls.filter((c) => c.path.startsWith("/bank-feed/match-summary"))).toHaveLength(1);
  });

  it("reads 'Match · INV-001 · Raman Books' and the Match button posts at once with the best document", async () => {
    const user = userEvent.setup();
    setup();
    const row = await rowOf("NEFT CR-RAMAN BOOKS");
    expect(await within(row).findByText("Match · INV-001 · Raman Books")).toBeTruthy();
    await user.click(within(row).getByRole("button", { name: "Match NEFT CR-RAMAN BOOKS" }));
    await waitFor(() => expect(sent("/match")).toHaveLength(1));
    expect(sent("/match")[0]?.path).toBe("/bank-feed/lines/n1/match");
    expect(sent("/match")[0]?.body).toEqual({ documents: [{ kind: "INVOICE", id: "inv1", amountPaise: 2360000 }], confirm: true });
    expect(posting()).toHaveLength(1); // no preview call, no dialog
    expect(screen.queryByRole("dialog")).toBeNull();
    await waitFor(() => expect(screen.queryByRole("button", { name: "NEFT CR-RAMAN BOOKS" })).toBeNull());
  });

  it("a match against an entry already in the books sends journalLineIds", async () => {
    const user = userEvent.setup();
    summaries = [{ lineId: "n1", exactCount: 1, best: { kind: "POSTED", posted: { journalLineId: 77, journalEntryId: "je77", entryDate: "2026-12-05", description: "Receipt RV-004", sourceType: "RECEIPT", businessId: "b1", amountPaise: 2360000 } } }];
    setup();
    const row = await rowOf("NEFT CR-RAMAN BOOKS");
    await user.click(await within(row).findByRole("button", { name: "Match NEFT CR-RAMAN BOOKS" }));
    await waitFor(() => expect(sent("/match")).toHaveLength(1));
    expect(sent("/match")[0]?.body).toEqual({ journalLineIds: [77], confirm: true });
  });

  it("picking a category enables Post; Post sends confirm true at once with one split of |amount| and the payee, then Undo calls the undo route", async () => {
    const user = userEvent.setup();
    setup();
    const row = await rowOf("CHGS INCL GST");
    const post = within(row).getByRole("button", { name: "Post CHGS INCL GST" }) as HTMLButtonElement;
    expect(post.disabled).toBe(true);
    await user.selectOptions(within(row).getByLabelText("Category for CHGS INCL GST"), "CHARGES");
    await user.type(within(row).getByLabelText("Payee for CHGS INCL GST"), "HDFC Bank");
    expect(post.disabled).toBe(false);
    await user.click(post);
    await waitFor(() => expect(sent("/add")).toHaveLength(1));
    expect(sent("/add")[0]?.path).toBe("/bank-feed/lines/c1/add");
    expect(sent("/add")[0]?.body).toEqual({ splits: [{ accountCode: "CHARGES", amountPaise: 35400 }], partyName: "HDFC Bank", confirm: true });
    expect(screen.queryByRole("dialog")).toBeNull();
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Posted", expect.objectContaining({ duration: 8000 })));
    await waitFor(() => expect(screen.queryByRole("button", { name: "CHGS INCL GST" })).toBeNull());

    const options = toast.success.mock.calls.find((c) => c[0] === "Posted")?.[1] as { action: { label: string; onClick: () => void } };
    expect(options.action.label).toBe("Undo");
    options.action.onClick();
    await waitFor(() => expect(sent("/undo")).toHaveLength(1));
    expect(sent("/undo")[0]?.path).toBe("/bank-feed/lines/c1/undo");
    expect(sent("/undo")[0]?.body).toEqual({ confirm: true, reason: "Undone right after posting" });
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Line back in Pending"));
  });

  it("a rule fills the category and payee, shows 'Rule: name' under it, and the button posts it", async () => {
    const user = userEvent.setup();
    setup();
    const row = await rowOf("UPI-PRINTING HOUSE");
    expect((within(row).getByLabelText("Category for UPI-PRINTING HOUSE") as HTMLSelectElement).value).toBe("PRINTING");
    expect((within(row).getByLabelText("Payee for UPI-PRINTING HOUSE") as HTMLInputElement).value).toBe("Printing House");
    expect(within(row).getByText("Rule: UPI printing")).toBeTruthy();
    await user.click(within(row).getByRole("button", { name: "Post UPI-PRINTING HOUSE" }));
    await waitFor(() => expect(sent("/add")).toHaveLength(1));
    expect(sent("/add")[0]?.body).toEqual({ splits: [{ accountCode: "PRINTING", amountPaise: 118000 }], partyName: "Printing House", confirm: true });
  });

  it("Payee suggests customers, suppliers and earlier payees from rules", async () => {
    setup();
    await rowOf("CHGS INCL GST");
    await waitFor(() => expect([...document.querySelectorAll("#review-payee-names option")].map((o) => (o as HTMLOptionElement).value)).toEqual(["Printing House", "Raman Books"]));
  });

  it("'Categorise instead' switches a matched row to categorise and 'Use match' switches back", async () => {
    const user = userEvent.setup();
    setup();
    const row = await rowOf("NEFT CR-RAMAN BOOKS");
    await user.click(await within(row).findByRole("button", { name: "Categorise instead" }));
    expect(within(row).getByLabelText("Category for NEFT CR-RAMAN BOOKS")).toBeTruthy();
    const post = within(row).getByRole("button", { name: "Post NEFT CR-RAMAN BOOKS" }) as HTMLButtonElement;
    expect(post.disabled).toBe(true);
    await user.click(within(row).getByRole("button", { name: "Use match" }));
    expect(within(row).getByText("Match · INV-001 · Raman Books")).toBeTruthy();
    expect(within(row).getByRole("button", { name: "Match NEFT CR-RAMAN BOOKS" })).toBeTruthy();
  });

  it("a rule's transfer shows 'Transfer' and posts to the rule's account", async () => {
    const user = userEvent.setup();
    pending = [TOSBI];
    summaries = [{ lineId: "s1", exactCount: 0, best: null }];
    setup();
    const row = await rowOf("TO SBI SAVINGS");
    expect(within(row).getByText("Rule: To SBI")).toBeTruthy();
    await user.click(within(row).getByRole("button", { name: "Transfer TO SBI SAVINGS" }));
    await waitFor(() => expect(sent("/transfer")).toHaveLength(1));
    expect(sent("/transfer")[0]?.body).toEqual({ otherAccountCode: "SBI", confirm: true });
  });

  it("a line with no business (two businesses) says Choose business, opens the panel and posts nothing", async () => {
    const user = userEvent.setup();
    pending = [NOBIZ];
    summaries = [{ lineId: "b0", exactCount: 0, best: null }];
    setup();
    const row = await rowOf("NO BUSINESS LINE");
    await user.click(within(row).getByRole("button", { name: "Choose business NO BUSINESS LINE" }));
    expect(await screen.findByRole("region", { name: "Review: NO BUSINESS LINE" })).toBeTruthy();
    expect(posting()).toHaveLength(0);
  });

  it("two exact matches say '2 matches' and open the panel instead of guessing", async () => {
    const user = userEvent.setup();
    pending = [TWICE];
    summaries = [{ lineId: "t2", exactCount: 2, best: { kind: "DOCUMENT", document: INV } }];
    setup();
    const row = await rowOf("TWO INVOICES SAME");
    expect(within(row).getAllByText("2 matches").length).toBeGreaterThan(0);
    await user.click(within(row).getByRole("button", { name: "2 matches TWO INVOICES SAME" }));
    expect(await screen.findByRole("region", { name: "Review: TWO INVOICES SAME" })).toBeTruthy();
    expect(posting()).toHaveLength(0);
  });

  it("clicking the row (not a control) opens the line panel; clicking a control does not", async () => {
    const user = userEvent.setup();
    setup();
    const row = await rowOf("CHGS INCL GST");
    await user.selectOptions(within(row).getByLabelText("Category for CHGS INCL GST"), "CHARGES");
    await user.click(within(row).getByLabelText("Payee for CHGS INCL GST"));
    expect(screen.queryByRole("region", { name: /^Review: / })).toBeNull();
    await user.click(within(row).getByText("05/12/26"));
    expect(await screen.findByRole("region", { name: "Review: CHGS INCL GST" })).toBeTruthy();
    await user.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("region", { name: /^Review: / })).toBeNull());
    await waitFor(() => expect(document.activeElement?.id).toBe("line-verb-c1"));
  });

  it("after posting a row the other rows keep their drafts", async () => {
    const user = userEvent.setup();
    setup();
    const chgs = await rowOf("CHGS INCL GST");
    await user.selectOptions(within(chgs).getByLabelText("Category for CHGS INCL GST"), "CHARGES");
    const upi = await rowOf("UPI-PRINTING HOUSE");
    const payee = within(upi).getByLabelText("Payee for UPI-PRINTING HOUSE");
    await user.clear(payee);
    await user.type(payee, "Other Press");
    await user.click(within(chgs).getByRole("button", { name: "Post CHGS INCL GST" }));
    await waitFor(() => expect(screen.queryByRole("button", { name: "CHGS INCL GST" })).toBeNull());
    expect((screen.getByLabelText("Payee for UPI-PRINTING HOUSE") as HTMLInputElement).value).toBe("Other Press");
    expect(await screen.findByRole("tab", { name: "Pending (2)" })).toBeTruthy();
  });

  it("Tab moves Payee, then Category, then the row's button", async () => {
    const user = userEvent.setup();
    setup();
    const row = await rowOf("CHGS INCL GST");
    await user.click(within(row).getByLabelText("Payee for CHGS INCL GST"));
    await user.tab();
    expect(document.activeElement).toBe(within(row).getByLabelText("Category for CHGS INCL GST"));
    await user.selectOptions(within(row).getByLabelText("Category for CHGS INCL GST"), "CHARGES");
    await user.tab();
    expect(document.activeElement).toBe(within(row).getByRole("button", { name: "Post CHGS INCL GST" }));
  });

  it("a back-dated line still asks first, then posts with confirmBackdatedMonth true", async () => {
    const user = userEvent.setup();
    needBackdatedConfirm = true;
    setup();
    const row = await rowOf("UPI-PRINTING HOUSE");
    await user.click(within(row).getByRole("button", { name: "Post UPI-PRINTING HOUSE" }));
    const dialog = await screen.findByRole("dialog", { name: "Post with this date?" });
    expect(sent("/add")).toHaveLength(1);
    await user.click(within(dialog).getByRole("checkbox"));
    await user.click(within(dialog).getByRole("button", { name: "Post anyway" }));
    await waitFor(() => expect(sent("/add")).toHaveLength(2));
    expect(sent("/add")[1]?.body).toMatchObject({ confirm: true, confirmBackdatedMonth: true });
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Posted", expect.anything()));
  });

  it("'Go back' on the back-dated question posts nothing and keeps the row", async () => {
    const user = userEvent.setup();
    needBackdatedConfirm = true;
    setup();
    const row = await rowOf("UPI-PRINTING HOUSE");
    await user.click(within(row).getByRole("button", { name: "Post UPI-PRINTING HOUSE" }));
    const dialog = await screen.findByRole("dialog", { name: "Post with this date?" });
    await user.click(within(dialog).getByRole("button", { name: "Go back" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(sent("/add")).toHaveLength(1);
    expect(screen.getByRole("button", { name: "UPI-PRINTING HOUSE" })).toBeTruthy();
    expect(toast.success).not.toHaveBeenCalled();
  });

  it("shows the server's refusal under the row and keeps the row", async () => {
    const user = userEvent.setup();
    const base = globalThis.fetch;
    vi.stubGlobal("fetch", vi.fn(async (input: string, init?: RequestInit) => {
      if (String(input).endsWith("/u1/add")) return json({ error: "That account is locked.", code: "VALIDATION" }, 400);
      return base(input, init);
    }));
    setup();
    const row = await rowOf("UPI-PRINTING HOUSE");
    await user.click(within(row).getByRole("button", { name: "Post UPI-PRINTING HOUSE" }));
    expect((await screen.findByRole("alert")).textContent).toBe("That account is locked.");
    expect(screen.getByRole("button", { name: "UPI-PRINTING HOUSE" })).toBeTruthy();
  });

  it("below 1280 px the Payee column is hidden", async () => {
    vi.stubGlobal("matchMedia", (q: string) => ({ matches: false, media: q, addEventListener: () => undefined, removeEventListener: () => undefined }));
    setup();
    await rowOf("CHGS INCL GST");
    expect(screen.queryByRole("columnheader", { name: "Payee" })).toBeNull();
    expect(screen.queryByLabelText("Payee for CHGS INCL GST")).toBeNull();
    expect([...document.querySelectorAll("col")].map((c) => (c as HTMLElement).style.width)).toEqual(["36px", "72px", "", "176px", "100px", "100px", "128px"]);
    vi.unstubAllGlobals();
  });

  it("Bank text is cut short with the full text in its tooltip", async () => {
    setup();
    const button = await screen.findByRole("button", { name: "NEFT CR-RAMAN BOOKS" });
    expect(button.getAttribute("title")).toBe("NEFT CR-RAMAN BOOKS");
    expect(button.className).toContain("truncate");
  });

  it("the subtitle on the Pending tab says the row's button posts and nothing posts by itself", async () => {
    setup();
    await rowOf("CHGS INCL GST");
    expect(screen.getByText("Bank lines from your statements. Pick a category or accept the match, then press the row's button. Nothing posts by itself.")).toBeTruthy();
  });

  it("category choices are grouped by account type: money out lists Expenses first, money in lists Income first", async () => {
    setup();
    const out = within(await rowOf("CHGS INCL GST")).getByLabelText("Category for CHGS INCL GST");
    expect([...out.querySelectorAll("optgroup")].map((g) => g.getAttribute("label"))).toEqual(["Expenses", "Income", "Equity"]);
    expect([...out.querySelectorAll("optgroup")[0]?.querySelectorAll("option") ?? []].map((o) => o.value)).toEqual(["PRINTING", "CHARGES"]);
    expect(out.querySelector('option[value="HDFC"]')).toBeNull(); // blocked accounts stay out
    const inn = within(await rowOf("NEFT CR-RAMAN BOOKS")).queryByLabelText("Category for NEFT CR-RAMAN BOOKS");
    expect(inn).toBeNull(); // matched row shows the match, not the select
    const user = userEvent.setup();
    await user.click(within(await rowOf("NEFT CR-RAMAN BOOKS")).getByRole("button", { name: "Categorise instead" }));
    const moneyIn = within(await rowOf("NEFT CR-RAMAN BOOKS")).getByLabelText("Category for NEFT CR-RAMAN BOOKS");
    expect([...moneyIn.querySelectorAll("optgroup")].map((g) => g.getAttribute("label"))).toEqual(["Income", "Expenses", "Equity"]);
  });

  it("ticking shows the bar with the count, Post selected, Exclude selected and Clear; Clear empties it", async () => {
    const user = userEvent.setup();
    setup();
    await rowOf("CHGS INCL GST");
    expect(screen.queryByRole("region", { name: "Selected lines" })).toBeNull();
    await user.click(screen.getByRole("checkbox", { name: "Select NEFT CR-RAMAN BOOKS" }));
    await user.click(screen.getByRole("checkbox", { name: "Select UPI-PRINTING HOUSE" }));
    const bar = screen.getByRole("region", { name: "Selected lines" });
    expect(bar.textContent).toBe("2 selectedPost selectedExclude selectedClear");
    await user.click(within(bar).getByRole("button", { name: "Clear" }));
    expect(screen.queryByRole("region", { name: "Selected lines" })).toBeNull();
  });

  it("the header tick selects only ready rows; rows that are not ready have a disabled tick that says why", async () => {
    const user = userEvent.setup();
    pending = [NEFT, CHGS, UPI, NOBIZ, TWICE];
    summaries = [
      { lineId: "n1", exactCount: 1, best: { kind: "DOCUMENT", document: INV } },
      { lineId: "c1", exactCount: 0, best: null },
      { lineId: "u1", exactCount: 0, best: null },
      { lineId: "b0", exactCount: 0, best: null },
      { lineId: "t2", exactCount: 2, best: { kind: "DOCUMENT", document: INV } },
    ];
    setup();
    await rowOf("NO BUSINESS LINE");
    for (const [name, why] of [["CHGS INCL GST", "Pick a category first"], ["NO BUSINESS LINE", "Choose a business first"], ["TWO INVOICES SAME", "Pick one of the matches first"]] as const) {
      const tick = screen.getByRole("checkbox", { name: `Select ${name}` }) as HTMLButtonElement;
      expect(tick.disabled).toBe(true);
      expect(tick.getAttribute("title")).toBe(why);
    }
    await user.click(screen.getByRole("checkbox", { name: "Select all ready lines" }));
    expect(screen.getByRole("region", { name: "Selected lines" }).textContent).toContain("2 selected");
    expect(screen.getByRole("checkbox", { name: "Select NEFT CR-RAMAN BOOKS" }).getAttribute("aria-checked")).toBe("true");
    expect(screen.getByRole("checkbox", { name: "Select UPI-PRINTING HOUSE" }).getAttribute("aria-checked")).toBe("true");
    expect(screen.getByRole("checkbox", { name: "Select CHGS INCL GST" }).getAttribute("aria-checked")).toBe("false");
  });

  it("Space on a focused tick box ticks it", async () => {
    const user = userEvent.setup();
    setup();
    await rowOf("CHGS INCL GST");
    screen.getByRole("checkbox", { name: "Select UPI-PRINTING HOUSE" }).focus();
    await user.keyboard(" ");
    expect(screen.getByRole("region", { name: "Selected lines" }).textContent).toContain("1 selected");
  });

  it("a row that stops being ready drops out of the selection", async () => {
    const user = userEvent.setup();
    setup();
    const row = await rowOf("UPI-PRINTING HOUSE");
    await user.click(screen.getByRole("checkbox", { name: "Select UPI-PRINTING HOUSE" }));
    expect(screen.getByRole("region", { name: "Selected lines" })).toBeTruthy();
    await user.selectOptions(within(row).getByLabelText("Category for UPI-PRINTING HOUSE"), "");
    expect(screen.queryByRole("region", { name: "Selected lines" })).toBeNull();
    expect((screen.getByRole("checkbox", { name: "Select UPI-PRINTING HOUSE" }) as HTMLButtonElement).disabled).toBe(true);
  });

  it("Post selected previews, lists each line with what it becomes and the count, then posts all in one confirm call", async () => {
    const user = userEvent.setup();
    setup();
    await rowOf("CHGS INCL GST");
    await user.click(screen.getByRole("checkbox", { name: "Select NEFT CR-RAMAN BOOKS" }));
    await user.click(screen.getByRole("checkbox", { name: "Select UPI-PRINTING HOUSE" }));
    await user.click(screen.getByRole("button", { name: "Post selected" }));
    const dialog = await screen.findByRole("dialog", { name: "Post these lines?" });
    expect(within(dialog).getByText(/^2 lines\./)).toBeTruthy();
    expect(within(dialog).getByText("Match · INV-001 · Raman Books")).toBeTruthy();
    expect(within(dialog).getByText("Printing")).toBeTruthy();
    expect(within(dialog).getByText(/NEFT CR-RAMAN BOOKS/)).toBeTruthy();
    expect(within(dialog).queryByTestId("backdated-question")).toBeNull();
    const batches = (): Call[] => calls.filter((c) => c.path === "/bank-feed/batch");
    expect(batches()).toHaveLength(1);
    expect(batches()[0]?.body).toEqual({
      confirm: false,
      items: [
        { lineId: "n1", kind: "match", documents: [{ kind: "INVOICE", id: "inv1", amountPaise: 2360000 }] },
        { lineId: "u1", kind: "add", splits: [{ accountCode: "PRINTING", amountPaise: 118000 }], partyName: "Printing House" },
      ],
    });
    await user.click(within(dialog).getByRole("button", { name: "Post" }));
    await waitFor(() => expect(batches()).toHaveLength(2));
    expect(batches()[1]?.body).toMatchObject({ confirm: true });
    expect(batches()[1]?.body).not.toHaveProperty("confirmBackdatedMonth");
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Posted 2 lines"));
    await waitFor(() => expect(screen.queryByRole("button", { name: "UPI-PRINTING HOUSE" })).toBeNull());
    expect(screen.queryByRole("region", { name: "Selected lines" })).toBeNull();
    expect(await screen.findByRole("tab", { name: "Pending (1)" })).toBeTruthy();
    expect(posting().every((c) => c.path === "/bank-feed/batch")).toBe(true);
  });

  it("a back-dated line in the batch shows the warning and the button reads Post anyway, which sends confirmBackdatedMonth", async () => {
    const user = userEvent.setup();
    batchBackdated = true;
    setup();
    await rowOf("CHGS INCL GST");
    await user.click(screen.getByRole("checkbox", { name: "Select UPI-PRINTING HOUSE" }));
    await user.click(screen.getByRole("button", { name: "Post selected" }));
    const dialog = await screen.findByRole("dialog", { name: "Post these lines?" });
    expect(within(dialog).getByTestId("backdated-question").textContent).toBe("Back-dated: earlier month.");
    await user.click(within(dialog).getByRole("button", { name: "Post anyway" }));
    await waitFor(() => expect(calls.filter((c) => c.path === "/bank-feed/batch")).toHaveLength(2));
    expect(calls.filter((c) => c.path === "/bank-feed/batch")[1]?.body).toMatchObject({ confirm: true, confirmBackdatedMonth: true });
  });

  it("a refusal (HTTP 400) keeps the dialog open with the server's message and posts nothing", async () => {
    const user = userEvent.setup();
    setup();
    await rowOf("CHGS INCL GST");
    await user.click(screen.getByRole("checkbox", { name: "Select UPI-PRINTING HOUSE" }));
    await user.click(screen.getByRole("button", { name: "Post selected" }));
    const dialog = await screen.findByRole("dialog", { name: "Post these lines?" });
    batchRefusal = "05 Dec 2026 · UPI-PRINTING HOUSE: that month is locked.";
    await user.click(within(dialog).getByRole("button", { name: "Post" }));
    expect(await within(dialog).findByText("05 Dec 2026 · UPI-PRINTING HOUSE: that month is locked.")).toBeTruthy();
    expect(screen.getByRole("dialog", { name: "Post these lines?" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "UPI-PRINTING HOUSE", hidden: true })).toBeTruthy(); // behind the modal, still pending
    expect(toast.success).not.toHaveBeenCalled();
    expect(screen.getByRole("region", { name: "Selected lines", hidden: true })).toBeTruthy();
  });

  it("Exclude selected asks once, then sends exclude items and refreshes", async () => {
    const user = userEvent.setup();
    setup();
    await rowOf("CHGS INCL GST");
    await user.click(screen.getByRole("checkbox", { name: "Select NEFT CR-RAMAN BOOKS" }));
    await user.click(screen.getByRole("checkbox", { name: "Select UPI-PRINTING HOUSE" }));
    await user.click(screen.getByRole("button", { name: "Exclude selected" }));
    const dialog = await screen.findByRole("dialog", { name: "Exclude 2 lines?" });
    expect(within(dialog).getByText("They move to Excluded; nothing is posted.")).toBeTruthy();
    expect(calls.filter((c) => c.path === "/bank-feed/batch")).toHaveLength(0);
    await user.click(within(dialog).getByRole("button", { name: "Exclude" }));
    await waitFor(() => expect(calls.filter((c) => c.path === "/bank-feed/batch")).toHaveLength(1));
    expect(calls.find((c) => c.path === "/bank-feed/batch")?.body).toEqual({ confirm: true, items: [{ lineId: "n1", kind: "exclude" }, { lineId: "u1", kind: "exclude" }] });
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("Excluded 2 lines"));
    await waitFor(() => expect(screen.queryByRole("button", { name: "UPI-PRINTING HOUSE" })).toBeNull());
    expect(screen.queryByRole("region", { name: "Selected lines" })).toBeNull();
  });

  it("'2 matches' opens the panel on the Match tab", async () => {
    const user = userEvent.setup();
    pending = [TWICE];
    summaries = [{ lineId: "t2", exactCount: 2, best: { kind: "DOCUMENT", document: INV } }];
    setup();
    const row = await rowOf("TWO INVOICES SAME");
    await user.click(within(row).getByRole("button", { name: "2 matches TWO INVOICES SAME" }));
    const panel = await screen.findByRole("region", { name: "Review: TWO INVOICES SAME" });
    expect(within(panel).getByRole("tab", { name: "Match" }).getAttribute("data-state")).toBe("active");
  });

  it("the panel starts from the row's draft: the category and payee chosen in the row", async () => {
    const user = userEvent.setup();
    setup();
    const row = await rowOf("CHGS INCL GST");
    await user.selectOptions(within(row).getByLabelText("Category for CHGS INCL GST"), "CHARGES");
    await user.type(within(row).getByLabelText("Payee for CHGS INCL GST"), "HDFC Bank");
    await user.click(within(row).getByText("05/12/26"));
    const panel = await screen.findByRole("region", { name: "Review: CHGS INCL GST" });
    expect(within(panel).getByRole("tab", { name: "Categorise" }).getAttribute("data-state")).toBe("active");
    expect((within(panel).getByLabelText("Account (category)") as HTMLSelectElement).value).toBe("CHARGES");
    expect((within(panel).getByLabelText("Paid to (optional)") as HTMLInputElement).value).toBe("HDFC Bank");
  });
});
