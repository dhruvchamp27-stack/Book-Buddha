/**
 * R15: file bytes -> text, entirely ON THIS PC.
 *
 *  - A PDF that already holds text is read with OCR switched OFF (fast, and the logo picture is
 *    not turned into junk like "BOO)").
 *  - A picture (JPG / PNG) or a picture-only PDF is read with OCRia-nano-1, named EXPLICITLY.
 *  - The model must be installed. If it is not, and the app ships it in `assets/ocr-models`, it is
 *    installed FROM THAT FOLDER (`models.pull(..., { fromDir })` copies local files; it does not
 *    go to the network). If it is still missing the caller gets a plain error.
 *  - NEVER a fallback to Tesseract (it would try to download language data) and NEVER a download.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { LiteParse, models, type InstalledModel } from "@llamaindex/liteparse";
import { RepositoryValidationError } from "../database/errors.js";

export type TextSource = "text-layer" | "ocr";

export interface ReadTextOptions {
  /**
   * Folder holding the OCRia-nano package (its `manifest.json`, `det.onnx` ...). Default: the
   * `BOOK_BUDDHA_OCR_MODEL_DIR` environment variable, else `<app>/assets/ocr-models/ocria-nano`.
   */
  readonly modelFolder?: string;
  /** Installed-model list. Default: LiteParse's own. A test passes `() => []` to simulate a missing model. */
  readonly installedModels?: () => readonly InstalledModel[];
  /** Folder with `eng.traineddata` and `guj.traineddata` for the Gujarati second read. Default: `defaultTessdataFolder()`. */
  readonly tessdataFolder?: string;
}

const MODEL_NAME = "ocria-nano";
/** Fewer readable characters than this and a PDF counts as "picture only". */
const MIN_TEXT_LAYER_CHARACTERS = 40;
const MAX_PAGES = 5;

/** `<app>/assets/ocr-models/ocria-nano`: two folders above src/ocr and above dist/ocr, like the PDF fonts. */
export function defaultModelFolder(): string {
  const fromEnvironment = process.env["BOOK_BUDDHA_OCR_MODEL_DIR"];
  if (fromEnvironment !== undefined && fromEnvironment.trim() !== "") return path.resolve(fromEnvironment);
  return path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..", "assets", "ocr-models", MODEL_NAME);
}

const MISSING_MODEL_MESSAGE =
  "The OCR model is not installed on this PC, so the bill cannot be read. Ask for the OCR model folder " +
  "(assets/ocr-models/ocria-nano) to be placed beside the app. Nothing was downloaded.";

/** Make sure OCRia-nano is installed, installing it from the app's own folder if needed. */
async function ensureModel(options: ReadTextOptions): Promise<void> {
  const installed = (): boolean =>
    (options.installedModels ?? (() => models.list()))().some((model) => model.name === MODEL_NAME && model.complete);
  if (installed()) return;
  const folder = options.modelFolder ?? defaultModelFolder();
  if (fs.existsSync(path.join(folder, "manifest.json"))) {
    try {
      await models.pull(MODEL_NAME, { fromDir: folder, quiet: true });
    } catch {
      throw new RepositoryValidationError(MISSING_MODEL_MESSAGE);
    }
    if (installed()) return;
  }
  throw new RepositoryValidationError(MISSING_MODEL_MESSAGE);
}

const readableCharacters = (text: string): number => (text.match(/[\p{L}\p{N}]/gu) ?? []).length;

async function parseToText(bytes: Buffer, ocr: boolean): Promise<string> {
  const parser = ocr
    ? new LiteParse({ ocrEnabled: true, ocrBackend: "ocria-nano", maxPages: MAX_PAGES, quiet: true })
    : new LiteParse({ ocrEnabled: false, maxPages: MAX_PAGES, quiet: true });
  let result;
  try {
    result = await parser.parse(bytes);
  } catch (error) {
    throw new RepositoryValidationError(
      `This file could not be read as a bill (${error instanceof Error ? error.message : "unknown error"}).`,
    );
  }
  return typeof result.text === "string" ? result.text : "";
}

/** The MIME types the reader accepts. WEBP is accepted by the attachment store and by the reader. */
export const READABLE_MIME_TYPES: readonly string[] = ["application/pdf", "image/jpeg", "image/png", "image/webp"];

export async function readBillText(
  bytes: Buffer,
  mimeType: string,
  options: ReadTextOptions = {},
): Promise<{ readonly text: string; readonly source: TextSource }> {
  const mime = mimeType.split(";")[0]!.trim().toLowerCase();
  if (!READABLE_MIME_TYPES.includes(mime)) {
    throw new RepositoryValidationError(`A ${mime || "file of this type"} cannot be read as a bill; use a PDF, JPG, PNG or WEBP.`);
  }
  if (mime === "application/pdf") {
    const layer = await parseToText(bytes, false);
    if (readableCharacters(layer) >= MIN_TEXT_LAYER_CHARACTERS) return { text: layer, source: "text-layer" };
  }
  await ensureModel(options);
  return { text: await parseToText(bytes, true), source: "ocr" };
}

// ------------------------------------------------------------------ second read for Gujarati titles

/** `<app>/assets/ocr-models/tessdata`, or the `BOOK_BUDDHA_TESSDATA_DIR` environment variable. */
export function defaultTessdataFolder(): string {
  const fromEnvironment = process.env["BOOK_BUDDHA_TESSDATA_DIR"];
  if (fromEnvironment !== undefined && fromEnvironment.trim() !== "") return path.resolve(fromEnvironment);
  return path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..", "assets", "ocr-models", "tessdata");
}

/**
 * True only when BOTH language files are on disk. The engine downloads missing language data from
 * the internet, so the second read must never start without them.
 */
export function tessdataInstalled(folder: string): boolean {
  return ["eng.traineddata", "guj.traineddata"].every((name) => fs.existsSync(path.join(folder, name)));
}

/** A second read with Tesseract (English + Gujarati) from local language data. Call only when `tessdataInstalled`. */
export async function readTesseractText(bytes: Buffer, tessdataFolder: string): Promise<string> {
  if (!tessdataInstalled(tessdataFolder)) {
    throw new RepositoryValidationError("The Gujarati language data is not installed.");
  }
  const parser = new LiteParse({
    ocrEnabled: true,
    ocrBackend: "tesseract",
    ocrLanguage: "eng+guj",
    tessdataPath: tessdataFolder,
    maxPages: MAX_PAGES,
    quiet: true,
  });
  const result = await parser.parse(bytes);
  return typeof result.text === "string" ? result.text : "";
}
