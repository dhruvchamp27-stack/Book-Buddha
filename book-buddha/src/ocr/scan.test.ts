import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { parseBill } from "./parse-bill.js";
import { GUJARATI_NOT_CHECKED, markScriptTitlesUnsure, mergeSecondRead, needsGujaratiSecondRead } from "./scan.js";
import { defaultTessdataFolder, tessdataInstalled } from "./read-text.js";
import fsx from "node:fs";
import os from "node:os";

const here = path.dirname(fileURLToPath(import.meta.url));
const text = (name: string): string => fs.readFileSync(path.join(here, "fixtures", `${name}.txt`), "utf8");

describe("the Gujarati second read (owner ruling S24-2)", () => {
  const first = parseBill(text("gujarati-book-bill")).proposal;

  it("is wanted when a description has Gujarati script, or is junk on a bill that has some", () => {
    expect(needsGujaratiSecondRead(text("gujarati-book-bill"), first)).toBe(true);
    const latin = parseBill(text("hf-photo-cgst"));
    expect(needsGujaratiSecondRead(text("hf-photo-cgst"), latin.proposal)).toBe(false);
    const junk = parseBill(text("gujarati-book-bill").replaceAll(new RegExp("[઀-૿]+", "g"), "52ạ1 i")).proposal;
    expect(needsGujaratiSecondRead("ગુજરાતી", junk)).toBe(true);
  });

  it("takes the wanted descriptions from the second read by amount and leaves every other field alone", () => {
    const second = parseBill(text("gujarati-book-bill").replace("ચિત્રકામ પોથી", "Chitrakam Pothi").replace("સરળ ગણિત ધોરણ ૬", "Saral Ganit Dhoran"));
    const merged = mergeSecondRead(first, second.proposal);
    expect(merged.lines[3]!.description).toMatchObject({ value: "Chitrakam Pothi", sure: false });
    expect(merged.lines[1]!.description.value).toBe("Saral Ganit Dhoran");
    // the English row was not wanted: untouched
    expect(merged.lines[2]).toEqual(first.lines[2]);
    expect(merged.lines[3]!.unitPricePaise).toEqual(first.lines[3]!.unitPricePaise);
    expect(merged.totalPaise).toEqual(first.totalPaise);
  });

  it("drops a quantity the second engine glued onto the end of a title, but keeps a number that is part of it", () => {
    const glued = (line: (typeof first.lines)[number], tail: string) => ({ ...line, description: { ...line.description, value: `${line.description.value} ${tail}` } });
    const second = { ...first, lines: [glued(first.lines[0]!, "4"), glued(first.lines[1]!, "9"), first.lines[2]!, glued(first.lines[3]!, "3")] };
    const merged = mergeSecondRead(first, second);
    expect(merged.lines[0]!.description.value).toBe(first.lines[0]!.description.value); // "... 4", qty 4: dropped
    expect(merged.lines[1]!.description.value).toBe(`${first.lines[1]!.description.value} 9`); // 9 is not the quantity: kept
    expect(merged.lines[3]!.description.value).toBe(first.lines[3]!.description.value); // "... 3", qty 3: dropped
    expect(first.lines[0]!.quantity.value).toBe(4);
    expect(first.lines[3]!.quantity.value).toBe(3);
  });

  it("only counts the language data as installed when BOTH files exist", () => {
    const folder = fsx.mkdtempSync(path.join(os.tmpdir(), "bb-tess-"));
    try {
      expect(tessdataInstalled(folder)).toBe(false);
      fsx.writeFileSync(path.join(folder, "eng.traineddata"), "x");
      expect(tessdataInstalled(folder)).toBe(false);
      fsx.writeFileSync(path.join(folder, "guj.traineddata"), "x");
      expect(tessdataInstalled(folder)).toBe(true);
    } finally {
      fsx.rmSync(folder, { recursive: true, force: true });
    }
    expect(path.basename(defaultTessdataFolder())).toBe("tessdata");
  });
});

describe("Gujarati and Devanagari titles read by OCR are never sure", () => {
  const first = parseBill(text("gujarati-book-bill")).proposal;
  it("is true of the Gujarati fixture before the second read, with the 'not installed' note when it was skipped", () => {
    expect(first.lines.some((line) => line.description.sure && /[઀-૿]/.test(line.description.value))).toBe(true);
    const skipped = markScriptTitlesUnsure(first, GUJARATI_NOT_CHECKED);
    for (const line of skipped.lines) {
      if (/[઀-૿]/.test(line.description.value)) {
        expect(line.description.sure).toBe(false);
        expect(line.description.note).toBe(GUJARATI_NOT_CHECKED);
      }
    }
    expect(skipped.lines[2]!.description.sure).toBe(true); // the English row is untouched
    const ran = markScriptTitlesUnsure(first, "Gujarati title read by OCR \u2014 please check");
    expect(ran.lines[0]!.description.note).toBe("Gujarati title read by OCR \u2014 please check");
  });
  it("covers Devanagari too", () => {
    const hindi = parseBill(text("gujarati-book-bill").replace("ચિત્રકામ પોથી", "चित्रकला पोथी")).proposal;
    expect(markScriptTitlesUnsure(hindi, "x").lines[3]!.description).toMatchObject({ sure: false });
  });
});
