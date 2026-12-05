/**
 * R15 round 2: a value the parser cannot prove must not be marked "sure". Each case below takes a
 * trial bill (fixtures credit: see parse-bill.test.ts) and damages ONE figure the way OCR does.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { parseAmountInWords } from "./amount-words.js";
import { findDate, parseBill } from "./parse-bill.js";

const here = path.dirname(fileURLToPath(import.meta.url));
const text = (name: string): string => fs.readFileSync(path.join(here, "fixtures", `${name}.txt`), "utf8");
const damaged = (name: string, from: string, to: string): string => {
  const source = text(name);
  if (!source.includes(from)) throw new Error(`fixture ${name} has no "${from}"`);
  return source.replace(from, to);
};

describe("amount in words (Indian numbering)", () => {
  it.each([
    ["Rupees One Lakh Twenty One Thousand Four Hundred Forty Five", 12144500],
    ["Rupees Two Lakh Four Thousand Nine Hundred Eighty Six", 20498600],
    ["Rupees One Lokh Twenty Nine Thousond Four Hundred Ninety Seven", 12949700],
    ["Rupees One Thousand Eight Hundred Thirty Three", 183300],
    ["Rupees Five Crore Two Lakh", 5020000000],
    ["Rupees Twelve and Fifty Paise", 1250],
    ["Rupees Banana", null],
  ])("%s", (words, paise) => {
    expect(parseAmountInWords(words)).toBe(paise);
  });
});

describe("arithmetic decides what is sure", () => {
  it("an undamaged bill is sure on every figure", () => {
    const bill = parseBill(text("hf-photo-cgst")).proposal;
    for (const f of [bill.taxablePaise, bill.cgstPaise, bill.sgstPaise, bill.roundOffPaise, bill.totalPaise]) expect(f.sure).toBe(true);
  });

  it("a total whose first digit was misread is unsure, and the amount in words supplies the right one", () => {
    const parsed = parseBill(damaged("hf-photo-cgst", "Rs. 1,21,445.00", "Rs. 51,445.00"));
    expect(parsed.proposal.totalPaise.sure).toBe(false);
    expect(parsed.proposal.totalPaise.value).toBe(12144500);
    expect(parsed.proposal.totalPaise.note).toMatch(/words/i);
    expect(parsed.warnings.join(" ")).toMatch(/words/i);
  });

  it("CGST and SGST that lost a leading digit are unsure; the total, confirmed by the words, stays sure", () => {
    const source = text("hf-photo-cgst").replaceAll("Rs. 8,538.88", "Rs. 538.88");
    const bill = parseBill(source).proposal;
    expect(bill.cgstPaise.sure).toBe(false);
    expect(bill.sgstPaise.sure).toBe(false);
    expect(bill.totalPaise.value).toBe(12144500);
    expect(bill.totalPaise.sure).toBe(true);
  });

  it("an IGST read as 6.00 on a thermal receipt is unsure", () => {
    const bill = parseBill(damaged("hf-thermal", "13882.72", "6.00")).proposal;
    expect(bill.igstPaise.value).toBe(600);
    expect(bill.igstPaise.sure).toBe(false);
    expect(bill.totalPaise.sure).toBe(false);
  });

  it("a taxable value missing its first digit is unsure", () => {
    const bill = parseBill(damaged("hf-photo-cgst", "Rs. 1,04,367.58", "Rs. 4,367.58")).proposal;
    expect(bill.taxablePaise.sure).toBe(false);
    expect(bill.taxablePaise.note).toMatch(/lines|total/i);
  });

  it("a tax that is far from lines x rate is unsure", () => {
    const bill = parseBill(damaged("hf-photo-igst", "Rs. 13,727.35", "Rs. 3,727.35")).proposal;
    expect(bill.igstPaise.sure).toBe(false);
  });

  it("CGST that differs from SGST makes both unsure", () => {
    const bill = parseBill(damaged("hf-photo-cgst", "Rs. 8,538.88", "Rs. 6,538.88")).proposal;
    expect(bill.cgstPaise.sure).toBe(false);
    expect(bill.sgstPaise.sure).toBe(false);
  });
});

describe("the round-off is sure only when printed or proved", () => {
  it("0 with no lines and nothing printed is NOT sure", () => {
    const bill = parseBill("SHOP ONE\nInvoice No: 5   Date: 01/02/2026\nGrand Total   250.00").proposal;
    expect(bill.roundOffPaise.value).toBe(0);
    expect(bill.roundOffPaise.sure).toBe(false);
  });
  it("0 is sure when the figures add up exactly", () => {
    const bill = parseBill(
      "SHOP ONE\nInvoice No: 5   Date: 01/02/2026\nDescription     Qty     Rate     Amount\nBook     2     100.00     200.00\nGrand Total   200.00",
    ).proposal;
    expect(bill.roundOffPaise.sure).toBe(true);
  });
});

describe("the supplier name is never an address", () => {
  const receipt = (top: string) => parseBill([top, "GSTIN: 24AAACS1234B1Z6", "TAX INVOICE", "Bill: T1-1681        15-01-26", "To: Someone"].join("\n")).proposal;
  it("does not take a street line with a PIN code, and says so", () => {
    const bill = receipt("      Ring Road, Vadodara - 309072");
    expect(bill.supplierName.value).toBeNull();
    expect(bill.supplierName.sure).toBe(false);
  });
  it("skips an address line above the real name but then marks the name unsure", () => {
    const bill = parseBill(["Station Bazaar, Surat 395003", "NAVKAR SUPPLIERS", "GSTIN: 24AAACS1234B1Z6"].join("\n")).proposal;
    expect(bill.supplierName.value).toBe("NAVKAR SUPPLIERS");
    expect(bill.supplierName.sure).toBe(false);
  });
  it("keeps a plain letterhead sure", () => {
    expect(receipt("NAVKAR SUPPLIERS").supplierName).toMatchObject({ value: "NAVKAR SUPPLIERS", sure: true });
  });
});

describe("bill numbers with look-alike glyphs", () => {
  const numberOf = (value: string) =>
    parseBill(`SHOP ONE\nInvoice No: ${value}   Date: 01/02/2026\nDescription     Qty     Rate     Amount\nBook     2     100.00     200.00\nTotal 200.00`).proposal.supplierInvoiceNumber;
  it.each(["T1-1681", "TI-1681", "A0-77", "SO-9"])("%s is flagged to be checked", (value) => {
    const field = numberOf(value);
    expect(field.value).toBe(value);
    expect(field.sure).toBe(false);
    expect(field.note).toMatch(/1\/I/);
  });
  it.each(["INV/25-26/4197", "GST-2247", "2199", "SGB/2026/0417"])("%s stays sure", (value) => {
    expect(numberOf(value).sure).toBe(true);
  });
});

describe("every date form", () => {
  it.each([
    ["26 Jan 2026"], ["26-Jan-2026"], ["26/01/2026"], ["26.01.2026"], ["2026-01-26"], ["Jan 26, 2026"], ["26th January 2026"], ["26 / 01 / 2026"],
  ])("%s", (form) => {
    expect(findDate(`Date: ${form}`)).toBe("2026-01-26");
  });

  it("finds a date on the line below its label, and one far down the bill", () => {
    const below = parseBill("SHOP ONE\nInvoice Date:\n   26 Jan 2026\nDescription     Qty     Rate     Amount\nBook     2     100.00     200.00\nTotal 200.00").proposal;
    expect(below.billDate.value).toBe("2026-01-26");
    const late = parseBill("SHOP ONE\nDescription     Qty     Rate     Amount\nBook     2     100.00     200.00\nTotal 200.00\nPrinted on 26-01-2026").proposal;
    expect(late.billDate.value).toBe("2026-01-26");
  });
});

describe("multi-line thermal receipts", () => {
  const receipt = [
    "      RAJESH TRADERS",
    "      12 Main Rd, Rajkot 360001",
    "      GSTIN: 24AAACS1234B1Z6",
    "TAX INVOICE",
    "Bill: INV-1681         26-Jan-2026",
    "To: Walk-in customer",
    "Item                                 Amount",
    "",
    "Wireless Optical Mouse",
    "Black Wired",
    "2 PCS x 450.50                       901.00",
    "HSN 8471     GST 18%",
    "Steel Water Bottle 1 Litre 3 NOS x 120.00   360.00",
    "HSN 7323     GST 12%",
    "Notebook A4",
    "PCS x 40.00                           40.00",
    "HSN 4820     GST 12%",
    "=====================================",
    "Taxable Value                       1301.00",
    "IGST                                 210.18",
    "Round Off                             -0.18",
    "TOTAL            Rs 1511.00",
    "Amount in words: Rupees One Thousand Five Hundred Eleven Only",
  ].join("\n");
  const bill = parseBill(receipt).proposal;

  it("reads every line: wrapped descriptions, a quantity sharing the description line, a missing quantity", () => {
    expect(bill.lines.map((line) => [line.description.value, line.quantity.value, line.unitPricePaise.value, line.hsn.value, line.taxRateBasisPoints.value])).toEqual([
      ["Wireless Optical Mouse Black Wired", 2, 45050, "8471", 1800],
      ["Steel Water Bottle 1 Litre", 3, 12000, "7323", 1200],
      ["Notebook A4", 1, 4000, "4820", 1200],
    ]);
  });
  it("and every figure is sure because the arithmetic and the words agree", () => {
    expect(bill.supplierName).toMatchObject({ value: "RAJESH TRADERS", sure: true });
    expect(bill.billDate.value).toBe("2026-01-26");
    expect(bill.taxType.value).toBe("IGST");
    for (const f of [bill.taxablePaise, bill.igstPaise, bill.roundOffPaise, bill.totalPaise]) expect(f.sure).toBe(true);
    expect(bill.totalPaise.value).toBe(151100);
  });
});

describe("a book bill with Gujarati titles (MRP / DIST % / NET / TOTAL, made up for this test)", () => {
  // gujarati-book-bill.pdf / .png were made with pdfkit and Noto Sans Gujarati; the .txt is what OCRia read from the PNG.
  const parsed = parseBill(text("gujarati-book-bill"));
  const bill = parsed.proposal;

  it("reads every row even where OCRia dropped the QTY cell, working the quantity out from total / net", () => {
    expect(bill.lines).toHaveLength(4);
    expect(bill.lines.map((line) => [line.quantity.value, line.unitPricePaise.value, line.amountPaise.value, line.mrpPaise, line.discountPercent])).toEqual([
      [4, 9000, 36000, 12000, 25],
      [5, 6000, 30000, 7500, 20],
      [12, 3600, 43200, 4000, 10],
      [3, 6435, 19305, 9900, 35],
    ]);
    expect(bill.lines[1]!.quantity.sure).toBe(false);
    expect(bill.lines[0]!.description.value).toContain("ગુજરાતી");
  });

  it("takes the courier line as an extra charge and proposes the unprinted round-off as please-check", () => {
    expect(bill.supplierName).toMatchObject({ value: "KALPANA PUSTAK BHANDAR", sure: true });
    expect(bill.supplierInvoiceNumber.value).toBe("5471");
    expect(bill.billDate.value).toBe("2026-12-18");
    expect(bill.extraChargePaise.value).toBe(6000);
    expect(bill.roundOffPaise).toMatchObject({ value: -5, sure: false });
    expect(bill.totalPaise).toMatchObject({ value: 134500, sure: true });
  });

  it("marks a title garbled into Latin junk as please-check", () => {
    const source = text("gujarati-book-bill").replace("ચિત્રકામ પોથી", "52ạ1 i");
    const garbled = parseBill(source).proposal;
    expect(garbled.lines[3]!.description.value).toBe("52ạ1 i");
    expect(garbled.lines[3]!.description.sure).toBe(false);
    expect(garbled.lines[3]!.quantity.value).toBe(3);
  });
});

describe("a junk supplier name is never sure", () => {
  const nameOf = (top: string) => parseBill([top, "GSTIN: 24AAACS1234B1Z6", "TAX INVOICE", "Bill: INV-77   15-01-26"].join("\n")).proposal.supplierName;
  it.each(["BRRR**", "AB", "###", "SH|RI_TRD~", "BRRR"])("%s", (junk) => {
    expect(nameOf(junk).sure).toBe(false);
    expect(nameOf(junk).note).toMatch(/read error|another script|name/i);
  });
  it("a normal letterhead is still sure", () => {
    expect(nameOf("KPN TRADERS").sure).toBe(true);
  });
});
