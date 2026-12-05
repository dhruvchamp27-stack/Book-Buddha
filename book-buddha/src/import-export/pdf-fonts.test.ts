import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { pdfSafe, renderReportPdf, splitScriptRuns } from "./pdf-report.js";

const table = (customer: string) => ({
  columns: ["Customer", "Outstanding"],
  rows: [[customer, "1234.50"], ["Total", "1234.50"]],
  nonTextColumns: [1],
});
const build = (customer: string) =>
  renderReportPdf({ title: "Customer Balance Detail", companyName: "Acme Books", periodLabel: "As at 30 Jun 2026", table: table(customer), compress: false });

/** Hex glyph strings the page writes with a given font resource, in order. */
function glyphStrings(pdf: Buffer): string[] {
  const raw = pdf.toString("latin1");
  return [...raw.matchAll(/<([0-9a-fA-F]{2,})>\s*Tj|\[((?:<[0-9a-fA-F]*>|[-\d.\s])*)\]\s*TJ/g)].map((m) =>
    m[1] ?? [...(m[2] ?? "").matchAll(/<([0-9a-fA-F]*)>/g)].map((x) => x[1]).join(""));
}

/** Glyph ids of the customer cell: the first string whose ids start at the subset's first glyph (0001). */
const glyphsFor = (pdf: Buffer): string[] => {
  const hex = glyphStrings(pdf).find((h) => h.startsWith("0001")) ?? "";
  return hex.match(/.{4}/g) ?? [];
};
const devanagariGlyphs = glyphsFor;

describe("pdf fonts for Hindi and Gujarati (S22)", () => {
  it("keeps Devanagari and Gujarati text instead of turning it into '?'", () => {
    expect(pdfSafe("आशा पुस्तक भंडार")).toBe("आशा पुस्तक भंडार");
    expect(pdfSafe("ગુજરાત બુક્સ")).toBe("ગુજરાત બુક્સ");
    expect(pdfSafe("日本")).toBe("??");
  });
  it("splits mixed text into one run per script", () => {
    expect(splitScriptRuns("Asha आशा Books")).toEqual([
      { text: "Asha ", script: "latin" },
      { text: "आशा ", script: "devanagari" },
      { text: "Books", script: "latin" },
    ]);
    expect(splitScriptRuns("123")).toEqual([{ text: "123", script: "latin" }]);
  });
  it("embeds Noto Sans Devanagari for a Hindi customer name", async () => {
    const pdf = await build("आशा पुस्तक भंडार");
    const raw = pdf.toString("latin1");
    expect(raw).toMatch(/\/BaseFont \/[A-Z]{6}\+NotoSansDevanagari-Regular/);
    expect(raw).not.toMatch(/NotoSansGujarati/);
    // Shaping: 16 code points print as 15 glyphs (the virama in "स्त" becomes the half-form of "स").
    expect(devanagariGlyphs(pdf)).toHaveLength(15);
  });
  it("shapes conjuncts and matras (fewer glyphs than code points)", async () => {
    // "क्ष" (3 code points) and "कि" (2 code points, the i-matra is reordered) are single clusters.
    expect(devanagariGlyphs(await build("क्ष")).length).toBeLessThan(3);
    expect(devanagariGlyphs(await build("कि")).length).toBeLessThanOrEqual(2);
    expect(devanagariGlyphs(await build("क्ष")).length).toBe(1);
    expect(glyphsFor(await build("ક્ષ"))).toHaveLength(1);
    expect(glyphsFor(await build("ગુજરાત બુક્સ")).length).toBeLessThan([..."ગુજરાત બુક્સ"].length);
  });
  it("prints a mixed Latin / Hindi / Gujarati name with all three fonts and does not throw", async () => {
    const pdf = await build("Asha आशा ગુજરાત Books");
    const raw = pdf.toString("latin1");
    expect(raw).toMatch(/NotoSansDevanagari-Regular/);
    expect(raw).toMatch(/NotoSansGujarati-Regular/);
    expect(raw).toMatch(/Helvetica/);
  });
  it("writes a sample PDF for a visual check", async () => {
    const out = process.env["PDF_FONTS_SAMPLE"];
    if (out === undefined) return;
    const pdf = await renderReportPdf({
      title: "Customer Balance Detail", companyName: "Acme Books", periodLabel: "As at 30 Jun 2026",
      table: {
        columns: ["Customer", "Outstanding"],
        rows: [["आशा पुस्तक भंडार", "1234.50"], ["ગુજરાત બુક્સ", "88.00"], ["Asha आशा ગુજરાત Books", "5.25"], ["क्षत्रिय किताब घर", "70.00"], ["Total", "1397.75"]],
        nonTextColumns: [1],
      },
    });
    mkdirSync(path.dirname(out), { recursive: true });
    writeFileSync(out, pdf);
    expect(pdf.subarray(0, 4).toString("latin1")).toBe("%PDF");
  });
  it("embeds Noto Sans Gujarati for a Gujarati customer name", async () => {
    const pdf = await build("ગુજરાત બુક્સ");
    expect(pdf.toString("latin1")).toMatch(/\/BaseFont \/[A-Z]{6}\+NotoSansGujarati-Regular/);
  });
});
