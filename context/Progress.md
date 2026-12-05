# Progress — Book Buddha
*Whole file ≤ 60 lines (S17-11). Test details → Testing.md; definitions → architecture.md; rules → decisions.md.*

## Start here next session
- **S35 first:** follow `plan/ROADMAP - Frontend to MVP` (S34-7) and HOT "NEXT STEP": read the 3 GPT-6 reviews, then ONE
  design fix round on the pilot Invoice list (light type, fluid at any size, no strikethrough, cube-motion — S34-9/10),
  new QBO sample company, re-show Dhruv, then T4–T6 → `mvp`. Nothing from S34 committed. Gates: HOT. Backend stage 2 (DEF-6/3/4, BF-10/9) waits.

## Development — by slice
| Slice | What it does | Built | Tests | Accepted by Dhruv |
|---|---|---|---|---|
| R1, R2, R4, R4b, R5, R7 | not in plan files | ✅ | in gate | ✅ closed (S16-10) |
| R3, R4c | not in plan files | ✅ | in gate | ✅ hand-verified |
| R6 | Tamper-evident audit log: hash chain + `GET /audit/verify` (audit-log.ts, audit-chain.ts) — checked S23 | ✅ | 29 (audit-chain.test.ts, run S27) + in gate | in October e2e Step 9; no own acceptance recorded |
| R8 | Purchase returns, refunds, bill discount (S8; S17-7, S17-10; FIX-1 sweep) | ✅ | in gate | ✅ closed (S16-10); S17+ parts reviewed |
| R9 | Document storage for invoices and bills (S9) | ✅ routes 2–5 | in gate | ✅ closed (S16-10) |
| R10 | CSV and JSON import/export; expenses import (Q17) and every report export (Q18) | ✅ (FIX-5) | in gate | ✅ closed (S16-10) |
| R11 | Offline backup, restore, integrity check (S11) | ✅ | in gate | ✅ closed (S16-10) |
| R12 | Banking 12a–12g | ✅ (FIX-6 preview warn) | in gate + 2 e2e | ✅ closed (S16-10) |
| S16 e2e / defects | October 2025 end to end; D1–D16 fixed | ✅ | 22 + in gate | ✅ (S16-5, S16-9) |
| S17 numbering | App numbers INV/QUO/CN/PR-001/25-26; quotation link; edit guard (S17-4/8/9) | ✅ (E) | in gate + 11 (S25) | ✅ ACCEPTED S25-1 (+3 fixes) |
| S16 slice | Money account kept on edit, repeated payments, audit, FY lock, stock adjustment | ✅ (A, B) | in gate | ✅ accepted S32-7 (S31 cards passed) |
| F → S21-3 | History REPLACED: everything posts; on/before opening needs a confirm (FIX-2) | ✅ (da22a91) | in gate | ✅ accepted S32-7 (S31 cards passed) |
| R13 | Cash Flow Statement, direct method (S17-6; v30) | ✅ (C) | 7 | ✅ accepted S32-7 (S31 cards passed) |
| G | Back-dating confirm on every dated entry + settable "today"; import commit confirm (RC-5) | ✅ (S18, S22) | 122 + in gate | ✅ accepted S32-7 (S31 cards passed) |
| I | GST per line (Q24) + rupee round-off line (Q23); v34 | ✅ (S19) | 22 + 4 migration | ✅ accepted S32-7 (S31 cards passed) |
| Q16 | .xlsx import/export + PDF for 9 reports; Hindi/Gujarati Noto fonts, shaped (S22) | ✅ (FIX-5, S22) | 23 + 7 | ✅ accepted S32-7 (S31 cards passed) |
| R14 | Active / Inactive masters; imports always active (FIX-4a, S22); no bypass | ✅ | in gate | ✅ accepted S32-7 (S31 cards passed) |
| Refunds | Refund account must be picked (S21-2, FIX-3a, 968fd0d) | ✅ | 11 | ✅ accepted S32-7 (S31 cards passed) |
| Discounts | Settlement discount on receipts (Discount Allowed, v37) and payments; discount/still-owed (FIX-3b) | ✅ (320845e) | in gate | ✅ accepted S32-7 (S31 cards passed) |
| Opening credits | Customer in credit / supplier owing at opening, with refunds (FIX-3c, v38); customer credit used on a later invoice + undo, minus line on Balance Detail (S22-3, v39); supplier credit used on a later bill + undo (S23-1, v40) | ✅ (007aff4, S22, S23) | 14 + 20 + in gate | ✅ accepted S32-7 (S31 cards passed) |
| N2–N5, F2 | Stored "today", audit verify, cancel reasons (bill/expense), fair get/edit, all-payments list; overlap confirm | ✅ | in gate | RC-6 deferred (S22) |
| §13 reports 1–6, S10-4 | Customer, stock and profit reports; stock write-down | ✅ | in gate | ✅ closed (S16-10) |
| 7d, 8c | Cash-basis invoice, bill and P&L figures | ✅ | in gate | on trust |
| Barcode | Barcode on items (ISBN-10 → 13, normalised), scan lookup with stock, warn-and-allow duplicates, import/export column (S23-2, v41) | ✅ (S23) | 21 | ✅ accepted S32-7 (S31 cards passed) |
| A2/A3 refunds + notes | S1: refund cancel, credit-use undo, statements option (a) (v42) · S2: paid-at-once notes → Credits, "Return and refund now", cash basis at refund/use | S1 ✅ committed · S2 ✅ committed (c2da3a1) · S3–4 planned (S4 plan OK S32-7) | S1 + S2 hand-check 4/4 + 4/4 | S1+S2 ✅ accepted S32-2 |
| R15 | Bill/expense OCR → checked proposal → draft + attachment; confirm new supplier; Gujarati second read (S24-1/2) | ✅ (1fbddb2, f498a4c) | 113 | ✅ hand-checked S24 (2199 PDF + scan, GST photo) |

## Known issues / review items
- FIX-4 done in S22 (cc5568a, bae6bdc, 3106aad, cd09ec1, eac16fe); RC-6 deferred by him. Comment clean-up done.
- OCR models (OCRia 48 MB + tessdata eng/guj 24 MB) live in `book-buddha/assets/ocr-models` (gitignored): ship beside `dist`.
  Purchase lines keep no MRP/discount % (net price is booked) — a possible small extra if he wants it.
- PDF fonts live in `book-buddha/assets/fonts`: ship that folder next to `dist` (written into SETUP.md, S23).
- Push solved S32: `merge -s ours` (6d1755d) + c730051 re-applied (ca20479); autonomous + Prototype on GitHub = ca20479.
- `run-agent-pair.ps1` not on this PC (PS 5.1 quote split); parked until he finds it. · No real DB (S11-16).
- DEF-1/2 done (S32). Still open: statement date range (DEF-3), thin audit list (DEF-4); FY-1 generic "Request validation failed.".

## Last 3 sessions
- **Session 33 (4 Dec):** Prototype review answered → S33-1..10 (9ae7993); branches parallel, never merged (S33-9); 7 Prototype
  files backed up (`plan/backups/`) + reset; merge of origin/Prototype started there, 3 conflicts left (hook-blocked resolve).
- **Session 32 (4 Dec):** rulings S32-1..9; backend stage 1 by Sonnet workers, all checked (1,831/155, 89/89, answer-by-answer
  diff); 8 commits; push fixed and done (autonomous + Prototype = ca20479); Prototype folder review sheet for him.
- **Session 31 (3 Dec):** S31-1/2; 7 Sonnet workers ran the last 7 areas (54 cards); Claude re-footed all 10 areas + hand-worked
  figures; 89/89 green; report .md. No src change, not committed.

<!-- END OF SUMMARY: session-start reads only above this line -->
## Working area (live briefs, one or two lines each)
- S34-W1 backend B1/B2 + batching: built, gates OK, GPT-6 re-review pending · S34-W2 frontend pilot T1 done, T2 fixes
  done (re-review pending), T3 built (review pending), dev seed `web/e2e/seed-dev.ts` done.
- Subagents cannot fetch in the Prototype folder. Acceptance re-run brief: read harness.ts + open.run.ts +
  `acceptance/cards.json` (`--dump-cards`); write ONLY `<area>.run.ts`; record only. Slice 3 plan OK'd (Q1/Q2 recs, S32-2).