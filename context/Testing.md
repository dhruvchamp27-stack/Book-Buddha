# Testing — Book Buddha
*Whole file ≤ 200 lines (S17-11), tables first. Owner-owned. Acceptance = Dhruv's hand-worked figures, not a passing technical test (DD §19). Go-live only when every row is PASS and he signs off Part B.*

## How to run the gates
From `book-buddha/`, never through a pipe, read the counts. Order matters: vitest does not type-check.
| Step | Command | Pass means |
|---|---|---|
| 1 | `.\node_modules\.bin\tsc.cmd --noEmit -p .` | exit 0, no output |
| 2 | `.\node_modules\.bin\vitest.cmd run --root .` (add `--exclude "src/probes/**" --exclude "**/node_modules/**"` if probes exist) | all green; read tests/files |
| 3 | `.\node_modules\.bin\vite.cmd build` | builds |
Rules: an **ACCEPTANCE** test going red = STOP and look, never edit its figures (October e2e labels only, S17-9). Fastify tests cannot use fake timers. Migration tests: build to v(n-1), insert raw rows, call the new apply function. Mutation-test key assertions; restore by byte comparison.

## Latest gates
| Date | tsc | Tests / files | vite | Note |
|---|---|---|---|---|
| 14 Dec S55 (Magazines A–C + final fixes 2ce6934, v52) | 0 (root + web) | backend **2,216 / 183** · web **1,092 / 99** (1 known red: AuthGate.test.tsx:276, design drafts) · vite OK | OK | Sunrise walk on screen (fresh seeded DB :3006/:5179, today 30/09/26): 12 × ₹100 monthly, ₹120 from 01/04/26, 12 challans (CH-001..006/25-26, /26-27) → report Prepaid 1,200 · Delivered value 1,320 · Price effect 120 · Balance (120) · "₹120.00 to collect"; BS Unearned (120.00) = report; +₹120 settlement invoice → Settled, Balance 0, Unearned 0.00; Sales by item Sep = 1 copy ₹120 (settlement not a sale). |
| 13 Dec S53 (Phase 12.0–12.2, S53 walk fixes + S53-2 text sweep, GL links) | 0 (root + web) | backend **2,084 / 174** · web **1,030 / 97** · story smoke **1** (run by me) | OK | Dry walk, all 23 Oct events through the SCREENS on a fresh DB (:3006/:5179): P&L accrual 35,600 / 18,450 / 17,150 / 3,300 / 13,850, cash 30,600 / 15,550 / 11,750 · BS 1,02,110 = 360 + 1,01,750 · TB 1,23,860 · CF 36,860 / (22,450) / (3,894) → 80,516 · register → 71,966 · reconcile 0 (84,066; 18,000 + 5,900 uncleared) · inventory 15,550 · Sales GL 35,600 · Home owed 5,000, overdue 5,000 (S53-1), cash 80,516, net 13,850 · Om/Raman statements show the opening payments (G1/G2). GL: Type + amount open the document (23,600 → INV-001). |
| 12 Dec S51 (Phase 9 finish: 9.8b screens, 9.8b+ PDF display, 9.8c Save As v51, ledger document links) | 0 (root + web) | backend **2,060 / 173** · web **983 / 94** (run by me, quiet machine) | OK | Browser on fresh Oct DB (`web/e2e/seed-october.ts`): P&L by month Oct net 13,850 = Total; cash 11,750 = 38.40 % of income; compare prev. period (Sep 0, change % dash); BS by month 1,02,110 = 360 + 1,01,750; TB columns 1,23,860 = plain TB; saved report reopens after API restart; CN-001 → /credit-notes, PR-001 → /supplier-returns; stock reports "As of now". API: saved-reports 201/409/PATCH/204 + audit verify ok; display on csv → 400. Live pass (clicks): rename, Save over, delete; ÷1000 in a saved view no longer leaks to plain P&L (fixed 0836be0, test fails without fix); Oct drill closes 35,600; account filter screen = CSV; menu PDF ÷1000 whole "Rs 35" + footers; Sales by Customer saved with Sunrise reopens picked. Web 984 / 94 after fix. |
| 12 Dec S51 (Phase 11.0–11.2: GET /dashboard, Home screen, invoice quick-add) | 0 (root + web) | backend **2,078 / 174** · web **1,009 / 96** | OK | Live /dashboard on Oct: owed 5,000 · overdue 0 · owe 0 · cash 80,516 (HDFC 71,966 + Cash 8,550) = Cash Flow closing · Oct income 35,600 − expenses 21,750 = 13,850; FY from 1 Apr 2025. Home at 1280/1024, no side scroll; P&L link same period = 13,850. First-run walk on blank DB (:3003/:5176) → INV-001/26-27; quick-add customer + item (line 2, total 125.00), cancel, focus back on the list. Get started 2 of 3. isFresh-only view proven by unit tests only. |
| 12 Dec S51 (11.3 navigation review) | 0 | web **1,014 / 96** | OK | Crawled 20 menu pages + 26 detail/form pages on Oct DB: every page has its h1 except the issued-invoice /edit page (a "cancel it and create a new one" message, no h1); no dead links; fixed two current menu entries on bank sub-pages (now 1), tab title per section (also in drawer mode at 738 px), back links on invoice/bill/expense views. |
| 12 Dec S51 (fresh first-run walk on a NEW DB :3004/:5177) | 0 | web **1,015 / 96** | OK | Setup → /home with Get started only (isFresh) · step 1 radios named · Get started → new invoice → + New customer (Hill School) → + New item (Atlas, tracked, reorder 5) → Issue refused "Insufficient stock for Atlas" (kept as draft) · + bill RP-101 due in 3 days (API): Home You owe 2,500 "0 overdue, 1 due in 7 days"; Needs attention 3 rows (bill due → /bills, draft → /invoices, low stock → /reports/low-stock); net (2,500). Fixed: draft no longer ticks "first invoice" (742d7de). Bank lines to review not shown live (no statement imported). |
| 11 Dec S47 (Lucide icons + hover motion) | 0 (root + web) | web **769 / 66** (run by me; backend not re-run, no server files changed) | OK | Chrome 1280: all 22 sidebar entries carry data-icon-host + data-motion; real hover fires each motion (lorry roll + 3 speed lines, pen+ink, book halves, two rays, bank-rules link+box, reports line only, lift/draw/rock/turn). 1024: filter icon beside "All suppliers"; collapsed rail OK. Reduced-motion rule read in CSS, not emulated. |
| 11 Dec S47 (UI polish + reload sign-in + bank review table A+C) | 0 (root + web) | backend **1,918 / 161** · web **764 / 65** (run by me) | OK | Chrome 1280+1024 on scratch DB: dropdown Esc closes list first then drawer; reload stays signed in, lock+reload asks; Pending table no sideways scroll; row Post at once → PV-002 + toast, undone; Post selected 2 lines (RV-001, PV-003) in one confirm, both undone; non-ready ticks disabled with reason; categories grouped Expenses/Income first. NOT walked: his October figures (needs an open 23,600 invoice) |
| 10 Dec S46 (rename fair→project, v48; re-run 11 Dec S47) | 0 (root + web) | backend **1,906 / 161** · web **696 / 59** (run by me) | OK | v47 October snapshot → v48: TB identical, Pune P&L 1,200,000/865,000/335,000 paise, counts equal, audit ok, FK check empty, attachment FAIR→PROJECT. v47 copy + clearing lines: TB identical, lines moved, guard triggers byte-identical and firing. Masked diff: ACCEPTANCE tests names-only (stock-journal 2 titles); expect() counts unchanged. Browser 1280+1024: invoice with project saved + issued, entry tagged. Fuzz test timeout 30→90 s |
| 10 Dec S45 (Phase 7 Bank, `Prototype`, v47) | 0 (root + web) | backend **1,901 / 160** · web **696 / 59** (both run by me) | OK | 7.0b/7.0c server previews, v47 migration (rows kept; VOUCHER/INTERNAL_TRANSFER accepted). Browser 1280+1024 on scratch DB: register 50,000+10,000−18,000 = 42,000 = card; import 4 lines in 35,600 out 1,534, re-import 0/4; split 1,000+180 → difference 0, PV-001 posted then undone; Find other matches 23,600 − 13,600 = 10,000 left; reconcile 84,066 − (0 − 18,000 + 60,000) = 42,066; discard; bank account edit PATCH 200. NOT in browser: reconcile finish/report/undo, file upload (tests only) |
| 8 Dec S43 (Phase 6, `Prototype`, UNCOMMITTED) | 0 (root + web) | backend **1,889 / 159** (`--dir src`, run by me) | not run | Read routes 6.0/6.0b +29 tests (bill/expense preview: PB-002 2,950, EXP-001 2,360; PB-001 part-paid 10,000 + return 1,500 → balance 6,500 = payables row; PR-001 preview 1,500 to supplier credits). Web, re-run by me per folder: bills 33 · supplier-payments 13 · supplier-returns 14 · expenses 20 (mocked fetch). Full web suite reported 560 / 49 by a worker, NOT re-run by me. NO browser check yet (pages not wired) |
| 8 Dec S42 (frontend, `Prototype`) | 0 (root + web) | **2,340 / 198** | OK | Phase 4 + 5.1–5.5 (eef8fe2..fe02c93); backend read routes +29 tests. Browser run on fresh scratch DB, every figure matched by hand: INV-001 23,600 · INV-003 2,000 + CGST 180 + SGST 180 = 2,360 · INV-004 5,000 Net 30 due 21/11/25, received then cancelled → back to 5,000 owed · CN-001 return-and-refund 1,000 · Sunrise statement closes 5,000 (cancelled receipt no row) · round-off 1,234.50 → 1,235.00 · Overdue tile 28,600. One confirm per post, double click posts once, leave guard saves nothing. NOT done in browser: Oct "cash 13,550" (backend e2e covers) |
| 8 Dec S41 (frontend, `Prototype`) | 0 (root + web) | **2,187 / 186** | OK | web: redesign 2,107 / 175 → S41-3 polish 2,111 / 175 → slice 4.0 +76 in 11 new files (date-entry 32 parse/format incl. T, M, DDMM, DDMMYYYY; status-chip 11; money-text 7 brackets/Credit; date-input 6; tabs 1; dropdown-menu 1; checkbox 2; posting 4; posting-confirm 6 one dialog/two boxes/retry once with flags/Go back posts nothing; leave-guard 4 (test-only Request shim for jsdom AbortSignal); sticky-action-bar 2). jsdom only, no browser check yet. Commit 797599f |
| 30 Nov S25 (his review A1 fixes, S25-1) | 0 | **1,632 / 130** | OK | s25-numbering-fixes 11 new (edit finalized/cancelled → 400 plain; finalize finalized/quotation → 400; draft 2026-03-20 → 2026-04-05 becomes INV-001/26-27, gap left, audit old→new number; same-FY keeps; QUO re-dated; imported OLD-7 kept; convert quotation 10 Mar due 25 Mar on 2 Apr → dated 2 Apr due 17 Apr INV-001/26-27; no due date → none). server.test.ts l.227 500 → 400. Orchestrator re-ran all three gates. UNCOMMITTED |
| 28 Nov S24 (R15 bill OCR, v41) | 0 | **1,621 / 129** | OK | src/ocr 113 new (GSTIN check char + misread repair; parser fixtures: Prajapati 2199 text layer + scan, 6 HF CC BY 4.0 bills incl. thermal/handfont/Hindi/injection; amount in words; supplier/item match; Gujarati second read merge + glued qty; scan/save routes: writes nothing, confirmNewSupplier, one transaction). Unseen bills: 90.4% (0 sure-wrong) / 89.1%. Owner hand-check ACCEPTED (2199 PDF + scan, GST photo). Orchestrator re-ran all three gates |
| 28 Nov S23-1 (supplier credit use, v40) | 0 | **1,486 / 121** | OK | s23-supplier-credit-apply 16 new (use Rs 3,000 of Rs 5,000 on Rs 8,000 bill → owes Rs 5,000, left Rs 2,000; pay Rs 5,500 refused, Rs 5,000 settles; statement closes Rs 3,000 before and after; undo; refusals; receipt cap; reverse/cancel blocked; return after use → Supplier Credits; fair split; cash basis Apr/May; API); migration-v40 4 new. Orchestrator re-ran all three gates |
| 28 Nov S23-2 (barcode on items, v41) | 0 | **1,507 / 123** | OK | s23-item-barcode 17 new (ISBN-10 0-306-40615-2 → 9780306406157; 0 8044 2957 X → 9780804429573; bad check kept as typed; create/patch/clear; ISBN-10 scan finds ISBN-13 item; two items share a code + inactive flagged; duplicates exclude self; GET by-barcode/duplicates, POST/PATCH; import Barcode column; export Barcode); migration-v41 4 new; exports.test + export-routes.test header now end in Barcode. Orchestrator re-ran all three gates |
| 28 Nov S22-B (S22-3 + fonts, v39) | 0 | **1,466 / 119** | OK | s22-opening-credit-apply 14 new (use Rs 5,000 on Rs 8,000 → owes Rs 3,000; minus line −Rs 3,000; undo; fair split; cash basis Apr/May; after a credit note; API); pdf-fonts 7 new (Noto embedded, conjunct glyph counts); sample PDF checked by eye |
| 28 Nov S22 (after FIX-4 + S22 rulings, v38) | 0 | **1,445 / 117** | OK | FIX-4: master-status +3, no-signin-no-entry 3 new, n2-n5 +3, backup +1, stock-journal +3, RC-5 (import-masters, backdating, import-documents all-kinds flag); S22 always-active imports, no 'Before opening' export column, restore actor 'restore'; speed bar 15 s. October green |
| 24 Nov S21 (after FIX-1..FIX-3c, v38) | 0 | **1,430 / 116** | OK | FIX-3a 11 new (fix3a-refund-account), FIX-3b + v37 migration tests, FIX-3c + v38 migration tests; October 22/22, unedited. Commit 007aff4 |
| 22 Nov S18 (after G + S18-1) | 0 | **1,262 / 98** | OK | backdating.test.ts 122 new (30 doors × refused/confirmed/same month/FY lock + history, HTTP, import); bill-discount-refusal.test.ts S18-1 block 5 (1 old pin replaced); import-masters +1 (past-month opening import, proven red); import-routes +1 (P2, proven red); ~50 files pinned with `todayAt()` (src/database/test-clock.ts). October 22/22, unedited |
| 22 Nov (after F, v33) | 0 | **1,134 / 97** | 1.23 s | before-opening.test.ts 20 new (hand figure: opening Rs 10,000 + history invoice Rs 10,000 → receivables, statement, TB Rs 10,000 once); 4 test files adjusted to S17-12 |
| 22 Nov (after C, D, H, E, v30–v32) | 0 | 1,100 / 95 | 1.36 s | latest measured; October e2e 22/22; R10 2,000-invoice 6.4 s; cash-basis fuzz 11.1 s under load (watch) |
| 22 Nov (after A + B) | 0 | 1,068 / 93 | 1.46 s | migration v29 then |
| 22 Nov baseline | 0 | 1,060 / 93 | 1.54 s | before any session-17 change |
Latest row = state at session 21 close (commit 007aff4). Wall-clock tests to pin in G: `purchase-returns.test.ts` (`PR-001/26-27`), `server.test.ts` number regexes.

## Gate history
| When | Tests / files | vite | What changed |
|---|---|---|---|
| S15 contract 1 | 856 / 64 | — | R12 set-one shared contract |
| S15 set one done | 919 / 76 | 1.18 s | 12a–12d wired |
| S15 contract 2 | 924 / 77 | — | statement-lines contract (v28) |
| S15 set two done | 974 / 85 | 1.65 s | 12e–12g wired, cancel guard |
| S16 H+I (21 Nov) | 1,012 / 87 | — | October e2e + 15 known-defect cases |
| S16 G1+G2 / G3 | 1,030 / — · 1,044 / — | — | defects D1–D15 fixed in groups |
| S16 final (21 Nov) | 1,059 / 93 | 1.02 s | all 16 defects fixed |
| 21 Nov after S16-9 | 1,060 / 93 | 1.05 s | taken-number refusal |

## Acceptance by slice
| Slice | Status | What was checked |
|---|---|---|
| R1, R2, R4, R4b, R5, R7, R8, §13 reports, S10-4, R9–R12 | closed (S16-10) | accepted by Dhruv |
| R3, R4c | hand-verified | his figures |
| 7d, 8c (cash-basis invoice, bill, P&L) | on trust | in gate |
| October 2025 e2e (S16-5) | **ACCEPTANCE green**, incl. cash basis | `src/e2e/october.e2e.test.ts`, 22 tests, figures approved |
| R12 set one (HDFC October) | ACCEPTANCE | `src/banking/r12-set-one.e2e.test.ts` |
| R12 set two (import → match → add → reconcile) | ACCEPTANCE | `src/banking/r12-set-two.e2e.test.ts` |
| R13 cash flow | built, review pending | worked by hand by orchestrator (below); not yet signed by Dhruv |
**No acceptance backlog** for closed slices. Sheets for new work: `testing/Acceptance - <slice> (<date>).md`.

## Hand-worked figures (these must never move)
| Test | Figures |
|---|---|
| R12 reconciliation (HDFC October) | opening 50,000; +12,000, +23,600, −18,000, −1,180, +5,900 → book 72,320; statement 84,066; cleared 84,420, difference −354 (finish refused); post −354 → 0, finish; book 71,966 = 84,066 − 18,000 + 5,900; November beginning 84,066 |
| Register running balance | 50,000 / 62,000 / 85,600 / 67,600 / 66,420 / 72,320; from 10 Oct opening 85,600 |
| October cash-basis P&L | 30,600 / 15,550 / 11,750 and 0 / 11,800 (pass unchanged after G4) |
| October cash flow (R13, 1–31 Oct) | customers +36,860 (in 42,860, out 6,000) · suppliers −22,450 (in 1,500, out 23,950) · expenses −3,894 · net 10,516 · cash 70,000 → 80,516 (HDFC 71,966 + Cash 8,550); tie ok |
| Bill discount (H) | 7 × 100 less 150 → lots 6 @ 78.57 + 1 @ 78.58, INVENTORY Dr 550.00; return of 2 of 7 valued 157.14; 1,000 → 850 and 700 → 599.97 with PURCHASE_DISCOUNT 0; 1,000 paid 980 + 20 settlement → payables 0, Discount received 20 |
| Refund default (A) | credit invoice 6,000 CASH + 4,000 HDFC; refund with no account → 4,000 to HDFC, not CASH |
| Statement import (12e) | HDFC CSV 4 lines: +12,000, +23,600, −1,180, −354; in 35,600, out 1,534; re-import 0 added, 4 duplicates |

## Session 17 builder results (22 Nov, read by orchestrator)
| Builder | Tests added / changed | Moved figures | Gate |
|---|---|---|---|
| A (repository.ts) | new tests for refund account, kept money fields, zero-cost lock, PURCHASE refused; bare-PURCHASE set-ups moved to OPENING or a legacy row | one, set-up only: customers-items journal count 2→3, OBE credit 1010→1610 (OPENING posts) | with B: 1,068 / 93 |
| B (attachments, backup, imports) | audit events (attachment.uploaded/deleted, backup.restored), count-based repeated-payment import, `import.committed`, `GET /imports/last` HTTP test | none | with A: 1,068 / 93 |
| C (R13) | `src/database/cash-flow.ts` tests, 7 (orchestrator re-ran 7/7) incl. October world | none | not re-run in suite |
| D (imports/exports) | expenses import kind; 8 export datasets (P&L, BS, customer statement, customer balance detail, collections, stock ageing, inventory valuation detail, item profitability), HTTP test each | none | not re-run in suite |
| H (bill discount) | `bill-discount.test.ts` rewritten for the stock-cost rule | valuation 1,000→850; 700→599.97 (by ruling) | not re-run in suite |
| E (numbering) | running; October e2e labels only | labels only (S17-9) | — |
Note: a credit-note refund on a paid-at-once invoice is unreachable (the note settles at once), so A's default is proven on a credit invoice.

## Frontend accounting corners (his ask, S26-3) — test EVERY row through the screens once the UI exists
Each row: do it on screen → check the entry (Dr = Cr), the party statement, Trial Balance and Balance Sheet by hand.
| Corner | What to see | Rule |
|---|---|---|
| Customer in credit | INV 1,000 paid, CN 300 → statement 300 Cr (below zero); refund 300 → 0 | S26-1 |
| Supplier owes us | Bill 2,000 paid, return 500 → supplier statement 500 Dr; supplier refund → 0 | S26-1 |
| Balance Sheet presentation | Customer in credit = liability (Customer Credits), supplier owing us = asset (Supplier Credits); unapplied credit shown gross beside Receivables; applying it nets | S26-3 |
| Paid-at-once sale / bill + note | Note never touches Cash/Bank; refund is its own row | S25-2 (2) |
| Bank line → refund | Mark "Customer / Supplier refund", link existing note or create note + refund; never posted twice | S25-2 (1) |
| Cancel refund / undo bank match | Refund reversed, note credit open again | D4 (to build) |
| Discount the QBO way | Receipt 980 (20 still owed) + CN "Discount" 20 → owed nil; two statement rows | S26-2 |
| Supplier discount | Payment 980 + debit note "Discount" 20 → Discount Received 20 | S26-3 |
| GST on a note line | Default "no GST change" (GST unchanged); GST rate picked → output GST reduced | S26-3 (D5) |
| Party-level note | Note against a customer / supplier with NO invoice / bill; link one optionally; apply later | S26-2 (2) |
| Cancel each separately | Cancel receipt → note stays; cancel note → receipt stays | S26-2 (5) |
| Numbering fixes | Edit issued / cancelled → plain message; draft re-dated to next FY → next FY number; quotation → invoice dated today | S25-1 |

## Known defects, slow tests
| Item | Status |
|---|---|
| D1–D16 (audit read, `src/e2e/known-defects.test.ts`) | all 16 fixed; cases flipped to `FIXED Dn`; D10 mutation-proved by orchestrator, D9/D16 by builder |
| R10 2,000-invoice timing | bar raised 10 s → 15 s (S22: 11–12 s under full-suite load, ~6 s alone); was 6.5–7.4 s of 10 s (D11 number check scans every invoice); v32 index `idx_invoices_business_number` → 3.46 → 2.21 s (builder), flat per block |
| `engine.test.ts` fuzz | could time out under load; D: same seed and coverage, 2.95–5.3 s → ~0.13 s |
| Bare PURCHASE row posted nothing, FIFO consumed it | fixed by A (refused; use stock adjustment) |
| Attachment / restore not audited; zero-cost write-down skipped FY lock | fixed by B and A |
| Cancel guard: money on a bank line cannot be cancelled from its own screen | fixed S15, `cancel-guard.test.ts` (6), mutation-proved |
| Probes (`src/probes/`) | deleted 21 Nov (S16-10) |
| E's and G's route tests use a bare Fastify app, not `buildApi` | accepted; the two R12 e2e tests cover those routes |
| Mutation-proved | CANCELLED detection, entry-id match, cancel guard, dedupe (`held >= k`), pre-tick date, money parser, on-or-before-opening rule, preview rollback |

## Tests per slice (counts as built)
| Slice | Tests |
|---|---|
| R9 attachments | 8 HTTP + 24 engine |
| R10 import/export | 142 (codec 53, exports 20, engine+masters+routes 37, documents 21, e2e 11) |
| R11 backup | 16 + 7 |
| R12 | 112 new + 2 e2e (12a 15, 12b money-account suite, 12c 18, 12d, 12e 12, 12f 21, 12g 9) |
| S10-4 write-down | 15 |
| §13 reports | customers 15, profitability 14 |
| S16 defects | 16 + 48 new (supplier-defects 12, audit-actor 3, date-defaults 1, engine-tiny-tax 2, sales-defects 14, cash-view-defects 15) |
| R13 | 7 |
| A2/A3 slice 1 | refund-cancel, opening-refund-cancel, credit-unapply, cash-basis-cancel, statement-option-a, v42 migration, routes (a2-* files) |
| A2/A3 slice 2 | 34 new: paid-at-once-notes 6, return-and-refund 7 + routes 4, cash-basis-paid-at-once 11, statement-paid-at-once 6; total 1,726 / 142 |

# Part A — Technical checks (open unless noted; most are covered inside the gate)
| Area | Must hold (source) | Status |
|---|---|---|
| Engine | Debits = credits; unbalanced save rejected; draft posts nothing, reserves stock (DD §4.1–4.2, §6.3) | open |
| Engine | Output vs input tax never mixed; per-line tax totals (DD §13.1 — Q24 per-line pending) | open |
| Engine | Rounding rule — **lock first** (whole-rupee DD §7.4 vs exact paise; Q23 round-off line pending) | open |
| Engine | FIFO cost, COGS across layers; restore on cancel/credit (DD §6.3) | open |
| Engine | Cash vs accrual; partial payments never over-recognise (DD §4.5) | open |
| Engine | Untracked item: cost at bill, revenue at invoice; challans post nothing unless linked (DD §6.4, §8.3, §11) | open |
| Engine | Credit note pool, refund, write-off, settlement over/under (DD §8.2, §9.5, §11.6) | open |
| Engine | Opening balances balance via OBE; cancel reverses exactly, number not reused; edit keeps prior version; FY lock (DD §4.4–4.7) | open |
| API | Invalid input rejected; client totals ignored; ONE transaction per financial op; ownership scope (ARCH §3, §8) | open |
| API | Numbering: number at first save, gap for deleted draft, no double-click duplicate, reset per FY (DD §7.2, §4.6) | open — E building |
| API | Payment immutable, no overpay; customer delete only with no records (DD §9.2, §5.9) | open |
| API | Import: failed row skipped and collected | PASS (import-engine.test.ts) |
| API | Endpoint contract / error envelope | TODO (not specified) |
| Integrity | ARCH §8 checklist: debits=credits, exact reversals, drafts don't post, no destructive edits, ownership, stock never negative, FIFO ties to movements, allocations ≤ balance, credit note ≤ source, locked periods, rollback, audit chain, reports tie to journals | open (13 items) |
| Data | Migrations ordered, `PRAGMA foreign_key_check`; integrity check at startup/backup/restore; backup round-trip; attachments outside SQLite | open (backup 16+7 pass) |
| Build | tsc, vitest, vite green; lint / audit policy (never `--force`) | gates above · lint TODO |
| Security | Password rules, 5-try lockout, 1 h idle sign-out, Google sign-in, secrets never readable or committed; hashing and Phase-2 matrix not specified | open |

# Part B — User-level / acceptance (Dhruv, by hand)
**Workbook (S28):** `plan/Acceptance tests - Book Buddha (2 Dec 2026).html`: 125 cards from this file, Progress pending
slices, slice plans, review cards and S28-1 (13 "not built yet"). Results save in his browser; Export gives JSON + text.
Source conflicts for him to rule: TST-REF-2 (Refund default row vs S21-2) · TST-S21-6 (payment before opening: refused or confirm+post?).
| Area | Flow or check | Status |
|---|---|---|
| Per slice | Acceptance sheet, 3–5 hand-worked scenarios: Foundation, customers/items, invoices/payments, credit notes, challans/subscriptions, fairs, reports | open (closed slices: see above) |
| End to end | First-run setup → invoice → payment · credit note + apply · cancel-with-reversal · quote → invoice (link both ways) · recurring · allocation + bulk mark paid · refund/return/write-off | open |
| End to end | Fair as Project (Save & New, incentive, fair P&L) · subscription settlement · customer merge · forgot password + timeout · FY lock | open |
| Reports | Trial Balance, P&L (both bases), Balance Sheet, GL tie to journals; report count conflict (8 vs 17, confirm 17) | open |
| Data in/out | CSV import preview + column map (built); .xlsx / PDF export (Q16, install); challan print; backup and restore for a non-engineer | open |
| Usability | Plain-English errors, form state survives network error, negative stock blocked with "Add stock" path | open |

**S21-1 user test points** (his "elaborate" items; test on the UI as a user; ruling numbers = S21-1 list in decisions.md)
| # | As a user, try this | Expect |
|---|---|---|
| 1 | Opening set with Cash 50,000 as at 31-Mar; Cash Flow for April | 50,000 shows only as opening cash, not as money received |
| 2 | Invoice paid into HDFC; refund it, the money leaving SBI (match it from the SBI bank feed) | No account pre-filled from payment history; you must pick SBI; SBI balance falls, HDFC untouched (S21-2) |
| 4,5,7,9 | (S21-3 replaced "history") Enter any invoice, bill, payment, credit note or refund dated on/before the opening date | Warning "counted twice … move your opening date back"; posts only after you confirm; then it posts like any entry |
| 9b | Import a file with a row dated on/before the opening date | That row fails: "move your opening date back first" |
| 6 | Posted invoice dated before opening; raise a credit note dated before opening (also a purchase return on a posted bill) | Refused: "date it after the opening date" (S21-2); after re-dating, the customer owes the reduced amount |
| 12 | Export Trial Balance as PDF, Excel and CSV | Same figures; all three end with a Total row, Debit = Credit (S21-2) |
| SD | Pay a supplier bill of 1,000 with 980 | App asks: is the 20 a settlement discount or still pending? Discount → bill shows paid, entry text names the discount; pending → 20 still owed |
| SD2 | Customer pays invoice 1,000 with 980, choose "discount" (FIX-3b) | Bank 980 Dr, Discount Allowed 20 Dr, Receivables 1,000 Cr; invoice nil; statement nil; cash flow 980; GST stays on 1,000; cancel → 1,000 owed again |
| OC1 | Customer in credit 5,000 at opening; refund 3,000 from SBI next month (FIX-3c) | Opening: OBE Dr / Customer Credits Cr 5,000; refund must name SBI; statement −5,000 → −2,000; not on receivables list |
| OC2 | Supplier owes us 2,000 at opening; receive it into Cash (FIX-3c) | Supplier Credits Dr / OBE Cr 2,000; receipt Cash Dr / Supplier Credits Cr; statement back to nil |

# Part C — Go-live
All Part A rows PASS · all Part B flows PASS and signed off · every acceptance sheet VERIFIED (owner only) · open spec conflicts in decisions.md resolved for shipped features (rounding, tax placement, report count, archive, challan↔invoice).

## Acceptance-sheet template
```
# Acceptance - <slice> (<date>)
Scenario 1: <plain description>
  Inputs: <what you enter>
  Expected journals: Dr <acct> <amt> / Cr <acct> <amt> ...
  Expected stock effect: <item> <qty> ...
  App actual: <paste / screenshot figures>
  Result: PASS / FAIL  (owner initials)
```
