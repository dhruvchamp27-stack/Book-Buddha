# Progress — Book Buddha
*Whole file ≤ 60 lines (S17-11). Test details → Testing.md; definitions → architecture.md; rules → decisions.md.*

## Start here next session
- **S24 GOAL: finish the whole backend.** Everything is built except **R15 OCR**. Order: OCR trial on his 2–3 real bills →
  R15 build → **his review** (rows marked "TST pending") → **TST** (gap map + e2e walk + hand-check workings) → push.
- Gates first: tsc 0 · **1,507 tests / 123 files** · vite OK · migration **v41**. **Branch** `autonomous/book-buddha-finish`,
  never `main`. Push only after asking Dhruv each time (S22: push put to him; `git status` shows if it happened).

## Development — by slice
| Slice | What it does | Built | Tests | Accepted by Dhruv |
|---|---|---|---|---|
| R1, R2, R4, R4b, R5, R7 | not in plan files | ✅ | in gate | ✅ closed (S16-10) |
| R3, R4c | not in plan files | ✅ | in gate | ✅ hand-verified |
| R6 | Tamper-evident audit log: hash chain + `GET /audit/verify` (audit-log.ts, audit-chain.ts) — checked S23 | ✅ | 18 (audit-chain.test.ts) + in gate | in October e2e Step 9; no own acceptance recorded |
| R8 | Purchase returns, refunds, bill discount (S8; S17-7, S17-10; FIX-1 sweep) | ✅ | in gate | ✅ closed (S16-10); S17+ parts reviewed |
| R9 | Document storage for invoices and bills (S9) | ✅ routes 2–5 | in gate | ✅ closed (S16-10) |
| R10 | CSV and JSON import/export; expenses import (Q17) and every report export (Q18) | ✅ (FIX-5) | in gate | ✅ closed (S16-10) |
| R11 | Offline backup, restore, integrity check (S11) | ✅ | in gate | ✅ closed (S16-10) |
| R12 | Banking 12a–12g | ✅ (FIX-6 preview warn) | in gate + 2 e2e | ✅ closed (S16-10) |
| S16 e2e / defects | October 2025 end to end; D1–D16 fixed | ✅ | 22 + in gate | ✅ (S16-5, S16-9) |
| S17 numbering | App numbers INV/QUO/CN/PR-001/25-26; quotation link; edit guard (S17-4/8/9) | ✅ (E) | in gate | reviewed S21, TST pending |
| S16 slice | Money account kept on edit, repeated payments, audit, FY lock, stock adjustment | ✅ (A, B) | in gate | reviewed S21, TST pending |
| F → S21-3 | History REPLACED: everything posts; on/before opening needs a confirm (FIX-2) | ✅ (da22a91) | in gate | TST pending |
| R13 | Cash Flow Statement, direct method (S17-6; v30) | ✅ (C) | 7 | reviewed S21, TST pending |
| G | Back-dating confirm on every dated entry + settable "today"; import commit confirm (RC-5) | ✅ (S18, S22) | 122 + in gate | TST pending |
| I | GST per line (Q24) + rupee round-off line (Q23); v34 | ✅ (S19) | 22 + 4 migration | reviewed S21, TST pending |
| Q16 | .xlsx import/export + PDF for 9 reports; Hindi/Gujarati Noto fonts, shaped (S22) | ✅ (FIX-5, S22) | 23 + 7 | TST pending |
| R14 | Active / Inactive masters; imports always active (FIX-4a, S22); no bypass | ✅ | in gate | TST pending |
| Refunds | Refund account must be picked (S21-2, FIX-3a, 968fd0d) | ✅ | 11 | TST pending |
| Discounts | Settlement discount on receipts (Discount Allowed, v37) and payments; discount/still-owed (FIX-3b) | ✅ (320845e) | in gate | TST pending |
| Opening credits | Customer in credit / supplier owing at opening, with refunds (FIX-3c, v38); customer credit used on a later invoice + undo, minus line on Balance Detail (S22-3, v39); supplier credit used on a later bill + undo (S23-1, v40) | ✅ (007aff4, S22, S23) | 14 + 20 + in gate | TST pending |
| N2–N5, F2 | Stored "today", audit verify, cancel reasons (bill/expense), fair get/edit, all-payments list; overlap confirm | ✅ | in gate | RC-6 deferred (S22) |
| §13 reports 1–6, S10-4 | Customer, stock and profit reports; stock write-down | ✅ | in gate | ✅ closed (S16-10) |
| 7d, 8c | Cash-basis invoice, bill and P&L figures | ✅ | in gate | on trust |
| Barcode | Barcode on items (ISBN-10 → 13, normalised), scan lookup with stock, warn-and-allow duplicates, import/export column (S23-2, v41) | ✅ (S23) | 21 | TST pending |
| R15 | Bill/expense OCR → pre-filled draft bill (FD §E, approved S11-15) | ❌ trial set up in `ocr-trial/` (S23); needs his real bills (S22-C) | — | waits on his bills |

## Known issues / review items
- FIX-4 done in S22 (cc5568a, bae6bdc, 3106aad, cd09ec1, eac16fe); RC-6 deferred by him. Comment clean-up done.
- OCR (R15) approved for V1, not built; DD/PRD/TRD/Features/architecture now say v1 (S23).
- PDF fonts live in `book-buddha/assets/fonts`: ship that folder next to `dist` (written into SETUP.md, S23).
- Push: 29 local commits unpushed; origin has 4 superseded S18 commits (v35 ≠ ours); proposed `git merge -s ours` + push.
- `run-agent-pair.ps1` is not in the repo or on this PC; cause known (PS 5.1 quote split); parked until he finds it.
- No real DB (S11-16).

## Last 3 sessions
- **Session 23 (28 Nov):** small extras (3fe017b); supplier opening credit used on a bill + undo (S23-1, v40); barcode
  on items (S23-2, v41); OCR trial set up, waiting on his bills. 1,507 green. Not pushed.
- **Session 22 (28 Nov):** FIX-4 finished; his answers S22 built (always-active imports, no "Before opening", restore
  actor, no bypass); S22-3 opening credit apply (v39) + PDF fonts built; OCR engine OCRia-nano-1. 1,466 green.
- **Session 21 (24 Nov):** REV by 3 reviewers; rulings S21-1..S21-4 (QuickBooks-style posting replaces
  history); FIX-1, -2, -3a/b/c, -4a, -5, -6 built and committed (v37, v38; 1,430 green); not pushed.

<!-- END OF SUMMARY: session-start reads only above this line -->
## Working area (live briefs, one or two lines each)
- FE-REPORT (S19): `context/design/frontend-report/` awaits his review; PAUSED until REV/TST (S19-2); uncommitted.
- OCR TRIAL (S23, orchestrator): `ocr-trial/` (untracked, never commit) = LiteParse 2.21.4 (both engines in one) + OCRia model
  in %LOCALAPPDATA%\liteparse (47.8 MB; `lit models rm ocria-nano`). `node run.mjs` → out/score.md. Synthetic smoke:
  OCRia 8/8 2.1 s · Tesseract 7/8 14.8 s. WAITING: his 2–3 real bills in `ocr-trial/bills/`; remove the loser after.
