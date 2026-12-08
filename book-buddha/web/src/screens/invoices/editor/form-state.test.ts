// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { addDaysIso, bpToPercent, blankLine, dueFor, newForm, previewBody, validate, type FormState } from "./form-state.js";
import { submitDocument, type Target } from "./submit.js";

function filled(over: Partial<FormState> = {}): FormState {
  const f = newForm({ businessId: "b1", customerId: "c1", today: "2025-10-22" });
  f.lines = [{ ...blankLine(), description: "Atlas", quantity: "50", rate: "40" }];
  return { ...f, ...over };
}
const opts = { status: "DRAFT", withPayment: true } as const;

describe("request body", () => {
  it("is in paise, on credit by default, with no number and no client id", () => {
    const v = validate(filled(), opts);
    if (!("body" in v)) throw new Error("expected a body");
    expect(v.body.lines).toEqual([{ description: "Atlas", quantity: 50, unitPricePaise: 4000 }]);
    expect(v.body.paymentAccount).toBe("RECEIVABLES");
    expect(v.body.discountPaise).toBe(0);
    expect("number" in v.body).toBe(false);
    expect("id" in v.body).toBe(false);
    expect("moneyAccount" in v.body).toBe(false);
  });

  it("Paid now sends CASH with the money account, mode and reference", () => {
    const v = validate(filled({ payNow: true, moneyAccount: "BANK", paymentMode: "UPI", paymentReference: " T1 " }), opts);
    if (!("body" in v)) throw new Error("expected a body");
    expect(v.body).toMatchObject({ paymentAccount: "CASH", moneyAccount: "BANK", paymentMode: "UPI", paymentReference: "T1" });
  });

  it("blank GST on a line is left out; a typed one is basis points; NONE sends rate 0", () => {
    const f = filled({ taxType: "CGST_SGST", docRate: "18" });
    f.lines = [{ ...blankLine(), description: "A", quantity: "1", rate: "1", gst: "" }, { ...blankLine(), description: "B", quantity: "1", rate: "1", gst: "5" }];
    const v = validate(f, opts);
    if (!("body" in v)) throw new Error("expected a body");
    expect("taxRateBasisPoints" in v.body.lines[0]!).toBe(false);
    expect(v.body.lines[1]!.taxRateBasisPoints).toBe(500);
    expect(v.body.taxRateBasisPoints).toBe(1800);
    const none = validate(filled({ docRate: "18" }), opts);
    if (!("body" in none)) throw new Error("expected a body");
    expect(none.body.taxRateBasisPoints).toBe(0);
  });

  it("names every problem by field id, in screen order", () => {
    const f = filled({ customerId: "", discount: "x" });
    f.lines = [{ ...blankLine(), description: "", quantity: "0", rate: "" }];
    const v = validate(f, opts);
    if (!("errors" in v)) throw new Error("expected errors");
    expect(Object.keys(v.errors)[0]).toBe("inv-customer");
    expect(Object.keys(v.errors)).toContain("inv-discount");
    expect(Object.keys(v.errors).filter((k) => k.startsWith("line-"))).toHaveLength(3);
  });

  it("refuses a GST % on a line while the GST type is No GST", () => {
    const f = filled();
    f.lines[0]!.gst = "18";
    expect(validate(f, opts)).toHaveProperty("errors");
  });

  it("the preview body leaves out unfinished lines and says which form lines were sent", () => {
    const f = filled();
    f.lines.push(blankLine());
    const p = previewBody(f, opts);
    expect(p?.body.lines).toHaveLength(1);
    expect(p?.keys).toEqual([f.lines[0]!.key]);
    expect(previewBody({ ...f, customerId: "" }, opts)).toBeNull();
  });
});

describe("terms and percents", () => {
  it("adds days to a date and gives the due date for a term", () => {
    expect(addDaysIso("2025-10-22", 30)).toBe("2025-11-21");
    expect(dueFor("NET15", "2025-10-22")).toBe("2025-11-06");
    expect(dueFor("CUSTOM", "2025-10-22")).toBeNull();
  });
  it("writes basis points as a percent", () => {
    expect(bpToPercent(1800)).toBe("18");
    expect(bpToPercent(1850)).toBe("18.5");
    expect(bpToPercent(null)).toBe("");
  });
});

describe("saving twice", () => {
  afterEach(() => vi.unstubAllGlobals());
  it("sends the same client id on a retry of the first save", async () => {
    const bodies: Array<Record<string, unknown>> = [];
    let n = 0;
    vi.stubGlobal("fetch", vi.fn(async (_u: string, init: RequestInit) => {
      bodies.push(JSON.parse(String(init.body)) as Record<string, unknown>);
      n += 1;
      return n === 1 ? new Response(JSON.stringify({ error: "x" }), { status: 500 }) : new Response(JSON.stringify({ id: "i1", number: "INV-1" }), { status: 201 });
    }));
    const target: Target = { id: undefined, number: undefined, clientId: "client-1" };
    const args = { form: filled(), mode: "invoice", kind: "draft", target, confirmRun: async <T,>(s: (f: Record<string, never>) => Promise<T>) => s({}) } as const;
    expect((await submitDocument(args)).kind).toBe("failed");
    expect((await submitDocument(args)).kind).toBe("saved");
    expect(bodies.map((b) => b.id)).toEqual(["client-1", "client-1"]);
    expect(target.id).toBe("i1");
  });
});
