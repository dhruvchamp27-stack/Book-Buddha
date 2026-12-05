import * as XLSX from "xlsx";
import { describe, expect, it } from "vitest";
import { CodecError, encodeXlsx, parseTabular } from "./codec.js";
import { toCsv, type ExportTable } from "./exports.js";

const sample: ExportTable = {
  columns: ["Name", "Unit", "Selling price", "Reorder level", "Phone", "Active"],
  rows: [
    ["Atlas", "each", "1234.50", "5", "0099", "Yes"],
    ["Pen, blue \"fine\"", "box", "0.50", "", "", "No"],
    ["Mixed Řó", "each", "-12.00", "10", "91 98", "Yes"],
  ],
  nonTextColumns: [2, 3, 5],
};

const bytesOfCsv = (t: ExportTable): Uint8Array => new TextEncoder().encode(toCsv(t));
const writeBook = (wb: XLSX.WorkBook): Uint8Array => new Uint8Array(XLSX.write(wb, { type: "buffer", bookType: "xlsx" }) as Buffer);

describe("xlsx codec", () => {
  it("round-trips an export to the same rows the CSV path reads", () => {
    const xlsx = parseTabular({ fileName: "items.xlsx", bytes: encodeXlsx(sample, "items") });
    const csv = parseTabular({ fileName: "items.csv", bytes: bytesOfCsv(sample) });
    expect(xlsx.headers).toEqual(csv.headers);
    expect(xlsx.rows).toEqual(csv.rows);
    expect(xlsx.rows[0]?.cells).toEqual(["Atlas", "each", "1234.50", "5", "0099", "Yes"]);
  });

  it("writes formula-looking text as an inert text cell (no apostrophe prefix as in CSV)", () => {
    const t: ExportTable = { columns: ["Name"], rows: [["=SUM(A1)"]], nonTextColumns: [] };
    const parsed = parseTabular({ fileName: "n.xlsx", bytes: encodeXlsx(t, "names") });
    expect(parsed.rows[0]?.cells).toEqual(["=SUM(A1)"]);
    expect(XLSX.read(encodeXlsx(t, "names"), { type: "array" }).Sheets["names"]!["A2"]).toMatchObject({ t: "s" });
  });

  it("writes one sheet named after the dataset, plain numbers as numbers and the rest as text", () => {
    const wb = XLSX.read(encodeXlsx(sample, "items"), { type: "array" });
    expect(wb.SheetNames).toEqual(["items"]);
    const sheet = wb.Sheets["items"]!;
    expect(sheet["C2"]).toMatchObject({ t: "n", v: 1234.5 });
    expect(sheet["E2"]).toMatchObject({ t: "s", v: "0099" }); // a text column keeps leading zeros
    expect(sheet["A1"]).toMatchObject({ t: "s", v: "Name" });
  });

  it("detects xlsx by content, not only by name, and reads a date cell as ISO text", () => {
    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.aoa_to_sheet([["Name", "Date"], ["A", new Date(Date.UTC(2026, 3, 15))]], { cellDates: true });
    XLSX.utils.book_append_sheet(wb, ws, "Sheet1");
    const parsed = parseTabular({ fileName: "whatever.dat", bytes: writeBook(wb) });
    expect(parsed.rows[0]?.cells).toEqual(["A", "2026-04-15"]);
  });

  it("keeps row numbers (header is row 1) and skips blank rows, like CSV", () => {
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([["Name"], ["A"], [], ["B"]]), "S");
    const parsed = parseTabular({ fileName: "a.xlsx", bytes: writeBook(wb) });
    expect(parsed.rows.map((r) => [r.rowNumber, r.cells[0]])).toEqual([[2, "A"], [4, "B"]]);
  });

  it("refuses a malformed .xlsx with a CodecError, not a crash", () => {
    expect(() => parseTabular({ fileName: "bad.xlsx", bytes: new TextEncoder().encode("Name\r\nA\r\n") })).toThrow(CodecError);
    expect(() => parseTabular({ fileName: "bad.xlsx", bytes: new Uint8Array([0x50, 0x4b, 0x03, 0x04, 1, 2, 3, 4, 5]) })).toThrow(CodecError);
    expect(() => parseTabular({ fileName: "bad.xlsx", bytes: new Uint8Array(0) })).toThrow(CodecError);
  });
});
