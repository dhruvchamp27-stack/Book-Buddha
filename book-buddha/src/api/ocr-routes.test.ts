/**
 * R15 routes: POST /bills/scan and POST /bills/scan/save.
 *
 * Fixtures: prajapati-2199.pdf is a pdfkit-made text-layer copy of the layout and figures of the owner's
 * bill (no bank details, phone numbers or e-mail); gujarati-book-bill.png is a made-up bill with
 * Gujarati titles; hf-thermal.jpg is a
 * photo-style sample invoice from the Hugging Face dataset `Divya52/indian-gst-invoices`
 * (CC BY 4.0, https://creativecommons.org/licenses/by/4.0/).
 *
 * The OCR tests need the OCRia model: they run when it is installed or shipped in
 * assets/ocr-models, and are skipped (with the reason) otherwise. They use a TEMPORARY model store
 * (LITEPARSE_MODEL_DIR) so the owner's real store is never touched.
 */
import fs from "node:fs";
import http from "node:http";
import https from "node:https";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { models } from "@llamaindex/liteparse";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AccountingRepository } from "../database/repository.js";
import { todayAt } from "../database/test-clock.js";
import { defaultModelFolder } from "../ocr/read-text.js";
import { buildApi } from "./server.js";

const fixtures = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "ocr", "fixtures");
const pdfBase64 = fs.readFileSync(path.join(fixtures, "prajapati-2199.pdf")).toString("base64");
const jpgBase64 = fs.readFileSync(path.join(fixtures, "hf-thermal.jpg")).toString("base64");

const modelShipped = fs.existsSync(path.join(defaultModelFolder(), "manifest.json"));
const modelInstalled = models.list().some((model) => model.name === "ocria-nano" && model.complete);
const modelAvailable = modelShipped || modelInstalled;

let storageRoot: string;
let repository: AccountingRepository;
let app: ReturnType<typeof buildApi>;
let companyId: string;
let businessId: string;

const post = (url: string, payload: unknown) => app.inject({ method: "POST", url, payload: payload as object });
const count = (table: string): number => (repository.db.prepare(`SELECT COUNT(*) AS n FROM ${table}`).get() as { n: number }).n;
const filesStored = (): number => (fs.existsSync(storageRoot) ? fs.readdirSync(storageRoot).length : 0);

beforeEach(async () => {
  storageRoot = fs.mkdtempSync(path.join(os.tmpdir(), "bb-ocr-"));
  repository = new AccountingRepository(":memory:", todayAt("2026-11-28"));
  app = buildApi(repository, { __unsafeDisableAuthForTests: true, attachmentStorageRoot: storageRoot });
  companyId = (await post("/companies", { name: "Co" })).json<{ id: string }>().id;
  businessId = (await post("/businesses", { companyId, name: "Books" })).json<{ id: string }>().id;
});

afterEach(async () => {
  vi.restoreAllMocks();
  await app.close();
  fs.rmSync(storageRoot, { recursive: true, force: true });
});

interface ScanAnswer {
  proposal: {
    supplierName: { value: string };
    supplierInvoiceNumber: { value: string };
    billDate: { value: string };
    lines: Array<{ description: { value: string; sure: boolean }; quantity: { value: number }; unitPricePaise: { value: number } }>;
    extraChargePaise: { value: number };
    roundOffPaise: { value: number };
    totalPaise: { value: number };
  };
  matches: { supplier: unknown; newSupplier: { name: string } | null };
  warnings: string[];
  rawText: string;
  source: "text-layer" | "ocr";
}

const scanPdf = () => post("/bills/scan", { businessId, fileName: "prajapati-2199.pdf", mimeType: "application/pdf", contentBase64: pdfBase64 });

describe("POST /bills/scan on a PDF that has a text layer", () => {
  it("reads it through the text layer, proposes the bill and writes nothing", async () => {
    const before = [count("suppliers"), count("purchase_bills"), count("expenses"), count("attachments"), count("audit_events")];
    const answer = await scanPdf();
    expect(answer.statusCode).toBe(200);
    const body = answer.json<ScanAnswer>();
    expect(body.source).toBe("text-layer");
    expect(body.proposal.supplierName.value).toBe("PRAJAPATI BOOK SALES");
    expect(body.proposal.supplierInvoiceNumber.value).toBe("2199");
    expect(body.proposal.billDate.value).toBe("2026-11-23");
    expect(body.proposal.lines[0]).toMatchObject({ quantity: { value: 3 }, unitPricePaise: { value: 58435 } });
    expect(body.proposal.extraChargePaise.value).toBe(8000);
    expect(body.proposal.roundOffPaise.value).toBe(-5);
    expect(body.proposal.totalPaise.value).toBe(183300);
    expect(body.matches.supplier).toBeNull();
    expect(body.matches.newSupplier?.name).toBe("PRAJAPATI BOOK SALES");
    expect(body.rawText).toContain("PRAJAPATI");
    // D1: nothing was written - no rows of any kind, no file.
    expect([count("suppliers"), count("purchase_bills"), count("expenses"), count("attachments"), count("audit_events")]).toEqual(before);
    expect(filesStored()).toBe(0);
  });

  it("suggests an existing supplier by name, active ones only", async () => {
    const supplierId = (await post("/suppliers", { companyId, name: "prajapati  book sales" })).json<{ id: string }>().id;
    expect((await scanPdf()).json<ScanAnswer>().matches.supplier).toMatchObject({ id: supplierId, matchedBy: "name" });
    await post(`/suppliers/${supplierId}/active`, { active: false });
    const again = (await scanPdf()).json<ScanAnswer>();
    expect(again.matches.supplier).toBeNull();
    expect(again.matches.newSupplier?.name).toBe("PRAJAPATI BOOK SALES");
  });

  it("refuses a bad file type, bad base64 and an unknown business in plain words", async () => {
    expect((await post("/bills/scan", { businessId, fileName: "a.txt", mimeType: "text/plain", contentBase64: "aGVsbG8=" })).statusCode).toBe(400);
    expect((await post("/bills/scan", { businessId, fileName: "a.pdf", mimeType: "application/pdf", contentBase64: "***" })).statusCode).toBe(400);
    expect((await post("/bills/scan", { businessId: "nope", fileName: "a.pdf", mimeType: "application/pdf", contentBase64: pdfBase64 })).statusCode).toBe(400);
  });
});

describe("POST /bills/scan/save", () => {
  const billBody = (extra: Record<string, unknown> = {}) => ({
    businessId,
    number: "PB-1",
    supplierInvoiceNumber: "2199",
    billDate: "2026-11-23",
    paymentAccount: "PAYABLES",
    extraChargePaise: 8000,
    roundOffPaise: -5,
    lines: [{ description: "The Law Of The Sublime - Robert Greene", quantity: 3, unitPricePaise: 58435 }],
    ...extra,
  });
  const file = { fileName: "prajapati-2199.pdf", mimeType: "application/pdf", contentBase64: pdfBase64 };
  const counts = () => [count("suppliers"), count("purchase_bills"), count("attachments"), filesStored()];

  it("refuses a new supplier that is not confirmed and creates nothing", async () => {
    const answer = await post("/bills/scan/save", { kind: "bill", bill: billBody(), newSupplier: { name: "PRAJAPATI BOOK SALES" }, file });
    expect(answer.statusCode).toBe(400);
    expect(answer.json<{ error: string; needsConfirmation: string; newSupplier: { name: string } }>()).toMatchObject({
      needsConfirmation: "newSupplier",
      newSupplier: { name: "PRAJAPATI BOOK SALES" },
    });
    expect(counts()).toEqual([0, 0, 0, 0]);
  });

  it("with the confirmation creates the supplier, a DRAFT bill and the attachment", async () => {
    const answer = await post("/bills/scan/save", {
      kind: "bill", bill: billBody(), newSupplier: { name: "PRAJAPATI BOOK SALES" }, confirmNewSupplier: true, file,
    });
    expect(answer.statusCode).toBe(201);
    const saved = answer.json<{ bill: { id: string; status: string; totalPaise: number }; supplierId: string; createdSupplier: boolean; attachment: { entityType: string; entityId: string } }>();
    expect(saved.createdSupplier).toBe(true);
    expect(saved.bill.status).toBe("DRAFT");
    expect(saved.bill.totalPaise).toBe(183300);
    expect(saved.attachment).toMatchObject({ entityType: "PURCHASE_BILL", entityId: saved.bill.id });
    expect(counts()).toEqual([1, 1, 1, 1]);
    expect(count("journal_entries")).toBe(0); // a draft posts nothing
    // The file can be fetched back through the normal attachment route.
    const content = await app.inject({ method: "GET", url: `/attachments?entityType=PURCHASE_BILL&entityId=${saved.bill.id}` });
    expect(content.json<unknown[]>()).toHaveLength(1);
  });

  it("saves against an existing supplier without any confirmation, and as an expense too", async () => {
    const supplierId = (await post("/suppliers", { companyId, name: "Prajapati" })).json<{ id: string }>().id;
    const bill = await post("/bills/scan/save", { kind: "bill", bill: billBody({ supplierId }), file });
    expect(bill.statusCode).toBe(201);
    const expense = await post("/bills/scan/save", {
      kind: "expense",
      expense: { businessId, supplierId, number: "EX-1", expenseDate: "2026-11-23", description: "Courier", amountPaise: 8000, paymentAccount: "CASH" },
      file,
    });
    expect(expense.statusCode).toBe(201);
    expect(expense.json<{ attachment: { entityType: string } }>().attachment.entityType).toBe("EXPENSE");
    expect(count("attachments")).toBe(2);
  });

  it("leaves nothing behind when a later step fails (bad file type)", async () => {
    const answer = await post("/bills/scan/save", {
      kind: "bill", bill: billBody(), newSupplier: { name: "PRAJAPATI BOOK SALES" }, confirmNewSupplier: true,
      file: { fileName: "bill.exe", mimeType: "application/x-msdownload", contentBase64: "aGVsbG8=" },
    });
    expect(answer.statusCode).toBe(400);
    expect(answer.json<{ error: string }>().error).toContain("not allowed");
    expect(counts()).toEqual([0, 0, 0, 0]);
  });

  it("leaves nothing behind when the bill itself is refused (no lines)", async () => {
    const answer = await post("/bills/scan/save", {
      kind: "bill", bill: billBody({ lines: [] }), newSupplier: { name: "PRAJAPATI BOOK SALES" }, confirmNewSupplier: true, file,
    });
    expect(answer.statusCode).toBe(400);
    expect(counts()).toEqual([0, 0, 0, 0]);
  });

  it("refuses supplierId together with newSupplier, and a missing document", async () => {
    expect((await post("/bills/scan/save", { kind: "bill", bill: billBody({ supplierId: "x" }), newSupplier: { name: "A" }, confirmNewSupplier: true, file })).statusCode).toBe(400);
    expect((await post("/bills/scan/save", { kind: "bill", file })).statusCode).toBe(400);
    expect(counts()).toEqual([0, 0, 0, 0]);
  });
});

/** Make every network door throw; the scan must still work. Returns how many times one was tried. */
function blockNetwork(): { attempts: () => number } {
  let attempts = 0;
  const refuse = (): never => {
    attempts += 1;
    throw new Error("network access is not allowed in this test");
  };
  vi.stubGlobal("fetch", refuse);
  vi.spyOn(http, "request").mockImplementation(refuse);
  vi.spyOn(https, "request").mockImplementation(refuse);
  vi.spyOn(http, "get").mockImplementation(refuse);
  vi.spyOn(https, "get").mockImplementation(refuse);
  return { attempts: () => attempts };
}

describe("offline guarantees", () => {
  it("reads a text-layer PDF with the network blocked", async () => {
    const network = blockNetwork();
    expect((await scanPdf()).statusCode).toBe(200);
    expect(network.attempts()).toBe(0);
  });

  it.skipIf(!modelAvailable)("reads a PICTURE with OCRia, installing the model from the app folder, with the network blocked", async () => {
    const store = fs.mkdtempSync(path.join(os.tmpdir(), "bb-ocr-store-"));
    const previous = process.env["LITEPARSE_MODEL_DIR"];
    process.env["LITEPARSE_MODEL_DIR"] = store;
    const network = blockNetwork();
    try {
      const answer = await post("/bills/scan", { businessId, fileName: "hf-thermal.jpg", mimeType: "image/jpeg", contentBase64: jpgBase64 });
      expect(answer.statusCode).toBe(200);
      const body = answer.json<ScanAnswer>();
      expect(body.source).toBe("ocr");
      expect(body.proposal.supplierName.value).toBe("NAVKAR SUPPLIERS");
      expect(body.proposal.supplierInvoiceNumber.value).toBe("GST-2247");
      expect(body.proposal.totalPaise.value).toBe(9100900);
      expect(network.attempts()).toBe(0);
    } finally {
      if (previous === undefined) delete process.env["LITEPARSE_MODEL_DIR"];
      else process.env["LITEPARSE_MODEL_DIR"] = previous;
      fs.rmSync(store, { recursive: true, force: true });
    }
  }, 120000);

  it("gives a plain error - no Tesseract fallback, no download - when the OCR model is missing", async () => {
    const emptyFolder = fs.mkdtempSync(path.join(os.tmpdir(), "bb-ocr-empty-"));
    const missingApp = buildApi(repository, {
      __unsafeDisableAuthForTests: true,
      attachmentStorageRoot: storageRoot,
      ocrReadOptions: { modelFolder: emptyFolder, installedModels: () => [] },
    });
    const network = blockNetwork();
    try {
      const answer = await missingApp.inject({
        method: "POST",
        url: "/bills/scan",
        payload: { businessId, fileName: "hf-thermal.jpg", mimeType: "image/jpeg", contentBase64: jpgBase64 },
      });
      expect(answer.statusCode).toBe(400);
      expect(answer.json<{ error: string }>().error).toMatch(/OCR model is not installed/);
      expect(answer.json<{ error: string }>().error).toMatch(/Nothing was downloaded/);
      expect(network.attempts()).toBe(0);
    } finally {
      await missingApp.close();
      fs.rmSync(emptyFolder, { recursive: true, force: true });
    }
  });
});

describe("Gujarati titles: the second read (owner ruling S24-2)", () => {
  const gujaratiPng = fs.readFileSync(path.join(fixtures, "gujarati-book-bill.png")).toString("base64");
  const tessdataPresent = fs.existsSync(path.join(defaultTessdataFolderForTests(), "eng.traineddata")) &&
    fs.existsSync(path.join(defaultTessdataFolderForTests(), "guj.traineddata"));

  function defaultTessdataFolderForTests(): string {
    return process.env["BOOK_BUDDHA_TESSDATA_DIR"] ?? path.join(path.dirname(defaultModelFolder()), "tessdata");
  }

  it.skipIf(!modelAvailable)("without the language data it skips the second read, warns, makes NO network call and keeps the OCRia read", async () => {
    const store = fs.mkdtempSync(path.join(os.tmpdir(), "bb-ocr-store-"));
    const emptyTessdata = fs.mkdtempSync(path.join(os.tmpdir(), "bb-tess-empty-"));
    const previous = process.env["LITEPARSE_MODEL_DIR"];
    process.env["LITEPARSE_MODEL_DIR"] = store;
    const guarded = buildApi(repository, {
      __unsafeDisableAuthForTests: true,
      attachmentStorageRoot: storageRoot,
      ocrReadOptions: { tessdataFolder: emptyTessdata },
    });
    const network = blockNetwork();
    try {
      const answer = await guarded.inject({
        method: "POST",
        url: "/bills/scan",
        payload: { businessId, fileName: "gujarati-book-bill.png", mimeType: "image/png", contentBase64: gujaratiPng },
      });
      expect(answer.statusCode).toBe(200);
      const body = answer.json<ScanAnswer>();
      expect(body.source).toBe("ocr");
      expect(body.warnings).toContain("Gujarati titles not double-checked: language data not installed");
      expect(body.proposal.lines).toHaveLength(4);
      expect(body.proposal.extraChargePaise.value).toBe(6000);
      const gujaratiLines = body.proposal.lines.filter((line) => /[઀-૿]/.test(line.description.value));
      expect(gujaratiLines.length).toBeGreaterThan(0);
      for (const line of gujaratiLines) expect(line.description.sure).toBe(false);
      expect(body.proposal.totalPaise.value).toBe(134500);
      expect(network.attempts()).toBe(0);
    } finally {
      await guarded.close();
      if (previous === undefined) delete process.env["LITEPARSE_MODEL_DIR"];
      else process.env["LITEPARSE_MODEL_DIR"] = previous;
      fs.rmSync(store, { recursive: true, force: true });
      fs.rmSync(emptyTessdata, { recursive: true, force: true });
    }
  }, 120000);

  it.skipIf(!modelAvailable || !tessdataPresent)("with the language data installed it takes the Gujarati titles from the Tesseract read", async () => {
    const answer = await post("/bills/scan", { businessId, fileName: "gujarati-book-bill.png", mimeType: "image/png", contentBase64: gujaratiPng });
    expect(answer.statusCode).toBe(200);
    expect(answer.json<ScanAnswer>().warnings).not.toContain("Gujarati titles not double-checked: language data not installed");
  }, 180000);
});
