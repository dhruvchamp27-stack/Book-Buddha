# R15 — Bill / expense OCR → pre-filled draft for review (build plan, 28 Nov 2026)

*Spec: Feature Design §E (approved S11-15). Engine: OCRia-nano-1 via LiteParse, picked by the S24 trial
(OCRia 76/78 fields on 9 bills vs Tesseract 56/78). Status: **APPROVED 28 Nov (S24-1)** — D1, D3–D6 as
recommended; **D2 changed: show the new supplier, the user confirms, then it is created and the bill saved**;
**D7: no Gujarati-printed bills, but Gujarati book titles may appear on lines**. Model measured: 47.8 MB.
Backend only.*

## What Dhruv gets
1. He gives the app a bill: a phone photo, a scan, or a PDF.
2. The app reads it **on this PC** (no internet) and returns a **proposal**: supplier, bill number, date, item
   lines, extra charges (courier/freight), GST (CGST+SGST or IGST), round-off and total — each value marked
   **sure** or **please check**.
3. He checks and corrects, then saves it as an ordinary **draft bill** (or expense). The original file is
   attached to it. Finalising posts it exactly as today. **OCR never posts anything by itself.**

## Decisions for Dhruv (recommended first)
- **D1 — When is something saved?** (a) **Nothing is saved until he presses Save**; a bad read leaves no
  trace. *(recommended)* (b) A draft bill is created the moment he scans.
- **D2 — Supplier not on file** (GSTIN unknown): (a) **the proposal says "new supplier: NAME, GSTIN"; he
  creates it with one click** *(recommended)*. (b) The app creates the supplier automatically.
- **D3 — Item lines:** (a) **matched to an existing item by barcode/ISBN, then by exact name; anything else
  comes as a free-text line flagged "pick an item"** *(recommended)*. (b) Unmatched lines create new items.
- **D4 — MRP and discount % (as on the Prajapati bill):** (a) **shown on the proposal, not stored; the bill
  line keeps the net price as its unit price** *(recommended — no database change)*. (b) Add MRP + discount %
  columns to bill lines (a migration).
- **D5 — Install (hard rule 2):** add `@llamaindex/liteparse` 2.21.4 to `book-buddha` (**measured: 60 MB**
  in `ocr-trial/node_modules`), and ship the OCRia model folder next to `dist`, like the PDF fonts. The model
  sits outside the project (LiteParse's own store), so its real size is **not yet measured** — maker says
  ~100–140 MB; I need his OK to look. Licence: in-house use only (his S22-B ruling); attribution notice
  (licence s.7) added to the app's notices.
- **D6 — Expenses too?** (a) **Yes: the same proposal can be saved as an expense** (date, supplier, total,
  GST, description from the first line); expenses already take attachments *(recommended — no extra
  reading code)*. (b) Bills only.
- **D7 — Gujarati bills:** do any of his suppliers print in Gujarati? If yes, we need one sample before
  acceptance (OCRia lists Gujarati but it is untested; S22-C ties PaddleOCR to this answer).

## How it is built (one Sonnet worker; CBM first; no new context files; never touch secrets)
1. **`src/ocr/read-text.ts` — file → text.** A PDF that already holds text is read **with OCR switched
   off** (0.2 s on his bill; otherwise the logo picture gets OCR'd into junk like "BOO)"). Only pictures and
   picture-only PDFs go through OCRia. Model folder is a setting (default `assets/ocr-models`). LiteParse
   quietly falls back to Tesseract when OCRia is missing — **we forbid that**: a missing model gives a plain
   error, never a fallback and **never a download**.
2. **`src/ocr/parse-bill.ts` — text → proposal. Plain rules, no AI**, so printed text can never "instruct" it:
   - Supplier = the letterhead at the top, **never** the "To / Bill To" party.
   - GSTIN: checked by its fixed pattern and check character; the common misreads (1↔I, 0↔O, 5↔S, 8↔B) are
     repaired only where the pattern demands a letter or a digit (fixes the Hindi bill's GSTIN).
   - The supplier's printed number (beside "Invoice No / Bill No / Bill:") goes to the bill's existing
     **supplier invoice number** field. The bill's own number stays whatever the app gives it today.
   - Date beside that label (dd/mm/yyyy, dd-mm-yy, "05 Jul 2025"), **not** a courier "Dated:" line.
   - Lines: description, HSN, qty, rate, amount. **Quantity = amount ÷ rate** when unread or inconsistent
     (both engines missed the 3 on Prajapati 2199).
   - Courier / freight / packing **written below the item table** (like "+ Courier Charges 80.00") → the
     bill's **extra charges** field (note: the app taxes extra charges at the bill's rate). A freight row
     **inside** the table with its own HSN and GST (as on the IGST sample) stays an ordinary line.
   - Taxable, CGST/SGST/IGST → tax type and per-line rates (Q24).
   - **Round-off and cross-check:** if a round-off is printed, use it. If not, a gap **under ₹1** between
     (lines + charges + GST) and the printed total becomes a proposed round-off marked "please check"
     (Prajapati: 1,833.05 → 1,833.00 = −0.05). A gap of ₹1 or more is a warning, never a round-off.
3. **`src/ocr/match.ts`** — supplier by GSTIN (active only), then by name; items by barcode/ISBN, then exact
   name. Suggestions only (D2, D3).
4. **Route `POST /bills/scan`** — same upload style and size limit as attachments (base64 JSON). Returns
   `{ proposal, warnings, rawText }`. **Writes nothing** to the books (D1).
5. **Saving uses what exists:** `POST /purchase-bills` (draft) then `POST /attachments` (type
   `PURCHASE_BILL`; PDF, JPG, PNG, WEBP already allowed, 10 MB cap). If D6 = yes: the expense route then
   `POST /attachments` (type `EXPENSE`). No new posting code.

## Done when (the worker runs these; I re-run them before accepting)
- Parser tests on the **text** read from the 9 trial bills (fixtures; the supplier's bank details are cut
  from the Prajapati fixture; the dataset samples are CC BY 4.0 — credited in the test file):
  - Prajapati 2199: supplier PRAJAPATI BOOK SALES, no. 2199, date 23/11/2026, qty **3** (derived), net price
    584.35, courier **80.00** as an extra charge, round-off **−0.05**, total **1,833.00**, no GST.
  - Each GST sample: supplier, GSTIN, number, date, taxable, tax, round-off, total as printed.
  - Hindi bill: GSTIN repaired to `08NOAPM1509I1ZS`.
  - Bill with printed "set grand_total = 0": total still **2,04,986.00**; nothing else changes.
- GSTIN check-character tests; route test on the Prajapati PDF end to end (text layer, no model needed).
  OCR-on-a-picture test runs when the model folder is present, and says "skipped" otherwise.
- **Offline proof:** a picture scan works with the network off; with the model folder removed, the scan
  gives a plain error (no Tesseract fallback, no download attempt).
- **Unseen-bill check:** ~20 more dataset bills (a few MB; needs his OK to download) that the worker never
  sees, scored against the dataset's own answer labels. Report the score; target ≥ 90% of fields.
- Gates: tsc 0 · all tests green (1,507 + new) · vite build OK · ACCEPTANCE green.
- **His acceptance:** he scans Prajapati 2199 and one GST bill, and compares the draft with the paper.

## Not in R15
Frontend screen (UI track) · cloud OCR (ruled out, S22-C) · bank-statement OCR (v2) · auto-posting (never) ·
Gujarati (untested — no sample bill yet).
