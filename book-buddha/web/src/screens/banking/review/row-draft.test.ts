import { describe, expect, it } from "vitest";
import type { DocumentMatch, MatchSummary, QueueEntry, Suggestion } from "./api.js";
import type { PartySplit } from "./api.js";
import { groupByType, paysText, initialDraft, matchLabel, rowAction, rowItem, tickBlockedReason } from "./row-draft.js";

const entry = (over: { businessId?: string | null; suggestion?: Suggestion | null; amountPaise?: number } = {}): QueueEntry => ({
  line: {
    id: "l1", companyId: "co1", accountCode: "HDFC", txnDate: "2025-10-20", description: "NEFT", reference: null,
    amountPaise: over.amountPaise ?? 2360000, businessId: over.businessId === undefined ? "b1" : over.businessId, projectId: null, status: "FOR_REVIEW",
  },
  links: [],
  suggestion: over.suggestion ?? null,
});

const DOC: DocumentMatch = {
  kind: "INVOICE", id: "inv1", number: "INV-001", partyName: "Raman Books", date: "2025-09-30", businessId: "b1", businessName: "Book Fair", outstandingPaise: 2360000,
};
const ONE: MatchSummary = { lineId: "l1", exactCount: 1, best: { kind: "DOCUMENT", document: DOC } };
const TWO: MatchSummary = { lineId: "l1", exactCount: 2, best: { kind: "DOCUMENT", document: DOC } };
const NONE: MatchSummary = { lineId: "l1", exactCount: 0, best: null };
const ADD_RULE: Suggestion = { ruleId: "r1", ruleName: "Bank charges", action: "ADD", accountCode: "CHARGES", businessId: null, projectId: null, partyName: "HDFC Bank", memo: null };
const XFER_RULE: Suggestion = { ruleId: "r2", ruleName: "To SBI", action: "TRANSFER", accountCode: "SBI", businessId: null, projectId: null, partyName: null, memo: null };

describe("row draft", () => {
  it("a line with no business, in a company with two businesses, says Choose business", () => {
    const e = entry({ businessId: null });
    expect(rowAction(e, ONE, initialDraft(e, ONE), 2)).toBe("CHOOSE_BUSINESS");
  });

  it("a line with no business in a one-business company is not blocked", () => {
    const e = entry({ businessId: null });
    expect(rowAction(e, ONE, initialDraft(e, ONE), 1)).toBe("MATCH");
  });

  it("one exact match starts in match mode and the button is Match", () => {
    const e = entry();
    const d = initialDraft(e, ONE);
    expect(d.mode).toBe("match");
    expect(rowAction(e, ONE, d, 2)).toBe("MATCH");
  });

  it("two exact matches open the panel's list instead of guessing", () => {
    const e = entry();
    expect(rowAction(e, TWO, initialDraft(e, TWO), 2)).toBe("OPEN_MATCHES");
  });

  it("a rule's ADD suggestion starts in categorise mode with account and payee filled, button Post", () => {
    const e = entry({ suggestion: ADD_RULE, amountPaise: -35400 });
    const d = initialDraft(e, NONE);
    expect(d).toEqual({ mode: "categorise", partyName: "HDFC Bank", accountCode: "CHARGES", party: null });
    expect(rowAction(e, NONE, d, 2)).toBe("POST");
  });

  it("a found match wins over a rule's category", () => {
    const e = entry({ suggestion: ADD_RULE });
    const d = initialDraft(e, ONE);
    expect(d.mode).toBe("match");
    expect(rowAction(e, ONE, d, 2)).toBe("MATCH");
  });

  it("a rule's TRANSFER suggestion gives Transfer", () => {
    const e = entry({ suggestion: XFER_RULE });
    expect(rowAction(e, NONE, initialDraft(e, NONE), 2)).toBe("TRANSFER");
  });

  it("nothing known gives PICK_CATEGORY until a category is chosen, then POST", () => {
    const e = entry({ amountPaise: -118000 });
    const d = initialDraft(e, NONE);
    expect(d).toEqual({ mode: "categorise", partyName: "", accountCode: null, party: null });
    expect(rowAction(e, NONE, d, 2)).toBe("PICK_CATEGORY");
    expect(rowAction(e, NONE, { ...d, accountCode: "PRINTING" }, 2)).toBe("POST");
  });

  it("works while the match summary has not loaded (undefined)", () => {
    const e = entry({ amountPaise: -118000 });
    expect(rowAction(e, undefined, initialDraft(e, undefined), 2)).toBe("PICK_CATEGORY");
  });

  it("switching a matched row to categorise keeps the match for switching back", () => {
    const e = entry({ suggestion: ADD_RULE });
    const d = initialDraft(e, ONE);
    const cat = { ...d, mode: "categorise" as const };
    expect(rowAction(e, ONE, cat, 2)).toBe("POST"); // the rule's category was kept under the match
    expect(cat.accountCode).toBe("CHARGES");
    const back = { ...cat, mode: "match" as const };
    expect(rowAction(e, ONE, back, 2)).toBe("MATCH");
    expect(ONE.best).not.toBeNull(); // the summary is never changed by the draft
  });
});

describe("batch helpers", () => {
  it("rowItem builds the same request the row button sends", () => {
    const m = entry();
    expect(rowItem(m, ONE, initialDraft(m, ONE), "MATCH")).toEqual({ lineId: "l1", kind: "match", documents: [{ kind: "INVOICE", id: "inv1", amountPaise: 2360000 }] });
    const a = entry({ amountPaise: -35400, suggestion: ADD_RULE });
    expect(rowItem(a, NONE, initialDraft(a, NONE), "POST")).toEqual({ lineId: "l1", kind: "add", splits: [{ accountCode: "CHARGES", amountPaise: 35400 }], partyName: "HDFC Bank" });
    const t = entry({ suggestion: XFER_RULE });
    expect(rowItem(t, NONE, initialDraft(t, NONE), "TRANSFER")).toEqual({ lineId: "l1", kind: "transfer", otherAccountCode: "SBI" });
  });

  it("rowItem is null for a row that is not ready", () => {
    const e = entry();
    for (const action of ["CHOOSE_BUSINESS", "OPEN_MATCHES", "PICK_CATEGORY"] as const) expect(rowItem(e, NONE, initialDraft(e, NONE), action)).toBeNull();
  });

  it("tickBlockedReason says why a row cannot be ticked, and is null for ready rows", () => {
    expect(tickBlockedReason("CHOOSE_BUSINESS")).toBe("Choose a business first");
    expect(tickBlockedReason("PICK_CATEGORY")).toBe("Pick a category first");
    expect(tickBlockedReason("OPEN_MATCHES")).toBe("Pick one of the matches first");
    for (const a of ["MATCH", "POST", "TRANSFER"] as const) expect(tickBlockedReason(a)).toBeNull();
  });

  it("a chosen customer or supplier gives PAY_PARTY; ready only with an ok split, sent exactly as the server gave it", () => {
    const e = entry();
    const draft = { ...initialDraft(e, NONE), party: { kind: "CUSTOMER" as const, id: "cu1" } };
    expect(rowAction(e, NONE, draft, 2)).toBe("PAY_PARTY");
    const ok: PartySplit = { ok: true, partyName: "Raman", owedPaise: 2360000, documents: [{ kind: "INVOICE", id: "i1", number: "INV-001", date: "2025-09-30", amountPaise: 1360000, outstandingPaise: 1360000 }] };
    const no: PartySplit = { ok: false, reason: "NOTHING_OWED", partyName: "Raman", owedPaise: 0, message: "Nothing is owed." };
    expect(rowItem(e, NONE, draft, "PAY_PARTY", ok)).toEqual({ lineId: "l1", kind: "match", documents: [{ kind: "INVOICE", id: "i1", amountPaise: 1360000 }] });
    expect(rowItem(e, NONE, draft, "PAY_PARTY", no)).toBeNull();
    expect(rowItem(e, NONE, draft, "PAY_PARTY", "loading")).toBeNull();
    expect(rowItem(e, NONE, draft, "PAY_PARTY")).toBeNull();
    expect(tickBlockedReason("PAY_PARTY", ok)).toBeNull();
    expect(tickBlockedReason("PAY_PARTY", no)).toBe("Nothing is owed.");
    expect(tickBlockedReason("PAY_PARTY", "loading")).toBe("Working out the invoices…");
    expect(paysText(ok)).toBe("Pays INV-001 (13,600.00)");
    expect(paysText(no)).toBe("");
  });

  it("matchLabel reads like the cell", () => {
    expect(matchLabel(ONE)).toBe("Match · INV-001 · Raman Books");
    expect(matchLabel(NONE)).toBe("");
  });

  it("groupByType puts Expenses first for money out, Income first for money in, drops empty groups and keeps unknown types last", () => {
    const accounts = [
      { code: "A", type: "INCOME" }, { code: "B", type: "EXPENSE" }, { code: "C", type: "EQUITY" }, { code: "D", type: "WEIRD" },
    ];
    expect(groupByType(accounts, true).map((g) => g.label)).toEqual(["Expenses", "Income", "Equity", "Other"]);
    expect(groupByType(accounts, false).map((g) => g.label)).toEqual(["Income", "Expenses", "Equity", "Other"]);
  });
});
