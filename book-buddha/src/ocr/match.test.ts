import { describe, expect, it } from "vitest";
import { matchProposal } from "./match.js";
import { parseBill } from "./parse-bill.js";

const bill = parseBill(
  [
    "SHREE BOOKS",
    "GSTIN: 24AAACS1234B1Z6",
    "Invoice No: 5      Date: 01/02/2026",
    "Description     Qty     Rate     Amount",
    "Atlas 9789350090008     2     100.00     200.00",
    "Pencil Box     1     50.00     50.00",
    "Grand Total   250.00",
  ].join("\n"),
).proposal;

const none = { suppliers: [], items: [], findItemsByBarcode: () => [] };

describe("matching a proposal to what is on file", () => {
  it("suggests a new supplier when none matches", () => {
    const matches = matchProposal(bill, none);
    expect(matches.supplier).toBeNull();
    expect(matches.newSupplier).toEqual({ name: "SHREE BOOKS", gstin: "24AAACS1234B1Z6" });
    expect(matches.lines.every((line) => line.pickAnItem)).toBe(true);
  });

  it("matches by GSTIN first, then by name, and never an inactive supplier", () => {
    const suppliers = [
      { id: "s1", name: "Someone else", gstin: "24aaacs1234b1z6", active: true },
      { id: "s2", name: "shree  books", gstin: null, active: true },
    ];
    expect(matchProposal(bill, { ...none, suppliers }).supplier).toMatchObject({ id: "s1", matchedBy: "gstin" });
    expect(matchProposal(bill, { ...none, suppliers: [suppliers[1]!] }).supplier).toMatchObject({ id: "s2", matchedBy: "name" });
    expect(matchProposal(bill, { ...none, suppliers: suppliers.map((s) => ({ ...s, active: false })) }).supplier).toBeNull();
  });

  it("matches items by barcode, then by exact name", () => {
    const matches = matchProposal(bill, {
      suppliers: [],
      items: [{ id: "i2", name: "pencil  box", active: true }],
      findItemsByBarcode: (code) => (code === "9789350090008" ? [{ id: "i1", name: "Atlas", active: true }] : []),
    });
    expect(matches.lines[0]).toMatchObject({ itemId: "i1", matchedBy: "barcode", pickAnItem: false });
    expect(matches.lines[1]).toMatchObject({ itemId: "i2", matchedBy: "name", pickAnItem: false });
  });
});
