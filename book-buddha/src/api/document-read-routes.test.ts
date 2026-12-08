import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { buildApi } from "./server.js";
import { AccountingRepository } from "../database/repository.js";
import { todayAt } from "../database/test-clock.js";

const TODAY = "2025-10-31";

describe("document read routes (totals, list amounts, summary, credits, returnable)", () => {
  let dir: string;
  let repo: AccountingRepository;
  let app: ReturnType<typeof buildApi>;
  let ids: { companyId: string; businessId: string; customerId: string };

  beforeEach(async () => {
    dir = mkdtempSync(path.join(tmpdir(), "bb-docreads-"));
    repo = new AccountingRepository(path.join(dir, "books.db"), todayAt(TODAY));
    app = buildApi(repo, { __unsafeDisableAuthForTests: true });
    await app.ready();
    const companyId = (await call("POST", "/companies", { name: "Co" })).body.id;
    const businessId = (await call("POST", "/businesses", { companyId, name: "Books" })).body.id;
    const customerId = (await call("POST", "/customers", { companyId, name: "Cust" })).body.id;
    ids = { companyId, businessId, customerId };
  });
  afterEach(async () => {
    await app.close();
    repo.close();
    rmSync(dir, { recursive: true, force: true });
  });

  const call = async (method: "GET" | "POST" | "PUT" | "PATCH", url: string, payload?: object) => {
    const r = await app.inject({ method, url, ...(payload === undefined ? {} : { payload }) });
    return { status: r.statusCode, body: r.json() as any };
  };

  const invoiceBody = (over: Record<string, unknown> = {}) => ({
    businessId: ids.businessId, customerId: ids.customerId, paymentAccount: "RECEIVABLES",
    invoiceDate: "2025-10-05", lines: [{ description: "Books", quantity: 1, unitPricePaise: 100_000 }], ...over,
  });
  /** Saves and finalizes; returns the invoice id. */
  const issue = async (over: Record<string, unknown> = {}): Promise<string> => {
    const created = await call("POST", "/invoices", invoiceBody(over));
    expect(created.status).toBe(201);
    const fin = await call("POST", `/invoices/${created.body.id}/finalize`, {});
    expect(fin.status).toBe(200);
    return created.body.id as string;
  };
  const pay = (invoiceId: string, amountPaise: number, paidOn = "2025-10-10") =>
    call("POST", `/invoices/${invoiceId}/payments`, { amountPaise, paidOn });
  const row = async (invoiceId: string) => ((await call("GET", "/invoices")).body as any[]).find((r) => r.id === invoiceId);
  const identity = (r: any) => expect(r.totalPaise).toBe(r.paidPaise + r.creditedPaise + r.balanceDuePaise);

  describe("POST /invoices/preview (nothing saved)", () => {
    it("INV-001: 118 x Rs 200, no GST -> 23,600.00", async () => {
      const r = await call("POST", "/invoices/preview", invoiceBody({ lines: [{ description: "A", quantity: 118, unitPricePaise: 20_000 }] }));
      expect(r.status).toBe(200);
      expect(r.body).toMatchObject({ subtotalPaise: 2_360_000, taxType: "NONE", taxPaise: 0, roundOffPaise: 0, totalPaise: 2_360_000, lines: [{ amountPaise: 2_360_000 }] });
      expect((await call("GET", "/invoices")).body).toEqual([]);
    });

    it("INV-003: 50 x Rs 40, CGST+SGST 18% -> subtotal 2,000, CGST 180, SGST 180, total 2,360", async () => {
      const r = await call("POST", "/invoices/preview", invoiceBody({ taxType: "CGST_SGST", taxRateBasisPoints: 1800, lines: [{ description: "B", quantity: 50, unitPricePaise: 4_000 }] }));
      expect(r.body).toMatchObject({ subtotalPaise: 200_000, taxablePaise: 200_000, taxPaise: 36_000, totalPaise: 236_000, roundOffPaise: 0 });
      expect(r.body.groups).toEqual([{ rateBasisPoints: 1800, taxablePaise: 200_000, taxPaise: 36_000, cgstPaise: 18_000, sgstPaise: 18_000, igstPaise: 0 }]);
    });

    it("INV-004: 20 x Rs 250 -> 5,000; IGST puts all the tax in IGST", async () => {
      const plain = await call("POST", "/invoices/preview", invoiceBody({ lines: [{ description: "C", quantity: 20, unitPricePaise: 25_000 }] }));
      expect(plain.body.totalPaise).toBe(500_000);
      const igst = await call("POST", "/invoices/preview", invoiceBody({ taxType: "IGST", taxRateBasisPoints: 500, lines: [{ description: "C", quantity: 20, unitPricePaise: 25_000 }] }));
      expect(igst.body.groups[0]).toMatchObject({ taxPaise: 25_000, cgstPaise: 0, sgstPaise: 0, igstPaise: 25_000 });
    });

    it("an odd tax amount halves the engine's way: CGST = floor, SGST = the rest", async () => {
      const r = await call("POST", "/invoices/preview", invoiceBody({ taxType: "CGST_SGST", taxRateBasisPoints: 500, lines: [{ description: "D", quantity: 1, unitPricePaise: 10_100 }] }));
      expect(r.body.taxPaise).toBe(505);
      expect(r.body.groups[0]).toMatchObject({ cgstPaise: 252, sgstPaise: 253 });
    });

    it("a pre-round total of Rs 1,234.50 rounds up: round-off +0.50, total 1,235", async () => {
      const r = await call("POST", "/invoices/preview", invoiceBody({ lines: [{ description: "E", quantity: 1, unitPricePaise: 123_450 }] }));
      expect(r.body).toMatchObject({ preRoundTotalPaise: 123_450, roundOffPaise: 50, totalPaise: 123_500 });
    });

    it("answers 400 with a plain message when the discount is above the subtotal", async () => {
      const r = await call("POST", "/invoices/preview", invoiceBody({ discountPaise: 200_000 }));
      expect(r.status).toBe(400);
      expect(r.body.error).toBe("Discount cannot exceed the invoice subtotal.");
    });

    it("answers 400 with the engine's message when a line has a rate but the document has no GST type", async () => {
      const r = await call("POST", "/invoices/preview", invoiceBody({ lines: [{ description: "F", quantity: 1, unitPricePaise: 1_000, taxRateBasisPoints: 1800 }] }));
      expect(r.status).toBe(400);
      expect(r.body.error).toMatch(/no GST type/);
    });
  });

  describe("GET /invoices/:id totals and money", () => {
    it("a draft shows its totals and the round-off finalizing would store; no money yet", async () => {
      const created = await call("POST", "/invoices", invoiceBody({ lines: [{ description: "E", quantity: 1, unitPricePaise: 123_450 }] }));
      const r = (await call("GET", `/invoices/${created.body.id}`)).body;
      expect(r.totals).toMatchObject({ roundOffPaise: 50, totalPaise: 123_500 });
      expect(r).toMatchObject({ listStatus: "DRAFT", paidPaise: 0, creditedPaise: 0, balanceDuePaise: 0 });
    });

    it("a finalized invoice shows the STORED round-off and never recomputes it", async () => {
      const id = await issue({ lines: [{ description: "E", quantity: 1, unitPricePaise: 123_450 }] });
      expect((await call("GET", `/invoices/${id}`)).body.totals.roundOffPaise).toBe(50);
      repo.db.prepare("UPDATE invoices SET round_off_paise = 7 WHERE id = ?").run(id); // pretend finalize had stored 7
      const r = (await call("GET", `/invoices/${id}`)).body;
      expect(r.totals.roundOffPaise).toBe(7);
      expect(r.totals.totalPaise).toBe(123_457);
      expect((await row(id)).totalPaise).toBe(123_457);
    });
  });

  describe("GET /invoices list amounts and listStatus", () => {
    it("a credit invoice with nothing paid is ISSUED; a part payment is PARTLY_PAID; full is PAID", async () => {
      const id = await issue({ lines: [{ description: "A", quantity: 20, unitPricePaise: 25_000 }] }); // 5,000
      expect(await row(id)).toMatchObject({ totalPaise: 500_000, paidPaise: 0, creditedPaise: 0, balanceDuePaise: 500_000, listStatus: "ISSUED" });
      await pay(id, 200_000);
      expect(await row(id)).toMatchObject({ paidPaise: 200_000, balanceDuePaise: 300_000, listStatus: "PARTLY_PAID" });
      await pay(id, 300_000, "2025-10-12");
      expect(await row(id)).toMatchObject({ paidPaise: 500_000, balanceDuePaise: 0, listStatus: "PAID", daysOverdue: null });
      identity(await row(id));
    });

    it("a receipt that is then cancelled puts the invoice back to ISSUED with the full balance", async () => {
      const id = await issue({ lines: [{ description: "A", quantity: 20, unitPricePaise: 25_000 }] });
      const paid = await pay(id, 500_000);
      expect((await row(id)).listStatus).toBe("PAID");
      expect((await call("POST", `/payments/${paid.body.id}/cancel`, {})).status).toBe(200);
      expect(await row(id)).toMatchObject({ paidPaise: 0, balanceDuePaise: 500_000, listStatus: "ISSUED" });
      identity(await row(id));
    });

    it("a paid-at-once (CASH) invoice is PAID with balance 0", async () => {
      const id = await issue({ paymentAccount: "CASH", lines: [{ description: "A", quantity: 118, unitPricePaise: 20_000 }] });
      expect(await row(id)).toMatchObject({ totalPaise: 2_360_000, paidPaise: 2_360_000, creditedPaise: 0, balanceDuePaise: 0, listStatus: "PAID" });
      identity(await row(id));
    });

    it("a credit note on the invoice reduces the balance due", async () => {
      const id = await issue({ lines: [{ description: "A", quantity: 20, unitPricePaise: 25_000 }] });
      const note = await call("POST", "/credit-notes", { invoiceId: id, reason: "Returned", lines: [{ description: "A", quantity: 4, unitPricePaise: 25_000 }] });
      expect(note.status).toBe(201);
      await call("POST", `/credit-notes/${note.body.id}/finalize`, {});
      expect(await row(id)).toMatchObject({ totalPaise: 500_000, creditedPaise: 100_000, paidPaise: 0, balanceDuePaise: 400_000, listStatus: "PARTLY_PAID" });
      identity(await row(id));
    });

    it("a cancelled invoice is CANCELLED, keeps its total and owes nothing", async () => {
      const id = await issue({ lines: [{ description: "A", quantity: 1, unitPricePaise: 77_700 }] });
      expect((await call("POST", `/invoices/${id}/cancel`)).status).toBe(200);
      expect(await row(id)).toMatchObject({ totalPaise: 77_700, balanceDuePaise: 0, paidPaise: 0, creditedPaise: 0, listStatus: "CANCELLED", daysOverdue: null });
    });

    it("an open invoice past its due date shows whole days overdue against the app's today", async () => {
      const id = await issue({ dueDate: "2025-10-21" });
      expect((await row(id)).daysOverdue).toBe(10);
      const notYet = await issue({ dueDate: "2025-11-15" });
      expect((await row(notYet)).daysOverdue).toBeNull();
    });

    it("a draft and a quotation are listed with their totals and no money", async () => {
      const draft = (await call("POST", "/invoices", invoiceBody())).body.id;
      const quote = (await call("POST", "/quotations", invoiceBody())).body.id;
      expect(await row(draft)).toMatchObject({ totalPaise: 100_000, listStatus: "DRAFT", balanceDuePaise: 0 });
      expect(await row(quote)).toMatchObject({ totalPaise: 100_000, listStatus: "QUOTATION", balanceDuePaise: 0 });
    });

    it("?status= and ?customerId= filter; an unknown status is a plain 400", async () => {
      const draft = (await call("POST", "/invoices", invoiceBody())).body.id;
      const final = await issue();
      expect(((await call("GET", "/invoices?status=DRAFT")).body as any[]).map((r) => r.id)).toEqual([draft]);
      expect(((await call("GET", "/invoices?status=FINALIZED")).body as any[]).map((r) => r.id)).toEqual([final]);
      expect((await call("GET", "/invoices?status=CANCELLED")).body).toEqual([]);
      const other = (await call("POST", "/customers", { companyId: ids.companyId, name: "Other" })).body.id;
      expect((await call("GET", `/invoices?customerId=${other}`)).body).toEqual([]);
      expect((await call("GET", `/invoices?customerId=${ids.customerId}`)).body).toHaveLength(2);
      const bad = await call("GET", "/invoices?status=PAID");
      expect(bad.status).toBe(400);
      expect(bad.body.error).toMatch(/status must be/);
    });
  });

  describe("GET /invoices/summary", () => {
    it("buckets a small fixed set", async () => {
      const overdueA = await issue({ dueDate: "2025-10-21", invoiceDate: "2025-10-01", lines: [{ description: "x", quantity: 1, unitPricePaise: 100_000 }] }); // 10 days late
      const overdueB = await issue({ dueDate: "2025-10-26", invoiceDate: "2025-10-02", lines: [{ description: "x", quantity: 1, unitPricePaise: 50_000 }] }); // 5 late
      await pay(overdueB, 20_000); // balance 30,000
      await issue({ dueDate: "2025-11-20", lines: [{ description: "x", quantity: 1, unitPricePaise: 70_000 }] }); // not due
      await issue({ lines: [{ description: "x", quantity: 1, unitPricePaise: 10_000 }] }); // no due date = not due yet
      await call("POST", "/invoices", invoiceBody({ lines: [{ description: "x", quantity: 1, unitPricePaise: 40_000 }] })); // draft
      await call("POST", "/quotations", invoiceBody()); // excluded
      const cancelled = await issue();
      await call("POST", `/invoices/${cancelled}/cancel`);
      const paidRecent = await issue({ lines: [{ description: "x", quantity: 1, unitPricePaise: 60_000 }] });
      await pay(paidRecent, 60_000, "2025-10-20");
      const paidOld = await issue({ invoiceDate: "2025-10-01", lines: [{ description: "x", quantity: 1, unitPricePaise: 90_000 }] });
      await pay(paidOld, 90_000, "2025-10-01"); // 30 days before today: outside the window (today - 29 .. today)
      const paidEdge = await issue({ invoiceDate: "2025-10-01", lines: [{ description: "x", quantity: 1, unitPricePaise: 3_000 }] });
      await pay(paidEdge, 3_000, "2025-10-02"); // first day inside the window
      const cash = await issue({ paymentAccount: "CASH", invoiceDate: "2025-10-30", lines: [{ description: "x", quantity: 1, unitPricePaise: 5_000 }] });
      expect((await row(cash)).listStatus).toBe("PAID");

      const s = (await call("GET", "/invoices/summary")).body;
      expect(s).toEqual({
        today: TODAY,
        overdue: { amountPaise: 100_000 + 30_000, count: 2, oldestDaysLate: 10 },
        notDueYet: { amountPaise: 70_000 + 10_000, count: 2 },
        drafts: { amountPaise: 40_000, count: 1 },
        paidLast30Days: { amountPaise: 60_000 + 5_000 + 3_000, count: 3 },
      });
      expect(overdueA).toBeTruthy();
      // filters: invoice-date window and strict keys
      const early = (await call("GET", "/invoices/summary?toDate=2025-10-02")).body;
      expect(early.overdue.count).toBe(2);
      expect(early.notDueYet.count).toBe(0);
      expect((await call("GET", "/invoices/summary?bogus=1")).status).toBe(400);
      expect((await call("GET", "/invoices/summary?fromDate=not-a-date")).status).toBe(400);
    });
  });

  describe("credit notes: preview, totals, filters", () => {
    it("previews a note on a taxed invoice and agrees with the saved, finalized note", async () => {
      const id = await issue({ taxType: "CGST_SGST", taxRateBasisPoints: 1800, lines: [{ description: "B", quantity: 50, unitPricePaise: 4_000 }] }); // 2,360
      const lineId = (await call("GET", `/invoices/${id}`)).body.lines[0].id;
      const body = { invoiceId: id, reason: "Returned", lines: [{ description: "B", quantity: 10, unitPricePaise: 4_000, invoiceLineId: lineId }] };
      const preview = await call("POST", "/credit-notes/preview", body);
      expect(preview.status).toBe(200);
      expect(preview.body).toMatchObject({ subtotalPaise: 40_000, taxPaise: 7_200, roundOffPaise: 0, totalPaise: 47_200, lines: [{ amountPaise: 40_000 }] });
      expect(preview.body.groups).toEqual([{ rateBasisPoints: 1800, taxablePaise: 40_000, taxPaise: 7_200, cgstPaise: 3_600, sgstPaise: 3_600, igstPaise: 0 }]);
      expect(((await call("GET", "/credit-notes")).body as any[])).toEqual([]); // nothing saved

      const saved = await call("POST", "/credit-notes", body);
      const draft = (await call("GET", `/credit-notes/${saved.body.id}`)).body;
      expect(draft.totals).toMatchObject({ subtotalPaise: 40_000, taxPaise: 7_200, totalPaise: 47_200 });
      await call("POST", `/credit-notes/${saved.body.id}/finalize`, {});
      const final = (await call("GET", `/credit-notes/${saved.body.id}`)).body;
      expect(final.totals).toMatchObject({ subtotalPaise: 40_000, taxPaise: 7_200, roundOffPaise: 0, totalPaise: 47_200 });
      expect(final.totals.groups).toEqual(preview.body.groups);
      const listed = ((await call("GET", "/credit-notes")).body as any[])[0];
      expect(listed.totalPaise).toBe(final.totals.totalPaise);
    });

    it("the note that completes the invoice carries its round-off, in the preview and after finalizing", async () => {
      const id = await issue({ lines: [{ description: "E", quantity: 1, unitPricePaise: 123_450 }] }); // total 1,235 (round-off +0.50)
      const lineId = (await call("GET", `/invoices/${id}`)).body.lines[0].id;
      const body = { invoiceId: id, reason: "All back", lines: [{ description: "E", quantity: 1, unitPricePaise: 123_450, invoiceLineId: lineId }] };
      const preview = await call("POST", "/credit-notes/preview", body);
      expect(preview.body).toMatchObject({ roundOffPaise: 50, totalPaise: 123_500 });
      const saved = await call("POST", "/credit-notes", body);
      await call("POST", `/credit-notes/${saved.body.id}/finalize`, {});
      expect((await call("GET", `/credit-notes/${saved.body.id}`)).body.totals).toMatchObject({ roundOffPaise: 50, totalPaise: 123_500 });
      expect(await row(id)).toMatchObject({ creditedPaise: 123_500, balanceDuePaise: 0, listStatus: "PAID" });
    });

    it("preview refuses what saving refuses: an over-return is a plain 400", async () => {
      const id = await issue({ lines: [{ description: "x", quantity: 2, unitPricePaise: 10_000 }] });
      const r = await call("POST", "/credit-notes/preview", { invoiceId: id, reason: "r", lines: [{ description: "x", quantity: 3, unitPricePaise: 10_000 }] });
      expect(r.status).toBe(400);
      expect(r.body.error).toMatch(/cannot exceed/);
    });

    it("GET /credit-notes filters by customerId", async () => {
      const id = await issue();
      const note = await call("POST", "/credit-notes", { invoiceId: id, reason: "r", lines: [{ description: "x", quantity: 1, unitPricePaise: 10_000 }] });
      const other = (await call("POST", "/customers", { companyId: ids.companyId, name: "Other" })).body.id;
      expect(((await call("GET", `/credit-notes?customerId=${ids.customerId}`)).body as any[]).map((n) => n.id)).toEqual([note.body.id]);
      expect((await call("GET", `/credit-notes?customerId=${other}`)).body).toEqual([]);
    });
  });

  describe("GET /customers/:id and /customers/:id/credits", () => {
    it("returns one customer, 404 when unknown", async () => {
      expect((await call("GET", `/customers/${ids.customerId}`)).body).toMatchObject({ id: ids.customerId, name: "Cust" });
      expect((await call("GET", "/customers/nope")).status).toBe(404);
      expect((await call("GET", "/customers/nope/credits")).status).toBe(404);
    });

    it("lists what is left of a credit note after a partial refund, and of an opening credit", async () => {
      const id = await issue({ lines: [{ description: "x", quantity: 10, unitPricePaise: 10_000 }] }); // 1,000
      await pay(id, 100_000); // fully paid, so a note is all refundable credit
      const note = await call("POST", "/credit-notes", { invoiceId: id, reason: "r", lines: [{ description: "x", quantity: 3, unitPricePaise: 10_000 }] });
      await call("POST", `/credit-notes/${note.body.id}/finalize`, {});
      const before = (await call("GET", `/customers/${ids.customerId}/credits`)).body;
      expect(before).toEqual([{ kind: "CREDIT_NOTE", id: note.body.id, number: expect.any(String), date: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/), totalPaise: 30_000, leftPaise: 30_000, sourceInvoiceId: id }]);

      const refund = await call("POST", `/credit-notes/${note.body.id}/refunds`, { amountPaise: 12_000, refundedOn: TODAY, paymentAccount: "CASH" });
      expect(refund.status).toBe(201);
      expect(((await call("GET", `/customers/${ids.customerId}/credits`)).body as any[])[0]).toMatchObject({ totalPaise: 30_000, leftPaise: 18_000 });

      const opening = await call("POST", "/opening-customer-credits", { businessId: ids.businessId, customerId: ids.customerId, asAt: "2025-03-31", amountPaise: 50_000, confirmBackdatedMonth: true, confirmOpeningOverlap: true });
      expect(opening.status).toBe(201);
      const list = (await call("GET", `/customers/${ids.customerId}/credits?businessId=${ids.businessId}`)).body as any[];
      expect(list.map((c) => c.kind)).toEqual(["OPENING_CREDIT", "CREDIT_NOTE"]); // oldest first
      expect(list[0]).toEqual({ kind: "OPENING_CREDIT", id: opening.body.id, number: null, date: "2025-03-31", totalPaise: 50_000, leftPaise: 50_000, sourceInvoiceId: null });

      // refund the rest of the note: it drops off unless ?all=true
      await call("POST", `/credit-notes/${note.body.id}/refunds`, { amountPaise: 18_000, refundedOn: TODAY, paymentAccount: "CASH" });
      expect(((await call("GET", `/customers/${ids.customerId}/credits`)).body as any[]).map((c) => c.kind)).toEqual(["OPENING_CREDIT"]);
      const all = (await call("GET", `/customers/${ids.customerId}/credits?all=true`)).body as any[];
      expect(all.find((c) => c.kind === "CREDIT_NOTE")).toMatchObject({ leftPaise: 0 });
      expect((await call("GET", `/customers/${ids.customerId}/credits?nonsense=1`)).status).toBe(400);
    });

    it("a credit note applied to another invoice leaves less, and shows as credited there", async () => {
      const paid = await issue({ lines: [{ description: "x", quantity: 10, unitPricePaise: 10_000 }] });
      await pay(paid, 100_000);
      const note = await call("POST", "/credit-notes", { invoiceId: paid, reason: "r", lines: [{ description: "x", quantity: 4, unitPricePaise: 10_000 }] });
      await call("POST", `/credit-notes/${note.body.id}/finalize`, {});
      const target = await issue({ lines: [{ description: "y", quantity: 1, unitPricePaise: 100_000 }] });
      const applied = await call("POST", `/credit-notes/${note.body.id}/applications`, { invoiceId: target, amountPaise: 15_000, appliedOn: TODAY });
      expect(applied.status).toBe(201);
      expect(((await call("GET", `/customers/${ids.customerId}/credits`)).body as any[])[0]).toMatchObject({ totalPaise: 40_000, leftPaise: 25_000 });
      expect(await row(target)).toMatchObject({ creditedPaise: 15_000, paidPaise: 0, balanceDuePaise: 85_000, listStatus: "PARTLY_PAID" });
      identity(await row(target));
    });
  });

  describe("GET /invoices/:id/returnable", () => {
    it("shows sold / already returned / returnable per line after one credit note", async () => {
      const id = await issue({ lines: [{ description: "A", quantity: 10, unitPricePaise: 5_000 }, { description: "B", quantity: 4, unitPricePaise: 2_000, }] });
      const lines = (await call("GET", `/invoices/${id}`)).body.lines as Array<{ id: number }>;
      const note = await call("POST", "/credit-notes", { invoiceId: id, reason: "r", lines: [{ description: "A", quantity: 3, unitPricePaise: 5_000, invoiceLineId: lines[0]!.id }] });
      // a draft note does not count yet
      expect(((await call("GET", `/invoices/${id}/returnable`)).body as any[])[0]).toMatchObject({ returnedQuantity: 0, returnableQuantity: 10 });
      await call("POST", `/credit-notes/${note.body.id}/finalize`, {});
      const r = (await call("GET", `/invoices/${id}/returnable`)).body;
      expect(r).toEqual([
        { invoiceLineId: lines[0]!.id, itemId: null, description: "A", soldQuantity: 10, returnedQuantity: 3, returnableQuantity: 7, unitPricePaise: 5_000, taxRateBasisPoints: 0 },
        { invoiceLineId: lines[1]!.id, itemId: null, description: "B", soldQuantity: 4, returnedQuantity: 0, returnableQuantity: 4, unitPricePaise: 2_000, taxRateBasisPoints: 0 },
      ]);
      // cancelled notes stop counting
      await call("POST", `/credit-notes/${note.body.id}/cancel`);
      expect(((await call("GET", `/invoices/${id}/returnable`)).body as any[])[0]).toMatchObject({ returnedQuantity: 0, returnableQuantity: 10 });
    });

    it("a draft invoice has nothing returnable; an unknown invoice is 404", async () => {
      const draft = (await call("POST", "/invoices", invoiceBody())).body.id;
      expect((await call("GET", `/invoices/${draft}/returnable`)).body).toEqual([]);
      expect((await call("GET", "/invoices/nope/returnable")).status).toBe(404);
    });
  });

  describe("GET /payments", () => {
    it("carries paymentMode and paymentReference", async () => {
      const id = await issue();
      const r = await call("POST", `/invoices/${id}/payments`, { amountPaise: 10_000, paidOn: "2025-10-10", paymentReference: "UTR123" });
      expect(r.status).toBe(201);
      const rows = (await call("GET", `/payments?companyId=${ids.companyId}`)).body as any[];
      expect(rows[0]).toMatchObject({ id: r.body.id, paymentMode: null, paymentReference: "UTR123" });
    });
  });

  describe("sign-in", () => {
    it("the new routes are behind the same sign-in as the rest", async () => {
      const guarded = buildApi(repo);
      await guarded.ready();
      const routes = (guarded as unknown as { authRoutes: Array<{ method: string; url: string; isPublic: boolean }> }).authRoutes;
      for (const [method, url] of [["POST", "/invoices/preview"], ["POST", "/credit-notes/preview"], ["GET", "/invoices/summary"], ["GET", "/invoices/:invoiceId/returnable"], ["GET", "/customers/:id"], ["GET", "/customers/:id/credits"]] as const) {
        expect(routes.find((r) => r.method === method && r.url === url)?.isPublic, `${method} ${url}`).toBe(false);
      }
      await guarded.close();
    });
  });
});
