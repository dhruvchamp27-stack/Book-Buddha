import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { buildApi } from "../api/server.js";
import { AccountingRepository } from "./repository.js";
import { todayAt } from "./test-clock.js";

/**
 * Slice 8.0b (P8-Q3): GET /projects/summary and the projectId filter on four document lists.
 * Project A: sale 40,000 on credit (4 x 10,000, cost 4,000 each) less a 10,000 credit note, a stall-hire bill
 * 5,000 and a paid expense 2,000. Project B has no income at all. Project C is another project's noise.
 */
describe("project summary and document filters", () => {
  let repo: AccountingRepository;
  let app: ReturnType<typeof buildApi>;
  let companyId: string;
  let projectA: string;
  let projectB: string;
  let projectC: string;

  const get = async (url: string) => {
    const r = await app.inject({ method: "GET", url });
    return { status: r.statusCode, body: r.json() as any };
  };

  beforeEach(async () => {
    repo = new AccountingRepository(":memory:", todayAt("2026-10-01"));
    app = buildApi(repo, { __unsafeDisableAuthForTests: true });
    await app.ready();
    companyId = repo.createCompany({ name: "Co" });
    const businessId = repo.createBusiness({ companyId, name: "Books" });
    const customerId = repo.createCustomer({ companyId, name: "Host" });
    const supplierId = repo.createSupplier({ companyId, name: "Paper House" });
    const itemId = repo.createItem({ companyId, name: "Atlas", unit: "each", trackStock: true });
    projectA = repo.createProject({ companyId, customerId, name: "A" });
    projectB = repo.createProject({ companyId, customerId, name: "B" });
    projectC = repo.createProject({ companyId, customerId, name: "C" });
    const bill = repo.createPurchaseBill({
      id: "B0", businessId, supplierId, number: "B0", billDate: "2026-10-01", paymentAccount: "CASH",
      lines: [{ itemId, description: "Atlas", quantity: 20, unitPricePaise: 4000 }],
    });
    repo.finalizePurchaseBill(bill.id);
    const sale = (id: string, projectId: string | undefined, qty: number, account: "CASH" | "RECEIVABLES"): void => {
      repo.saveDraft({
        id, number: id, businessId, customerId, paymentAccount: account, status: "DRAFT", invoiceDate: "2026-11-05",
        ...(projectId === undefined ? {} : { projectId }),
        lines: [{ itemId, description: "Atlas", quantity: qty, unitPricePaise: 10000 }],
      });
      repo.finalizeInvoice(id);
    };
    sale("IA", projectA, 4, "RECEIVABLES");
    sale("IC", projectC, 1, "CASH");
    repo.saveCreditNote({
      id: "CNA", invoiceId: "IA", number: "CNA", reason: "Return", status: "DRAFT",
      lines: [{ itemId, description: "Returned", quantity: 1, unitPricePaise: 10000 }],
    });
    repo.finalizeCreditNote("CNA");
    for (const [id, projectId, amount] of [["PBA", projectA, 5000], ["PBC", projectC, 700]] as const) {
      const b = repo.createPurchaseBill({
        id, businessId, supplierId, number: id, billDate: "2026-11-06", paymentAccount: "CASH", projectId,
        lines: [{ description: "Stall hire", quantity: 1, unitPricePaise: amount }],
      });
      repo.finalizePurchaseBill(b.id);
    }
    for (const [id, projectId, amount] of [["EXA", projectA, 2000], ["EXC", projectC, 300]] as const) {
      repo.createExpense({ id, businessId, number: id, expenseDate: "2026-11-07", description: "Transport", amountPaise: amount, paymentAccount: "CASH", projectId });
      repo.finalizeExpense(id);
    }
  });
  afterEach(async () => {
    await app.close();
    repo.close();
  });

  it("each summary row equals that project's P&L on both bases", async () => {
    for (const basis of ["ACCRUAL", "CASH"] as const) {
      const rows = (await get(`/projects/summary?companyId=${companyId}&basis=${basis}`)).body as Array<Record<string, unknown>>;
      expect(rows.map((r) => r.projectId).sort()).toEqual([projectA, projectB, projectC].sort());
      for (const row of rows) {
        const pl = repo.getProfitAndLoss({ projectId: row.projectId as string, basis });
        expect(row).toMatchObject({ incomePaise: pl.totalIncomePaise, costsPaise: pl.totalExpensesPaise, profitPaise: pl.netProfitPaise });
        expect(Object.keys(row).sort()).toEqual(["costsPaise", "incomePaise", "marginBasisPoints", "profitPaise", "projectId"]);
      }
    }
    // Accrual figures worked by hand for A: income 40,000 - 10,000 = 30,000; costs 12,000 cost of books + 5,000 + 2,000.
    const a = (await get(`/projects/summary?companyId=${companyId}&projectId=${projectA}`)).body as Array<Record<string, number>>;
    expect(a).toEqual([{ projectId: projectA, incomePaise: 30000, costsPaise: 19000, profitPaise: 11000, marginBasisPoints: 3667 }]);
    // Cash drops the unpaid invoice: A has no income under cash, so margin is null.
    const cash = (await get(`/projects/summary?companyId=${companyId}&basis=CASH&projectId=${projectA}`)).body as Array<Record<string, number | null>>;
    expect(cash[0]).toMatchObject({ incomePaise: 0, marginBasisPoints: null });
  });

  it("margin is an integer in basis points; income 0 gives null", async () => {
    const rows = (await get(`/projects/summary?companyId=${companyId}`)).body as Array<{ projectId: string; marginBasisPoints: number | null; incomePaise: number }>;
    const b = rows.find((r) => r.projectId === projectB)!;
    expect(b).toMatchObject({ incomePaise: 0, costsPaise: 0, profitPaise: 0, marginBasisPoints: null });
    const c = rows.find((r) => r.projectId === projectC)!;
    // C: income 10,000, costs 4,000 + 700 + 300 = 5,000, profit 5,000 -> 5000 bp exactly.
    expect(c).toMatchObject({ incomePaise: 10000, costsPaise: 5000, profitPaise: 5000, marginBasisPoints: 5000 });
    for (const r of rows) if (r.marginBasisPoints !== null) expect(Number.isInteger(r.marginBasisPoints)).toBe(true);
  });

  it("includes closed projects, defaults to ACCRUAL, and validates the query", async () => {
    repo.setProjectStatus(projectB, "CANCELED");
    const rows = (await get(`/projects/summary?companyId=${companyId}`)).body as Array<{ projectId: string }>;
    expect(rows.map((r) => r.projectId)).toContain(projectB);
    expect((await get(`/projects/summary?companyId=${companyId}`)).body).toEqual((await get(`/projects/summary?companyId=${companyId}&basis=ACCRUAL`)).body);
    expect((await get("/projects/summary")).status).toBe(400);
    expect((await get(`/projects/summary?companyId=${companyId}&bogus=1`)).status).toBe(400);
    expect((await get(`/projects/summary?companyId=${companyId}&basis=WEIRD`)).status).toBe(400);
    expect((await get(`/projects/summary?companyId=${companyId}&projectId=nope`)).status).toBe(400);
    // /projects/summary is not read as a project id.
    expect((await get(`/projects/${projectA}`)).body.id).toBe(projectA);
  });

  it("projectId filters invoices, purchase bills, expenses and credit notes", async () => {
    const ids = (body: Array<{ id: string }>): string[] => body.map((r) => r.id).sort();
    expect(ids((await get(`/invoices?projectId=${projectA}`)).body)).toEqual(["IA"]);
    expect(ids((await get(`/invoices?projectId=${projectC}`)).body)).toEqual(["IC"]);
    expect((await get(`/invoices?projectId=${projectB}`)).body).toEqual([]);
    expect(ids((await get("/invoices")).body)).toEqual(["IA", "IC"]);
    expect(ids((await get(`/purchase-bills?projectId=${projectA}`)).body)).toEqual(["PBA"]);
    expect(ids((await get("/purchase-bills")).body)).toEqual(["B0", "PBA", "PBC"]);
    expect(ids((await get(`/expenses?projectId=${projectA}`)).body)).toEqual(["EXA"]);
    expect(ids((await get(`/expenses?projectId=${projectC}`)).body)).toEqual(["EXC"]);
    expect(ids((await get(`/credit-notes?projectId=${projectA}`)).body)).toEqual(["CNA"]);
    expect((await get(`/credit-notes?projectId=${projectC}`)).body).toEqual([]);
    expect(ids((await get("/credit-notes")).body)).toEqual(["CNA"]);
  });
});
