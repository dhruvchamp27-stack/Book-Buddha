import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { AccountingRepository } from "../database/repository.js";
import { todayAt } from "../database/test-clock.js";
import { buildExport, type ExportScope } from "./exports.js";
import { PDF_REPORT_TITLES, formatDisplayMoney, formatRs, isPdfReport, pdfSafe, renderReportPdf, type PdfReportDataset } from "./pdf-report.js";

/** Q16-d: PDFs are written uncompressed; page text is the string operands of the text operators. */
function pdfText(pdf: Buffer): string {
  const raw = pdf.toString("latin1");
  const hex = (h: string): string => Buffer.from(h, "hex").toString("latin1");
  const runs: string[] = [];
  // Helvetica text is written as [<hex> kern <hex> ...] TJ (kerning splits a word) or <hex> Tj: one run each.
  for (const m of raw.matchAll(/\[((?:[^\]]*))\]\s*TJ|<([0-9a-fA-F]+)>\s*Tj/g)) {
    if (m[2] !== undefined) runs.push(hex(m[2]));
    else runs.push([...(m[1] ?? "").matchAll(/<([0-9a-fA-F]*)>/g)].map((x) => hex(x[1] ?? "")).join(""));
  }
  return runs.join(" | ");
}

describe("pdf helpers", () => {
  it("formats amounts in Rs with Indian grouping and never prints the rupee sign", () => {
    expect(formatRs("1234567.50")).toBe("Rs 12,34,567.50");
    expect(formatRs("-12.00")).toBe("-Rs 12.00");
    expect(formatRs("999.00")).toBe("Rs 999.00");
    expect(pdfSafe("₹ 5.00 and ₹5")).toBe("Rs 5.00 and Rs 5");
  });
  it("knows exactly the twenty reports (the nine of Q16-b, the seven of Phase 9, the three display-column statements of 9.8b and the subscription reconciliation)", () => {
    expect(Object.keys(PDF_REPORT_TITLES)).toHaveLength(20);
    expect(isPdfReport("items")).toBe(false);
    expect(isPdfReport("trial-balance")).toBe(true);
  });
});

describe("report PDFs", () => {
  let repository: AccountingRepository;
  let customerId: string;
  beforeAll(() => {
    repository = new AccountingRepository(":memory:", todayAt("2026-06-30"));
    const companyId = repository.createCompany({ name: "Acme Books", accountingBasis: "ACCRUAL" });
    const businessId = repository.createBusiness({ companyId, name: "Biz" });
    customerId = repository.createCustomer({ companyId, name: "Greenfield School", numberingCategory: "SCH" });
    const itemId = repository.createItem({ companyId, name: "Atlas", unit: "each", sellingPricePaise: 123450 });
    repository.saveDraft({
      id: "inv1", number: "INV-1", businessId, customerId, invoiceDate: "2026-06-15", status: "DRAFT", paymentAccount: "RECEIVABLES",
      lines: [{ itemId, description: "Atlas", quantity: 2, unitPricePaise: 123450 }],
    });
    repository.finalizeInvoice("inv1");
  });
  afterAll(() => repository.close());

  const scopeFor = (dataset: PdfReportDataset): ExportScope => (dataset === "customer-statement" ? { customerId } : {});

  /** Which cell of the exported table carries the key total, per report. */
  const keyTotal = (dataset: PdfReportDataset, table: ReturnType<typeof buildExport>): string => {
    const row = table.rows.find((r) => r.some((c) => /^(total|net profit|closing balance)/i.test(c.trim()) || /^total$/i.test(c)));
    if (row === undefined) return "";
    const amounts = row.filter((c) => /^-?\d+\.\d{2}$/.test(c));
    return amounts[amounts.length - 1] ?? "";
  };

  // The Phase 9 PDFs are exercised end to end in src/api/phase9-backend.test.ts.
  const PHASE_9_PDFS = ["supplier-balance-detail", "cash-flow", "general-ledger", "transaction-detail", "supplier-statement", "receivables-ageing", "payables-ageing"];
  for (const dataset of (Object.keys(PDF_REPORT_TITLES) as PdfReportDataset[]).filter((d) => !PHASE_9_PDFS.includes(d))) {
    it(`${dataset}: a well-formed PDF with the title, Rs, no rupee sign and its total`, async () => {
      const table = buildExport(repository, dataset, scopeFor(dataset));
      const pdf = await renderReportPdf({
        title: PDF_REPORT_TITLES[dataset], companyName: "Acme Books", periodLabel: "As at 2026-06-30", table, dataset, compress: false,
      });
      expect(pdf.subarray(0, 4).toString("latin1")).toBe("%PDF");
      expect(pdf.toString("latin1").trimEnd().endsWith("%%EOF")).toBe(true);
      const text = pdfText(pdf);
      expect(text).toContain(PDF_REPORT_TITLES[dataset]);
      expect(text).toContain("Acme Books");
      expect(text).toContain("As at 2026-06-30");
      expect(text).toContain("Page 1 of 1");
      expect(text).toContain("Rs ");
      expect(pdf.toString("latin1")).not.toContain("₹");
      expect(pdf.toString("utf8")).not.toContain("₹");
      const total = keyTotal(dataset, table);
      if (dataset === "trial-balance") {
        expect(text).toContain("Total"); // the export itself carries the Total row (S21-2); the PDF must not double it
        expect(table.rows.filter((r) => r[0] === "Total")).toHaveLength(1);
        const debit = table.rows.filter((r) => r[0] !== "Total").reduce((sum, r) => sum + Math.round(Number(r[1] || "0") * 100), 0);
        expect(debit).toBeGreaterThan(0);
        expect(text).toContain(formatRs(`${Math.floor(debit / 100)}.${String(debit % 100).padStart(2, "0")}`));
      } else if (total !== "") {
        expect(text).toContain(formatRs(total));
      } else {
        expect(text).toContain("Total");
      }
    });
  }

  it("the profit and loss PDF carries the net profit row", async () => {
    const table = buildExport(repository, "profit-and-loss", {});
    const pdf = await renderReportPdf({ title: "Profit and Loss", companyName: "Acme Books", periodLabel: "x", table, dataset: "profit-and-loss", compress: false });
    expect(pdfText(pdf)).toContain("Net profit");
  });

  it("a long report runs to 2+ pages and repeats its heading row on each", async () => {
    const rows = Array.from({ length: 140 }, (_, i) => [`Account ${i + 1}`, `${i + 1}.00`, ""]);
    const table = { columns: ["Account", "Debit", "Credit"], rows, nonTextColumns: [1, 2] };
    const pdf = await renderReportPdf({ title: "Trial Balance", companyName: "Acme Books", periodLabel: "As at 2026-06-30", table, dataset: "trial-balance", compress: false });
    const text = pdfText(pdf);
    const pages = Number(/Page 1 of (\d+)/.exec(text)?.[1] ?? "0");
    expect(pages).toBeGreaterThanOrEqual(2);
    expect(text).toContain(`Page ${pages} of ${pages}`);
    // The heading row words appear once per page: count the "Debit" headings.
    expect((text.match(/\bDebit\b/g) ?? []).length).toBeGreaterThanOrEqual(pages);
    // 140 rows of 1..140 sum to 9870.00 in the computed total.
    expect(text).toContain(formatRs("9870.00"));
  });
});

describe("9.8b+ PDF display choices", () => {
  const table = {
    columns: ["Section", "Account", "Amount"],
    rows: [["Income", "Sales", "138500.00"], ["Income", "Refunds", "-1234.50"], ["Cost of sales", "Paper", ""], ["Total", "Total income", "137265.50"]],
    nonTextColumns: [2],
  };
  const render = (display?: Parameters<typeof renderReportPdf>[0]["display"], footerInfo?: { date: string; time: string; basis?: string }) =>
    renderReportPdf({
      title: "Profit and Loss", companyName: "Acme Books", periodLabel: "As at 2026-06-30", table, dataset: "profit-and-loss", compress: false,
      ...(display === undefined ? {} : { display }), ...(footerInfo === undefined ? {} : { footerInfo }),
    }).then(pdfText);

  it("no display (or an empty one) prints exactly what the PDF always printed", async () => {
    const plain = await render();
    expect(plain).toContain("Rs 1,38,500.00");
    expect(plain).toContain("-Rs 1,234.50");
    expect(plain).not.toContain("Figures");
    expect(plain.indexOf("Profit and Loss")).toBeLessThan(plain.indexOf("Acme Books"));
    expect(await render({})).toBe(plain);
  });

  it("divide by 1000 and whole rupees change the text only, and add the two footer lines", async () => {
    const text = await render({ divideBy1000: true, decimals: "whole" });
    expect(text).toContain("Rs 139");
    expect(text).not.toContain("1,38,500");
    expect(text).toContain("Figures in thousands");
    expect(text).toContain("Figures rounded");
    expect(formatDisplayMoney("138500.00", { divideBy1000: true, decimals: "two" })).toBe("Rs 138.50");
    const whole = await render({ decimals: "whole" });
    expect(whole).toContain("Rs 1,38,500");
    expect(whole).toContain("Figures rounded");
    expect(whole).not.toContain("Figures in thousands");
    expect(table.rows[0]![2]).toBe("138500.00"); // the figure itself is never touched
  });

  it("negative style: minus, brackets, trailing; no rupee sign", async () => {
    expect(await render({ negativeStyle: "minus" })).toContain("Rs -1,234.50");
    expect(await render({ negativeStyle: "brackets" })).toContain("Rs (1,234.50)");
    expect(await render({ negativeStyle: "trailing" })).toContain("Rs 1,234.50-");
    const bare = await render({ showRupeeSign: false, negativeStyle: "brackets" });
    expect(bare).toContain("(1,234.50)");
    expect(bare).not.toContain("Rs ");
  });

  it("empty cells, section titles, header and footer choices", async () => {
    expect(await render({ emptyCells: "dash" })).toContain("| - |");
    const text = await render(
      { sectionTitles: { income: "Revenue", "cost-of-sales": "Direct costs" }, headerTitle: false, headerOrder: "company-first", footerDate: true, footerTime: true, footerBasis: true },
      { date: "12 Dec 2026", time: "15:04", basis: "Accrual" },
    );
    expect(text).toContain("Revenue");
    expect(text).toContain("Direct costs");
    expect(text).not.toContain("Income");
    expect(text).not.toContain("Profit and Loss");
    expect(text).toContain("Printed 12 Dec 2026 15:04 | Basis: Accrual");
    const order = await render({ headerOrder: "company-first" });
    expect(order.indexOf("Acme Books")).toBeLessThan(order.indexOf("Profit and Loss"));
  });
});
