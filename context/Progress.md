# Progress — Book Buddha
*Whole file ≤ 60 lines (S17-11). Test details → Testing.md; definitions → architecture.md; rules → decisions.md.*

## Start here next session
- **Magazines (S55):** DONE, fixes 2ce6934 verified S56 (re-review Approved). B-1/B-2 SKIPPED by him (S56-1): drafts
  (AuthGate.tsx, components/brand, brand.css, logo png) still on disk; cherry-pick 76629e3 only after he clears them.
- **V1 brainstorm (S55-10 + S56-2), NOTHING BUILT:** 4 items — (1) LAN invoicing users + roles: ASK HIM where the PC is
  during a fair + how the tablet connects; (4) manual JEs: spec DRAFTED `plan/Spec - Manual journal entries (14 Dec 2026).md`
  (his rulings S56-2); then (2) tablet/phone, (3) bank PDF+OCR. End: spec + build plan per item (slice table, hours), builder
  check, present all together (his ask). Recon facts: decisions.md S56-3.
- **Slice 3 (Batch A):** GST parked for MVP (S44-1); non-GST parts build on `Prototype` (S44-3) when he picks it.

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
| Phase 7 Bank (S45) | Accounts home + add/edit, register, import, review queue, rules, reconcile, vouchers/transfers, files (v47) | ✅ 7.0b–7.9 | backend 1,901 · web 696 | his walk pending (HOT) |
| Phase 8 Projects (S48) | v49 status/notes, summary, projectId filters; list, panel, project page 4 tabs, Add to project | ✅ 36790cf, 7cb40b5 | backend 1,951 · web 831 | figures ✅ (S48-3); walk pending |
| Phase 10 Control (S48–49) | v50 address; audit timeline, books check, business edit; Settings 10 sections, tamper banner | ✅ 53ffd56, fa8721e | 1,972 · 857 | walked S49 at 1280 (1024 partly) |
| Phase 11 Home + first run (S51) | `GET /dashboard`; Home tiles, Needs attention, Profit, Get started; invoice "+ New customer/item"; nav review | ✅ 0d762f2, 008c821, 6492e7c, 5ae1ce4, 742d7de | 2,078 · 1,015 | his walk pending |
| Phase 12 Proof (S53) | 12.0 Playwright harness; 12.1 Oct dry walk on screen; 12.2 opening Receive/Pay, walk fixes, S53-2 sweep; GL links | ✅ 7b026ba, d8d90ca, 3a3b43c | 2,084 · 1,030 + smoke | 12.3–12.5 left |
| Phase 9 Reports (S50–51) | Hub, viewer, 31 reports + 9 presets, drill-down, Customize, columns/compare/%, Save As (v51), PDF follows Customize, ledger doc links | ✅ 9.0b–9.8c (8ac6ccd, 05a9ca0, b1d4193, 0836be0) | 2,060 · 984 | his Oct walk pending |
| Bank party picker (S49-4) | One "Supplier/Customer" picker; pays open invoices/bills oldest first; over-payment refused; QBO grid | ✅ 1ad60a0 | +10 server, +8 web | walk pending |
| Magazines (S55) | v52 dated prices, subscription invoices → Unearned, challans → Sales, settlements, reconciliation report + screens | ✅ 036f104..2ce6934 | 2,216 · 1,092 | walk ✓ (Sunrise ₹120 → 0); his 3 calls open |
| R15 | Bill/expense OCR → checked proposal → draft + attachment; confirm new supplier; Gujarati second read (S24-1/2) | ✅ (1fbddb2, f498a4c) | 113 | ✅ hand-checked S24 (2199 PDF + scan, GST photo) |
## Known issues / review items
- FIX-4 done S22; RC-6 deferred. DEF-1..4 (500-on-bad-input, error format, statement range, thin audit list) planned (backend plan Part 3).
- PDF fonts in `book-buddha/assets/fonts`, OCR models in `assets/ocr-models`: ship both beside `dist` (SETUP.md). Pushed through S56.

## Last 2 sessions
- **Session 56 (14 Dec):** fix wave verified (gates + re-review); V1 recon (3 Haiku readers) + brainstorm; JE spec drafted.
- **Session 55 (14 Dec):** magazine slice A–C (Tasks 1–14, Sonnet workers + per-task reviews, Opus final review) +
  Sunrise walk on screen; 4 commits; his comments stacked (CR-7..21, B-1..5, L-1..4).
<!-- END OF SUMMARY: session-start reads only above this line -->
## Working area (live briefs, one or two lines each)
- S56: no live briefs. Gates: server 2,214/2,216 (r10 timing) · web 1,091/1,093 (AuthGate B-1; CreditNotes load-flaky).
