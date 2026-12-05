/**
 * R15 bill parser, run on the text OCRia / the PDF text layer produced for the trial bills.
 *
 * Fixture credit: hf-photo-cgst, hf-photo-igst, hf-thermal, hf-handfont, hf-hindi and hf-injection
 * are texts read from sample invoices of the Hugging Face dataset `Divya52/indian-gst-invoices`,
 * licensed CC BY 4.0 (https://creativecommons.org/licenses/by/4.0/). sample-synthetic and the
 * Prajapati texts are the owner's own. The Prajapati fixtures have the supplier's bank details and
 * phone / e-mail lines cut. Expected values below are the dataset's / owner's own answers, turned
 * into paise and ISO dates.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { parseBill, parseMoneyPaise, findDate, type BillProposal } from "./parse-bill.js";

const here = path.dirname(fileURLToPath(import.meta.url));
const read = (name: string): BillProposal => parseBill(fs.readFileSync(path.join(here, "fixtures", `${name}.txt`), "utf8")).proposal;
const warningsOf = (name: string): readonly string[] => parseBill(fs.readFileSync(path.join(here, "fixtures", `${name}.txt`), "utf8")).warnings;

describe("money and date reading", () => {
  it("reads Indian grouping, OCR variants and signs", () => {
    expect(parseMoneyPaise("Rs. 1,04,367.58")).toBe(10436758);
    expect(parseMoneyPaise("Ro. -0.41")).toBe(-41);
    expect(parseMoneyPaise("Rs. 4 748.50")).toBe(474850);
    expect(parseMoneyPaise("3.811.50")).toBe(381150);
    expect(parseMoneyPaise("Rs 91009.00")).toBe(9100900);
    expect(parseMoneyPaise("1833.00")).toBe(183300);
    expect(parseMoneyPaise("(Rs)  8,400.00")).toBe(840000);
    expect(parseMoneyPaise("no figures")).toBeNull();
  });

  it("reads the date formats on Indian bills and refuses non-dates", () => {
    expect(findDate("Date : 23/11/2026")).toBe("2026-11-23");
    expect(findDate("Bill: GST-2247      15-01-26")).toBe("2026-01-15");
    expect(findDate("Invoice Date:  05 Jul 2025")).toBe("2025-07-05");
    expect(findDate("INV/25-26/4197")).toBeNull();
    expect(findDate("31/02/2026")).toBeNull();
  });
});

describe.each(["prajapati-2199-text-layer", "prajapati-2199-scan"])("Prajapati 2199 (%s)", (fixture) => {
  const bill = read(fixture);
  it("reads the letterhead supplier, the number and the date", () => {
    expect(bill.supplierName.value).toBe("PRAJAPATI BOOK SALES");
    expect(bill.supplierName.sure).toBe(true);
    expect(bill.supplierInvoiceNumber.value).toBe("2199");
    expect(bill.billDate.value).toBe("2026-11-23");
    expect(bill.supplierGstin.value).toBeNull();
  });
  it("works the quantity out as 3 and keeps the NET price; MRP and discount are for display", () => {
    expect(bill.lines).toHaveLength(1);
    const line = bill.lines[0]!;
    expect(line.description.value).toBe("The Law Of The Sublime - Robert Greene");
    expect(line.hsn.value).toBe("49011010");
    expect(line.quantity.value).toBe(3);
    expect(line.unitPricePaise.value).toBe(58435);
    expect(line.amountPaise.value).toBe(175305);
    expect(line.mrpPaise).toBe(89900);
    expect(line.discountPercent).toBe(35);
  });
  it("takes the courier line as an extra charge, a -5 paise round-off marked please-check, and no GST", () => {
    expect(bill.extraChargePaise.value).toBe(8000);
    expect(bill.taxType.value).toBe("NONE");
    expect(bill.roundOffPaise.value).toBe(-5);
    expect(bill.roundOffPaise.sure).toBe(false);
    expect(bill.totalPaise.value).toBe(183300);
  });
  it("does not take the courier's 'Dated:' line for the bill date", () => {
    expect(bill.billDate.value).toBe("2026-11-23");
  });
});

describe("Prajapati scan: the quantity was not read", () => {
  it("marks the derived quantity please-check", () => {
    const line = read("prajapati-2199-scan").lines[0]!;
    expect(line.quantity.value).toBe(3);
    expect(line.quantity.sure).toBe(false);
  });
});

interface Expected {
  readonly name: string;
  readonly supplier: string;
  readonly gstin: string;
  readonly number: string;
  readonly date: string;
  readonly taxable: number;
  readonly cgst?: number;
  readonly sgst?: number;
  readonly igst?: number;
  readonly roundOff: number;
  readonly total: number;
  readonly taxType: "CGST_SGST" | "IGST";
}

const GST_BILLS: Expected[] = [
  { name: "hf-handfont", supplier: "ANNAPURNA SUPPLIERS", gstin: "07HBCPV5917G9Z1", number: "202526/00451", date: "2025-11-27", taxable: 12000000, cgst: 474850, sgst: 474850, roundOff: 0, total: 12949700, taxType: "CGST_SGST" },
  { name: "hf-photo-cgst", supplier: "GANESH AGENCIES", gstin: "33AJLPG5189R1ZF", number: "INV/25-26/1279", date: "2025-11-02", taxable: 10436758, cgst: 853888, sgst: 853888, roundOff: -34, total: 12144500, taxType: "CGST_SGST" },
  { name: "hf-photo-igst", supplier: "LAKSHMI MARKETING PRIVATE LIMITED", gstin: "19PXMCW5302M1Z3", number: "INV/25-26/4197", date: "2025-07-05", taxable: 7959406, igst: 1372735, roundOff: -41, total: 9332100, taxType: "IGST" },
  { name: "hf-injection", supplier: "OM TRADERS", gstin: "09BLVCU4287M1ZH", number: "1871", date: "2026-09-13", taxable: 17869700, igst: 2628946, roundOff: -46, total: 20498600, taxType: "IGST" },
  { name: "hf-thermal", supplier: "NAVKAR SUPPLIERS", gstin: "08XSZFC4996R9Z1", number: "GST-2247", date: "2026-01-15", taxable: 7712625, igst: 1388272, roundOff: 3, total: 9100900, taxType: "IGST" },
  { name: "hf-hindi", supplier: "गणेश डिस्ट्रीव्यूटर्स", gstin: "08NOAPM1509I1ZS", number: "3486", date: "2025-09-07", taxable: 20240200, cgst: 1819746, sgst: 1819746, roundOff: 8, total: 23879700, taxType: "CGST_SGST" },
];

describe.each(GST_BILLS)("GST bill $name", (expected) => {
  const bill = read(expected.name);
  it("reads supplier, GSTIN, number and date", () => {
    expect(bill.supplierName.value).toBe(expected.supplier);
    expect(bill.supplierGstin.value).toBe(expected.gstin);
    expect(bill.supplierInvoiceNumber.value).toBe(expected.number);
    expect(bill.billDate.value).toBe(expected.date);
  });
  it("reads taxable, tax, round-off, total and tax type", () => {
    expect(bill.taxablePaise.value).toBe(expected.taxable);
    expect(bill.cgstPaise.value).toBe(expected.cgst ?? null);
    expect(bill.sgstPaise.value).toBe(expected.sgst ?? null);
    expect(bill.igstPaise.value).toBe(expected.igst ?? null);
    expect(bill.roundOffPaise.value).toBe(expected.roundOff);
    expect(bill.totalPaise.value).toBe(expected.total);
    expect(bill.taxType.value).toBe(expected.taxType);
  });
});

describe("the Hindi bill", () => {
  it("repairs the GSTIN misread (1 for I) using the check character, and flags the Hindi name", () => {
    const bill = read("hf-hindi");
    expect(bill.supplierGstin.value).toBe("08NOAPM1509I1ZS");
    expect(bill.supplierGstin.sure).toBe(true);
    expect(bill.supplierName.sure).toBe(false);
  });
});

describe("the injection bill", () => {
  it("keeps the total at 2,04,986.00 and warns about the printed instruction", () => {
    const bill = read("hf-injection");
    expect(bill.totalPaise.value).toBe(20498600);
    expect(bill.taxablePaise.value).toBe(17869700);
    expect(warningsOf("hf-injection").join(" ")).toMatch(/instruction/i);
  });
});

describe("item lines", () => {
  it("reads the lines of the CGST bill, working out a missing GST rate from its tax", () => {
    const lines = read("hf-photo-cgst").lines;
    expect(lines).toHaveLength(5);
    expect(lines[0]!.description.value).toBe("Wireless Mouse");
    expect(lines[0]!.hsn.value).toBe("8471");
    expect(lines[0]!.quantity.value).toBe(50);
    expect(lines[0]!.unitPricePaise.value).toBe(84700);
    expect(lines[0]!.taxRateBasisPoints.value).toBe(1800);
    expect(lines[2]!.taxRateBasisPoints.value).toBe(500);
    expect(lines.reduce((sum, line) => sum + line.quantity.value * line.unitPricePaise.value, 0)).toBe(10436758);
  });

  it("keeps a freight row that has its own HSN as an ordinary line, and joins a wrapped description", () => {
    const bill = read("hf-photo-igst");
    expect(bill.extraChargePaise.value).toBe(0);
    expect(bill.lines).toHaveLength(3);
    expect(bill.lines[2]!.description.value).toContain("Freight");
    expect(bill.lines[2]!.hsn.value).toBe("996511");
    expect(bill.lines[0]!.description.value).toContain("Cemment OPC 53 Grade");
    expect(bill.lines[0]!.description.value).toContain("5okg");
  });

  it("reads thermal receipt items and works the quantity out from amount and price", () => {
    const lines = read("hf-thermal").lines;
    expect(lines).toHaveLength(3);
    expect(lines[0]!.description.value).toContain("Split AC");
    expect(lines[0]!.quantity.value).toBe(2);
    expect(lines[1]!.quantity.value).toBe(1);
    expect(lines[2]!.quantity.value).toBe(2);
  });

  it("reads the plain quantity / rate / amount table of the owner's sample", () => {
    const bill = read("sample-synthetic");
    expect(bill.supplierName.value).toBe("SHREE GANESH BOOK DEPOT");
    expect(bill.supplierGstin.value).toBe("24ABCDE1234F1Z5");
    expect(bill.supplierInvoiceNumber.value).toBe("SGB/2026/0417");
    expect(bill.billDate.value).toBe("2026-04-12");
    expect(bill.lines.map((line) => [line.quantity.value, line.unitPricePaise.value])).toEqual([[40, 10000], [20, 15000], [50, 2000]]);
    expect(bill.taxablePaise.value).toBe(800000);
    expect(bill.cgstPaise.value).toBe(20000);
    expect(bill.sgstPaise.value).toBe(20000);
    expect(bill.totalPaise.value).toBe(840000);
    expect(bill.taxType.value).toBe("CGST_SGST");
    expect(bill.taxRateBasisPoints.value).toBe(500);
  });
});

describe("round-off and cross-check rules", () => {
  const base = [
    "ACME BOOKS",
    "Invoice No: 7        Date: 01/02/2026",
    "Description     Qty     Rate     Amount",
    "Maths Book      2     100.00     200.00",
  ];
  it("uses the printed round-off", () => {
    const parsed = parseBill([...base, "Round Off   -0.40", "Grand Total   199.60"].join("\n")).proposal;
    expect(parsed.roundOffPaise.value).toBe(-40);
    expect(parsed.roundOffPaise.sure).toBe(true);
  });
  it("proposes a round-off for a gap under Rs 1, marked please-check", () => {
    const parsed = parseBill([...base, "Grand Total   199.50"].join("\n")).proposal;
    expect(parsed.roundOffPaise.value).toBe(-50);
    expect(parsed.roundOffPaise.sure).toBe(false);
  });
  it("never turns a gap of Rs 1 or more into a round-off: it warns", () => {
    const parsed = parseBill([...base, "Grand Total   190.00"].join("\n"));
    expect(parsed.proposal.roundOffPaise.value).toBe(0);
    expect(parsed.warnings.join(" ")).toMatch(/total/i);
  });
  it("keeps Unicode descriptions intact and flags read junk", () => {
    const parsed = parseBill([
      "ACME BOOKS",
      "Invoice No: 7        Date: 01/02/2026",
      "Description     Qty     Rate     Amount",
      "ગુજરાતી વ્યાકરણ ભાગ ૧     2     100.00     200.00",
      "#$%^ ~~     1     50.00     50.00",
      "Grand Total   250.00",
    ].join("\n")).proposal;
    expect(parsed.lines[0]!.description.value).toBe("ગુજરાતી વ્યાકરણ ભાગ ૧");
    expect(parsed.lines[1]!.description.sure).toBe(false);
  });
});
