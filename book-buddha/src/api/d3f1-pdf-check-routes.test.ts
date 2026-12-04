import Fastify, { type FastifyInstance } from "fastify";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { AccountingRepository, RepositoryValidationError } from "../database/repository.js";
import { todayAt } from "../database/test-clock.js";
import { unprintableCharacters } from "../import-export/pdf-report.js";
import { registerExportRoutes } from "./export-routes.js";

/** BF-7 (D3-F1): ask BEFORE the PDF download whether any text would print as "?". */

interface Check { ok: boolean; count: number; samples: Array<{ column: string; row: number; text: string; characters: string[] }> }

let repo: AccountingRepository;
let app: FastifyInstance;
let companyId: string;
let businessId: string;

async function build(companyName = "Co"): Promise<void> {
  repo = new AccountingRepository(":memory:", todayAt("2026-01-01"));
  app = Fastify();
  app.setErrorHandler((error, _request, reply) => {
    if (error instanceof RepositoryValidationError) return reply.code(400).send({ error: error.message });
    return reply.code(500).send({ error: "Internal server error." });
  });
  registerExportRoutes(app, { repository: repo });
  await app.ready();
  companyId = repo.createCompany({ name: companyName, accountingBasis: "ACCRUAL" });
  businessId = repo.createBusiness({ companyId, name: "Biz" });
}

beforeEach(async () => { await build(); });
afterEach(async () => { await app.close(); repo.close(); });

async function checkCustomer(name: string): Promise<Check> {
  const customerId = repo.createCustomer({ companyId, name });
  const res = await app.inject({ method: "GET", url: `/exports/customer-statement/pdf-check?customerId=${customerId}` });
  expect(res.statusCode).toBe(200);
  return res.json<Check>();
}

describe("unprintableCharacters", () => {
  it("uses pdfSafe's rule: Latin-1, Devanagari and Gujarati pass, the rupee sign is not flagged", () => {
    expect(unprintableCharacters("Ravi Sharma Café Zoë राम स्टोर્ સ રામ ₹ 5,000")).toEqual([]);
    expect(unprintableCharacters("Tanaka 田中 田")).toEqual(["田", "中"]);
    expect(unprintableCharacters("a–b")).toEqual(["–"]);
    expect(unprintableCharacters("x😀y")).toEqual(["😀"]);
  });
});

describe("GET /exports/:dataset/pdf-check", () => {
  it("is ok for a plain name", async () => {
    expect(await checkCustomer("Ravi Sharma")).toEqual({ ok: true, count: 0, samples: [] });
  });
  it("is ok for Latin-1 accents", async () => {
    expect((await checkCustomer("Café Zoë")).ok).toBe(true);
  });
  it("is ok for Devanagari and Gujarati", async () => {
    expect((await checkCustomer("राम स्टोर्स")).ok).toBe(true);
    expect((await checkCustomer("રામ સ્ટોર")).ok).toBe(true);
  });
  it("flags Japanese characters, naming the column and the characters", async () => {
    const result = await checkCustomer("Tanaka 田中");
    expect(result.ok).toBe(false);
    expect(result.count).toBe(1);
    expect(result.samples[0]?.column).toBe("Customer");
    expect(result.samples[0]?.characters).toEqual(["田", "中"]);
    expect(result.samples[0]?.text).toBe("Tanaka 田中");
    expect(result.samples[0]?.row).toBeGreaterThanOrEqual(1);
  });
  it("flags an emoji in an item name on inventory-valuation-detail", async () => {
    const itemId = repo.createItem({ companyId, name: "Atlas 😀", unit: "each", trackStock: true });
    repo.addStockMovement({ itemId, movementType: "OPENING", quantity: 5, unitCostPaise: 10_000, businessId, occurredOn: "2026-01-01" });
    const res = await app.inject({ method: "GET", url: "/exports/inventory-valuation-detail/pdf-check?asAtDate=2026-04-30" });
    expect(res.statusCode).toBe(200);
    const result = res.json<Check>();
    expect(result.ok).toBe(false);
    expect(result.samples.some((s) => s.column === "Item" && s.characters.includes("😀"))).toBe(true);
  });
  it("does not flag the rupee sign", async () => {
    expect((await checkCustomer("₹ 5,000")).ok).toBe(true);
  });
  it("flags an en dash in the company name", async () => {
    await app.close();
    repo.close();
    await build("Shree Books – Pune");
    const res = await app.inject({ method: "GET", url: `/exports/trial-balance/pdf-check?companyId=${companyId}&asAtDate=2026-04-30` });
    const result = res.json<Check>();
    expect(result.ok).toBe(false);
    expect(result.samples.find((s) => s.column === "Company name")?.characters).toEqual(["–"]);
  });
  it("keeps at most 10 samples but counts them all", async () => {
    for (let i = 0; i < 12; i += 1) {
      const itemId = repo.createItem({ companyId, name: `Item ${i} 田`, unit: "each", trackStock: true });
      repo.addStockMovement({ itemId, movementType: "OPENING", quantity: 1, unitCostPaise: 10_000, businessId, occurredOn: "2026-01-01" });
    }
    const res = await app.inject({ method: "GET", url: "/exports/inventory-valuation-detail/pdf-check?asAtDate=2026-04-30" });
    const result = res.json<Check>();
    expect(result.count).toBe(12);
    expect(result.samples).toHaveLength(10);
  });
  it("refuses an unknown dataset and a dataset that has no PDF", async () => {
    expect((await app.inject({ method: "GET", url: "/exports/everything/pdf-check" })).statusCode).toBe(400);
    const res = await app.inject({ method: "GET", url: "/exports/customers/pdf-check" });
    expect(res.statusCode).toBe(400);
    expect(res.json<{ error: string }>().error).toBe("PDF is available for reports only. Download this list as .xlsx or .csv.");
  });
  it("leaves the PDF route itself unchanged", async () => {
    const res = await app.inject({ method: "GET", url: "/exports/trial-balance?format=pdf" });
    expect(res.statusCode).toBe(200);
    expect(res.rawPayload.subarray(0, 4).toString("latin1")).toBe("%PDF");
  });
});
