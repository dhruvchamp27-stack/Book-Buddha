# Progress — Book Buddha
*Whole file ≤ 60 lines (S17-11). Test details → Testing.md; definitions → architecture.md; rules → decisions.md.*

## Start here next session
- **Frontend (`Prototype`):** Phases 1–3 built; S41 redesign + Phase 4 slice 4.0 built, committed, pushed (797599f).
  PAUSED by him (S41-6); on resume he decided "Finish Phase 4 first": slice 4.1 invoice editor next, then 4.2–4.7,
  then Phase 5 (HOT "NEXT STEP"). Plan: `plan/Frontend - Phase 4 and 5 build plan (8 Dec 2026).md`. Web gates 2,187 / 186.
- **His review (Batch A):** A1 accepted + committed. A2+A3 design approved (S26-6); slice 1 committed locally, slice 2
  built + verified (uncommitted), slice 3 plan awaits his OK + Q1/Q2 (S26-12). Then slice 4, B–F → TST → push. Gates:
  tsc 0 · **1,726 / 142** · vite OK · **v42**. Branch `autonomous/book-buddha-finish`, never `main`. Push only on his yes.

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
| A2/A3 refunds + notes | S1: refund cancel, credit-use undo, statements option (a) (v42) · S2: paid-at-once notes → Credits, "Return and refund now", cash basis at refund/use | S1 ✅ committed · S2 ✅ uncommitted · S3–4 planned | S1 + S2 hand-check 4/4 + 4/4 | review pending |
| R15 | Bill/expense OCR → checked proposal → draft + attachment; confirm new supplier; Gujarati second read (S24-1/2) | ✅ (1fbddb2, f498a4c) | 113 | ✅ hand-checked S24 (2199 PDF + scan, GST photo) |

## Known issues / review items
- FIX-4 done in S22 (cc5568a, bae6bdc, 3106aad, cd09ec1, eac16fe); RC-6 deferred by him. Comment clean-up done.
- OCR models (OCRia 48 MB + tessdata eng/guj 24 MB) live in `book-buddha/assets/ocr-models` (gitignored): ship beside `dist`.
  Purchase lines keep no MRP/discount % (net price is booked) — a possible small extra if he wants it.
- PDF fonts live in `book-buddha/assets/fonts`: ship that folder next to `dist` (written into SETUP.md, S23).
- Push: 39 unpushed; origin's 4 S18 commits superseded; `merge -s ours` would drop c730051 hooks fix — re-apply on his yes.
- `run-agent-pair.ps1` not on this PC (PS 5.1 quote split); parked until he finds it. · No real DB (S11-16).
- 500-on-bad-input, error format, statement date range, thin audit list → planned as DEF-1..4 (backend plan Part 3).

## Last 3 sessions
- **Session 41 (8 Dec, frontend):** S41-1..6. Sidebar ☰ under 1024px, floating switcher, own tooltips, customer/supplier
  right panel, ₹ money box (5 commits); UI review A + plan B + Phase 4–5 plan + research R1–R5 (S41-4); slice 4.0 (797599f).
  Gates tsc 0 ×2 · 2,187 / 186 · vite OK. All pushed to origin/Prototype. Paused on his word.
- **Session 40 (7 Dec, frontend):** fresh seed DB + `.claude/launch.json` for his walk; S40-1..6; B-19; top bar sticky;
  Sonnet research on form/sidebar patterns (QBO, Zoho, myBillBook, GOV.UK widths); redesign agreed, plan next.
- **Session 39 (7 Dec, frontend):** items list + record page; opening balances (accounts, customers, suppliers) + opening
  stock tab; B-16..B-18. Gates tsc 0 · web 247/247 · vite OK. Oct opening typed via UI, TB balances. 3 commits.
<!-- END OF SUMMARY: session-start reads only above this line -->
## Working area (live briefs, one or two lines each)
- S41 closed (no live briefs). 4.0 pieces (web/src): components/ui posting-confirm (`usePostingConfirm` + lib/posting `confirmNeedsOf`), leave-guard (`useLeaveGuard`), date-input (`DateInput` + lib/date-entry: T, M, DDMM, DDMMYYYY), status-chip (`DocumentStatusChip`, `DueNote`), money-text, checkbox, sticky-action-bar, tabs, dropdown-menu. A2/A3: slice 2 DONE (1,726 / 142); slice 3 plan waits for his OK (S26-12).