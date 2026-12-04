# Backend — B-F fixes, missing backend and defects: Implementation Plan (Book Buddha)

> **For agentic workers:** a BACKEND plan, in three parts. Each task names the ruling it implements, the code it
> changes (file + function, verified 2 Dec), its tests with exact figures, and "done when". Execute one task at a
> time with `superpowers:subagent-driven-development`. `repository.ts` and `server.ts` take ONE writer at a time,
> and only the orchestrator registers migrations. Before starting, read the "WORKING METHOD" section near the top of
> `context/decisions.md`.

**Status:** DRAFT for Dhruv, 2 Dec 2026 (session 28). Nothing built. Not committed.
**Written by:** two Sonnet planning workers (Part 1 + Part 3, Part 2), checked and merged by the orchestrator.
Spot-checks passed: no challan code exists; `restoreBackup` has no caller; the `app_settings` table exists;
`opening_supplier_credit_applications` is keyed on `bill_id`; the credit-note apply route exists; slice 3 claims v43/v44.

**Goal:** Close the backend before and alongside the frontend:
- **Part 1:** build your Batch B–F review changes (S28-1).
- **Part 2:** build the backend that designed screens still lack (each item marked BUILD v1, BUILD LATER or HIDE, for
  your call).
- **Part 3:** fix the small known defects (server errors on bad input, the error format, statement date range, the
  thin audit list).

**Architecture:** the existing books engine: Fastify routes in `book-buddha/src/api/`, `AccountingRepository` in
`book-buddha/src/database/repository.ts`, SQLite migrations in `migrations.ts` (now v42; Batch A slice 3 takes v43
and v44, so this plan's migrations start at the next free number). Postings only through `postJournalEntry`, audit
only through `appendAuditEvent`. Amounts in integer paise.

**Tech stack:** TypeScript, Fastify 5, better-sqlite3, zod, Vitest. No new package.

**Spec and rulings:** `context/decisions.md` S28-1 (B–F review), S28-2 (Dhruv alone decides), S26-x (Batch A),
the open questions O-1 and O-2; `spec/Design Document - Book Buddha (9 Nov 2026).md`; `context/app-flow.md`;
screen designs in `context/design/frontend-report/`; the frontend plan `plan/Frontend - Master build plan (2 Dec 2026).md`
(Appendix A says which screen needs which item).

## Global constraints
- The fixed parts never bend: automatic double entry; a tamper-evident audit (every new action writes an audit
  event); cancel-with-reversal (no edit or delete of posted entries).
- Every document the app creates is numbered by the app (S17-4). Money is integer paise.
- **Gates** (from `book-buddha/`): `npx tsc --noEmit -p .`, then `npx vitest run --root .`, then `npx vite build`.
  Read the counts. A red ACCEPTANCE figure = STOP. The hand-worked figures in `context/Testing.md` never move.
- Line endings: LF for repository.ts, reports-customers.ts, open-items.ts and tests; CRLF for server.ts.
- Commit by explicit paths, one idea per commit, announced first; push only on a separate yes.

## How the three parts fit with Batch A and the frontend
- **Can start at once** (no Batch A dependency): Part 3 DEF-1, DEF-2, DEF-4, DEF-6, DEF-7, DEF-8, DEF-9 (S31-5); Part 1 BF-6 to BF-11; DEF-3 before
  slice 3 Task 7.
- **Waits for Batch A slice 3:** Part 1 BF-3 (expenses) and BF-5 (overpayments, written as slice 3 Tasks 5b/7b);
  most of Part 2 (merge, allocation, write-off, challan and PO numbering).
- **Frontend dependency:** frontend Phases 0–4 need none of this. Phase 5 (getting paid) needs Batch A slices 3–4,
  BF-5 and MB-3 (allocation, if BUILD v1). The Supplier Balance Detail report (BF-4) is needed by Phase 9.
- **Your calls before building:** the open questions at the end of Part 1/3 (11) and Part 2 (15), each with a
  recommendation. G3 in the frontend plan (hide or build the missing screens) is settled by your BUILD/LATER/HIDE
  picks in Part 2.

---

## Part 1 — Batch B–F changes (S28-1)

Rulings: S28-1 (his review, 2 Dec), S28-2 (Dhruv alone decides; every open point below goes to him with a recommendation). Facts verified in code on 2 Dec (branch `autonomous/book-buddha-finish`, migration v42). Line numbers are from today's files and drift once slice 3 lands.

**Migration numbers.** Slice 3 already claims **v43 and v44**. Every migration below says "next free number after v44, registered by the orchestrator" (written MIG-A, MIG-B). Never hard-code a number in a worker brief.

**Hard rules for every task below (restate in each brief):** CBM first; never open `.env` / `config.json` / `*.db`; no file in `context/`; no commit / install / delete; never edit an existing test (report moved figures to the orchestrator); `repository.ts` (LF) one worker at a time; `server.ts` is CRLF; money is integer paise; correction by reversal only; every action audited.

### 0. Where every S28-1 item lands (each appears exactly once)

| S28-1 item | Result | Task / frontend phase |
|---|---|---|
| B1-F1 one confirmation, two checkboxes | frontend + 1 tiny optional route | BF-1 |
| B3-F1 keep minus line | record only, nothing to build | already built (S22-3 `openingCreditLines`, `reports-customers.ts:412`) |
| B3-F2 "Apply credit now" after an undo | **frontend only** | Frontend: money-in phase (S15.4 / S12.3). Routes exist: `POST /credit-notes/:id/applications`, `POST /opening-customer-credits/:id/applications` (inventory E rows 104, 142) |
| B4-F1 opening supplier credit on credit expenses | build | BF-3 |
| B4-F2 Supplier Balance Detail | build | BF-4 |
| Overpayments, customer AND supplier (+ GST service advance) | build, appended to slice 3 | BF-5 |
| C3 (F1 keep, F3 keep, F2 ruled) | **no change**, record only | `computeTaxBreakdown` already does it (taxable = subtotal − discount + extra charge) |
| C5-F1 reason required to reopen FY | build | BF-6 |
| C5-F2 any user for v1, owner-only with Phase 2 roles | record only; frontend shows no role gate in v1 | nothing to build |
| D3-F1 PDF "?" warning | build | BF-7 |
| E2-F1 bad ISBN-10 warning | build | BF-8 |
| E2-F2 upper-case codes + conversion | build | BF-9 |
| F1-F1 audit verify at start-up / after restore | build | BF-10 |
| F1-F2 fingerprint on backups / month-end | build (month-end UNVERIFIED) | BF-11 |
| OK as built: B2, C1, C2, C4, C6, C7, D1, D2, E1, F2 and calls C2-F1, C6-F1, D1-F1, D2-F1, F2-F1, F2-F2 | nothing | none |

Built tasks in Part 1: BF-1 (optional), BF-3 … BF-11 = 10. Frontend-only: B3-F2 (and BF-1 if he declines the route). Record-only: B3-F1, C3, C5-F2, the OK list.

---

### BF-1 — B1-F1: one confirmation, two checkboxes (frontend + one small read route)

| | |
|---|---|
| Ruling | S28-1 (1): entry before the opening date AND in a past month → ONE dialog, TWO separate checkboxes; engine keeps both confirms. |
| Current | Both flags already exist side by side in one request: `recordPayment` options `confirmBeforeOpening` + `confirmBackdatedMonth` (`repository.ts:3890-3891`) and the route schemas (`server.ts:140,154`; `money-movement-routes.ts:46,60`). BUT the two checks run one after the other: `assertOverlapConfirmed` (`repository.ts:3761`) throws first, `assertPostable` (`:3751`) second, so a client that only reacts to errors sees the second prompt after confirming the first. `isBackdatedMonth` (`:1162`) is public; `openingDateOf` (`:3729`) is not. |
| Change | **Engine: nothing.** Recommended small addition so the dialog can show both boxes up front: `AccountingRepository.postingChecks(businessId, date): { beforeOpening: boolean; openingDate: string \| null; backdatedMonth: boolean; periodLocked: boolean }` (read-only, wraps `openingDateOf`, `isBackdatedMonth`, FY status) and `GET /posting-checks?businessId=&date=` in `server.ts`. No migration. If he declines the route the frontend computes it from `GET /settings/today` + `GET /opening-balances`, and sends both flags once both are ticked. |
| Tests | `src/api/posting-checks-routes.test.ts`: `reports both flags` (opening 2026-04-01, today 2026-07-15, date 2026-03-10 → `beforeOpening:true, openingDate:"2026-04-01", backdatedMonth:true`); `neither` (date = today → both false); `locked year` (`periodLocked:true`); `unknown business` → 400; `same-day posting with both flags in one POST /invoices/:id/payments succeeds once` (proves the engine takes both). |
| Order / risk | Independent; tiny. Risk: duplicating the rule in a second place; keep it a thin wrapper over the two existing helpers. |
| Done when | `npx vitest run --root . src/api/posting-checks-routes.test.ts` → 5/5; tsc 0. |

### BF-3 — B4-F1: opening supplier credit usable on expenses bought on credit

| | |
|---|---|
| Ruling | S28-1 (3): opening supplier credit usable on expenses on credit too, "after slice 3". Supersedes S23-1 "bills only". |
| Current | `applyOpeningSupplierCredit` (`repository.ts:9877-9973`) takes `billId` only, refuses non-PAYABLES, other supplier / business, over-credit, over-owed; posts Dr PAYABLES / Cr SUPPLIER_CREDITS (fair: via INTER_FAIR_CLEARING); `unapply…` at `:9980`. Table `opening_supplier_credit_applications.bill_id` is **NOT NULL** (`opening-supplier-credit-applications-schema.ts:24`). Readers: bill paid sum `:6768`; supplier statement inner-joins `purchase_bills` (`:8129`, would silently drop an expense use); `:4709` (cash-view reader), `:9789`, `:9864`, `:10041`. The expense paid sum is `getExpense` `:7807-7826` (supplier_payments only). |
| Change | MIG-A (after slice 3's v44): **rebuild** `opening_supplier_credit_applications` (v9 pattern, `transactional:false`, `foreign_keys` OFF, `foreign_key_check` empty): `bill_id` nullable, new `expense_id` REFERENCES expenses, `CHECK ((bill_id IS NULL) <> (expense_id IS NULL))`, keep both indexes + new one on `expense_id`. File `src/database/opening-supplier-credit-expense-schema.ts`. `applyOpeningSupplierCredit` input gains `expenseId?` (exactly one of billId/expenseId); expense branch needs FINALIZED, `paymentAccount PAYABLES`, same supplier and business, `owed = totalPaise − paidPaise`; entry id `je-opening-supplier-credit-apply-<id>`, `sourceType "EXPENSE"`. `getExpense` paid sum adds the live uses (as `:6768` does for bills). Fix every reader above to LEFT JOIN and cover expenses (statement row `OPENING_CREDIT_APPLIED`/`OPENING_CREDIT_USED` with `documentId` = the expense). Route `POST /opening-supplier-credits/:id/applications` body schema (`server.ts:177`) gains optional `expenseId`, `billId` becomes optional, refine exactly-one. Undo works unchanged (reads entries by id). |
| Tests | `src/database/b4f1-opening-credit-on-expense.test.ts`: opening supplier credit 5,000 (supplier owes us), credit expense 8,000 → use 3,000 → Dr Payables 3,000 / Cr Supplier Credits 3,000; expense owes 5,000, credit left 2,000; statement closes 3,000 before and after the use (same invariant as S23-1); `pay 5,500 on the expense refused, 5,000 settles`; undo → expense owes 8,000, credit 5,000; refusals: other supplier, other business, DRAFT expense, paid-at-once expense, more than left, more than owed; fair expense → two entries via INTER_FAIR_CLEARING, each fair's TB balances; cash basis: use counts in the use month; `migration-v??-opening-supplier-credit-expense.test.ts`: v(prev) DB with 2 bill uses → rows + ids kept, `foreign_key_check` empty, second run no-op, expense_id + bill_id both set refused. Existing S23-1 tests must pass unchanged. |
| Order / risk | After slice 3 Task 5 (copies the same pattern for debit notes; one rebuild approach, not two). Needs `repository.ts` exclusive. Risk: silent drop in a missed INNER JOIN, so grep `opening_supplier_credit_applications` after the change and prove each reader with an expense use (the test list above does). October figures must not move. |
| Done when | the new files green + full suite same count + new tests; tsc 0; vite OK. |

### BF-4 — B4-F2: Supplier Balance Detail report

| | |
|---|---|
| Ruling | S28-1 (3): report with the frontend reports; mirror of customer balance detail incl. the minus line for unused supplier credit. |
| Current | Customer side: `buildCustomerBalanceDetail` (`reports-customers.ts:368`), `openingCreditLines` (`:412`, minus lines), `AccountingRepository.getCustomerBalanceDetail` (`repository.ts:1735`), route `/reports/customer-balance-detail`, export `customerBalanceDetailTable` (`exports.ts:462`), PDF in `PDF_REPORT_TITLES` (`pdf-report.ts:20`). Supplier side has only flat `getPayables` (`:8019`, wraps private `openSupplierItemRows` `:10165`) and no per-supplier grouping. |
| Change | New `src/database/reports-suppliers.ts`: `buildSupplierBalanceDetail(db, filter)` returning `{asAtDate, groups:[{supplierId, supplierName, items:[{documentId, kind:"BILL"\|"EXPENSE"\|"OPENING"\|"OPENING_CREDIT", number, date, dueDate, fairId, totalPaise, settledPaise, outstandingPaise}], subtotalPaise}], totalPaise, openingCreditsPaise}`. Open items come from `openSupplierItemRows` (make it exported from a small module or pass through a public `getOpenSupplierItemsDetailed`, since it is private). Minus line: each live `opening_supplier_credits` with amount − receipts − live uses (bills AND, after BF-3, expenses) > 0 → `kind OPENING_CREDIT`, totals negative, outstanding = −left; filtered like `openingCreditLines` (fair filter drops them; asAt keeps those with `as_at <= asAt`). After slice 3: also unused debit-note credit (`purchase_return_applications`) and BF-5 supplier credits, as further minus kinds (stub the hook; do not build before they exist). Route `GET /reports/supplier-balance-detail` (query: businessId, supplierId, fairId, asAtDate; same zod as `receivablesQuery`). Export dataset `supplier-balance-detail` (`EXPORT_DATASETS`, `REPORT_PARAMS` gains `supplierId`, `fairId`, `asAtDate`; `ExportScope` gains `supplierId`), PDF entry "Supplier Balance Detail". Customer PDF exists → supplier PDF too. No migration. |
| Tests | `src/database/b4f2-supplier-balance-detail.test.ts`: bill 8,000 paid 3,000 → item outstanding 5,000; expense on credit 1,200 → 1,200; opening supplier credit 5,000 with 2,000 received → minus line −3,000; subtotal 5,000 + 1,200 − 3,000 = **3,200**; `totalPaise` equals `Payables − unused opening credit` for the same filters (tie to `getPayables`); fair filter excludes the opening credit; reversed credit not shown; `src/api/b4f2-routes.test.ts` + export test: CSV columns, PDF returns `%PDF`, `supplierId` accepted only by this dataset. |
| Order / risk | Read-only; parallel with anything not editing `repository.ts` (only the small export of the open-item rows touches it; do that as a 3-line edit in the same worker slot as BF-3 or later). Risk: a hole between this report and the supplier statement closing; the tie test guards it. |
| Done when | `npx vitest run --root . src/database/b4f2-supplier-balance-detail.test.ts src/api/b4f2-routes.test.ts` green; full suite green; tsc 0. |

### BF-5 — Overpayments, customer AND supplier, with GST on service advances (append to slice 3)

**Dependency:** goes into **`plan/A2-A3 Slice 3 - Party-level notes and discounts build plan (1 Dec 2026).md` as Task 5b "Overpayment excess becomes credit" and Task 7b "reports, cash basis"**, after Task 5 (supplier credit use) and Task 6 (FIX-3b removal: it deletes `settlementDiscountPaise` / `remainder` from `recordPayment` / `recordSupplierPayment`, the same functions). Uses MIG-B (next free after BF-3's MIG-A, or slice 3's v44 if he wants it inside slice 3). Needs slice 3 Q1 yes first (FIX-3b removal). Not before.

| | |
|---|---|
| Ruling | S28-1 (4): allow, SHOW the excess, ask before saving it as credit (typo guard); liability Customer Credits / asset Supplier Credits, never income; cash basis counts it when applied; goods advance: GST deferred; taxable-service advance: GST due on receipt (CGST s.13). |
| Current | `recordPayment` (`repository.ts:3887`) refuses `amountPaise > invoiceOutstandingPaise` ("Payment cannot exceed the invoice outstanding balance"); `recordSupplierPayment` (`:7915`) refuses `amount + discount > outstanding` ("Payment cannot exceed the outstanding balance"). Bank categorisation (`banking/review-queue.ts:643`) repeats the cap and then calls both. Payments are per invoice / per document; `payments.amount_paise` is read by statements (`reports-customers.ts:119`), cancel, cash flow, register. Nothing stores an excess. |
| Design | **Keep `amount_paise` = the settled part (≤ outstanding)** so no existing reader changes. The excess is a separate record + a separate entry in the same transaction and date. New option on both functions: `excess?: { confirmed: true; kind: "ORDINARY" \| "SERVICE_ADVANCE"; gstRateBasisPoints?: number; taxType?: "CGST_SGST" \| "IGST" }`, and the money argument becomes the full amount received: `amountPaise` = settled part, `excess.amountPaise` = extra. Without `excess.confirmed`, an over-cap amount is refused with the **typed refusal** of DEF-2: `code "EXCESS_NEEDS_CONFIRMATION"`, `details {outstandingPaise, excessPaise}` so the UI shows the excess (typo guard) and asks. |
| New tables (MIG-B) | `party_credits(id, business_id, party_kind CUSTOMER\|SUPPLIER, customer_id, supplier_id, payment_id, payment_kind, kind ORDINARY\|SERVICE_ADVANCE, amount_paise, gst_paise, gst_rate_bp, tax_type, as_at, journal_entry_id, reversed_at)`; `party_credit_refunds`, `party_credit_applications` (copy the opening-credit trio, `opening-credits-schema.ts:21-92`; applications target an invoice for customers; bill or expense for suppliers; reversals by `reversed_on` + `reversal_entry_id`). Exactly one of customer_id / supplier_id (CHECK). Money-account triggers as in v38. |
| Journals, hand figures (paise ×100 shown in rupees) | **Customer ordinary:** owes 5,000, pays 5,500 → entry 1 (existing `je-payment-<id>`) Dr Bank 5,000 / Cr Receivables 5,000; entry 2 (`je-payment-excess-<id>`) Dr Bank 500 / Cr Customer Credits 500. Net = **Bank 5,500 Dr / Receivables 5,000 Cr / Customer Credits 500 Cr**. Two entries (not one three-line entry) so cash-flow, register and cancel readers of `je-payment-%` keep reading one bank line equal to `amount_paise`. **Supplier:** bill 5,000 left, paid 5,500 → entry 1 Dr Payables 5,000 / Cr Bank 5,000; entry 2 Dr Supplier Credits 500 / Cr Bank 500 → net **Payables 5,000 Dr / Supplier Credits 500 Dr / Bank 5,500 Cr**. **Use** (customer): excess 500 on a new invoice 800 → Dr Customer Credits 500 / Cr Receivables 500, invoice owes 300 (copy `applyOpeningCustomerCredit` `:9504`). **Refund:** Dr Customer Credits 500 / Cr Bank 500. Supplier mirrors (`applyOpeningSupplierCredit` pattern). Cross-fair via INTER_FAIR_CLEARING exactly as the openers. |
| **Service advance GST (FOR DHRUV'S OK)** | Simplest correct posting: the customer's extra is treated as GST-**inclusive**, rate chosen at the confirm (default = his usual service rate; no default is assumed here; UNVERIFIED which). Excess 500 @ 18%: GST = 50,000 × 18 / 118 = 7,627 paise (Rs 76.27), net 42,373. Entry 2 becomes Dr Bank 500.00 / Cr Customer Credits 423.73 / Cr Output GST 76.27 (split CGST/SGST per the engine's existing split rule, or IGST by the chosen `taxType`). **Use on a later invoice:** the invoice posts its own output GST, so the advance's GST must be taken back: Dr Customer Credits 423.73 + Dr Output GST 76.27 / Cr Receivables 500.00. **Refund of an unused service advance:** Dr Customer Credits 423.73 + Dr Output GST 76.27 / Cr Bank 500.00 (a refund voucher, GST reversed). Items carry no goods/service flag today (`createItem` insert `repository.ts:1636`), so the app cannot guess: **an explicit choice at the confirm** ("This is an advance for services"). Goods advance and ordinary credit post no GST. Statutory source to confirm with Dhruv: CGST Act s.13 time of supply (services = on receipt); receipt voucher and refund voucher duties (s.31, UNVERIFIED subsection). Supplier side: input-tax mirror is **not** built (we do not claim ITC on a prepayment until the bill; stated, for his OK). |
| Reports | Customer/supplier statements: a new row type `EXCESS_CREDIT` (−500 customer, +500 supplier sign per option (a): closing = Receivables − Customer Credits), uses and refunds as rows like `CREDIT_USED` / `CREDIT_APPLIED`. Customer Balance Detail (existing) and BF-4 get a minus line for unused excess. Cash basis: the excess counts as collected income only when applied to an invoice (discharge list beside slice 3 Task 7's per-note ledger), never at receipt; undo takes it back. |
| Cancel | Cancelling the payment cancels its excess entry too; **refused while the excess is used or refunded** ("undo the use / cancel the refund first", the slice 3 cancel-order rule). |
| Bank categorisation | `review-queue.ts:643` stops refusing: a line larger than outstanding returns a preview `{settlePaise, excessPaise}`; commit requires `excess.confirmed`; undo-match (`POST /bank-feed/lines/:id/undo`) reverses both entries. Excess "at bank categorisation or later" = same code path; "later" = a bank line categorised as "Customer advance / Supplier advance" with no invoice: **open question Q-BF5**. |
| Tests | `src/database/a3-overpayment-credit.test.ts`: the three figures above (customer 5,500 on 5,000; supplier 5,500 on 5,000; service advance 500 @ 18% split 423.73 / 76.27, TB balances); refused without confirm with `EXCESS_NEEDS_CONFIRMATION`; use 500 on 800 invoice → owes 300; over-use refused; refund 500; undo use; cancel order; cross-fair; cash basis: excess received in Dec, used in Jan → accrual P&L unchanged, cash P&L moves in Jan; statement closing −500 then 0 after use; `a3-overpayment-bank.test.ts` for the review queue; `src/api/a3-overpayment-routes.test.ts`; migration test. October must not move (no overpayment in October). |
| Order / risk | After slice 3 Tasks 5–6; `repository.ts` exclusive; biggest risk is the many readers of payments and the cash-basis walk: keep `amount_paise` semantics and add the excess as its own document type in the walk. Needs Dhruv's OK on the GST design and Q-BF5. |
| Done when | all new files green; full suite green with only the slice 3 deletions as count change; October unmoved; tsc 0; vite OK. |

### BF-6 — C5-F1: reason REQUIRED to reopen a locked financial year

| | |
|---|---|
| Ruling | S28-1 (6). C5-F2 (any user in v1) needs no code. |
| Current | `setFinancialYearLocked(id, locked, reason?)` (`repository.ts:8482-8504`) writes audit `FINANCIAL_YEAR_REOPENED` with the optional reason; route `POST /financial-years/:id/lock` uses `lockInput` (`server.ts:133`, `reason` optional). About 12 unlock calls in tests pass no reason (grep `setFinancialYearLocked(…false` / `locked: false`: `financial-year-lock.test.ts`, `opening-balances.test.ts`, `payment-cancellation.test.ts`, `stock-journal.test.ts`, `internal-transfers.test.ts` and others). |
| Change | In the repository (single door): `if (!locked && (reason === undefined \|\| reason.trim() === "")) throw new RepositoryValidationError("Say why you are reopening this financial year.")` placed before the `status === wanted` early return only when the year is actually LOCKED (reopening an already-open year stays a no-op). Route: `lockInput.superRefine`: `locked:false` requires `reason` (so the 400 carries `issues` with path `reason`). Lock (locked:true) reason stays optional. No migration. |
| Tests | `src/database/c5f1-reopen-reason.test.ts`: reopen with no reason → 400, year stays LOCKED, no audit row; with `"   "` → 400; with "Auditor asked for a correction" → OPEN and audit event `FINANCIAL_YEAR_REOPENED` carries that reason (read `reason` column); lock without reason still works; already-open year with no reason → no-op, no error; route: 400 body has `issues[0].path == ["reason"]`. **Orchestrator updates the ~12 existing reopen calls** (add a reason string; no figure moves); list file:line in the worker report. |
| Order / risk | Independent of everything; one-line repository edit (`repository.ts` slot). Risk: test churn only. |
| Done when | new test green; the ~12 updated tests green; full suite same count + new; tsc 0. |

### BF-7 — D3-F1: warn before a PDF if any text will print as "?"

| | |
|---|---|
| Ruling | S28-1 (7): before a PDF download warn if any text will print as "?", let him continue or cancel. |
| Current | `pdfSafe` (`pdf-report.ts:69`) replaces anything outside Latin-1 / Devanagari / Gujarati with "?" (rupee sign becomes "Rs"). Export route (`export-routes.ts:35-85`) renders `buildExport` → `renderReportPdf`. The title, company name and period label also go through `pdfSafe`. |
| Choice | **A separate check route**, `GET /exports/:dataset/pdf-check?…same filters…`, not a flag on the PDF response: the PDF body is a binary stream, a warning has to arrive BEFORE the download starts, and the same filters are reused so the check sees exactly the table that would print. One source of truth: export `findUnprintable(text)` from `pdf-report.ts` using the same character class as `pdfSafe`. |
| Change | `pdf-report.ts`: `export function unprintableCharacters(text: string): string[]` (distinct chars `pdfSafe` would turn into "?", with the ₹ case excluded). `export-routes.ts`: new route returns `{ ok: boolean; count: number; samples: Array<{ column: string; row: number; text: string; characters: string[] }> }` (max 10 samples, row = 1-based position in the table; also checks company name and title as `column "Company name"`). Non-PDF datasets → 400 with `PDF_NOT_AVAILABLE_MESSAGE`. No migration. |
| Tests | `src/api/d3f1-pdf-check-routes.test.ts`: customer named "Ravi Sharma" → `ok:true,count:0`; customer "Café Zoë" (Latin-1) → ok; "राम स्टोर्स" and "રામ સ્ટોર" → ok (Noto fonts); "Tanaka 田中" → `ok:false, count:1`, `samples[0].characters == ["田","中"]`, column "Customer"; emoji in an item name on `inventory-valuation-detail` → flagged; "₹ 5,000" in a text cell → NOT flagged; company name with "–" (en dash U+2013) → flagged (it is outside Latin-1: surprising, so the test pins it); unknown dataset → 400; dataset without PDF → 400; the PDF route itself unchanged (`%PDF`). |
| Order / risk | Independent (no `repository.ts`). Risk: a character `pdfSafe` keeps but the font cannot draw; out of scope (covered by `pdf-fonts.test.ts`). |
| Done when | `npx vitest run --root . src/api/d3f1-pdf-check-routes.test.ts src/import-export/pdf-fonts.test.ts` green; full suite; tsc 0. |

### BF-8 — E2-F1: bad ISBN-10 check digit → warn, allow save

| | |
|---|---|
| Ruling | S28-1 (8). |
| Current | `normaliseBarcode` (`barcode.ts:32-43`) already keeps a bad-check-digit ISBN-10-looking code "as typed" (tested in `s23-item-barcode`); `createItem` (`repository.ts:1624`, returns a string id) and `updateItem` (`:1660`) call it; routes return `{id}` (201, `server.ts:1309`) and `{ok:true}` (`:1315`). No warning is produced anywhere. A plain 10-digit in-house code that is not an ISBN would also match. |
| Change | `barcode.ts`: `export function barcodeWarnings(raw: string): Array<{ code: "ISBN10_BAD_CHECK_DIGIT"; message: string }>` (pure: strip as normalise does; `/^\d{9}[\dXx]$/` and `!isbn10IsValid` → warning "This looks like an ISBN-10 but its check digit does not match. Check it against the book. You can still save it."). Routes `POST /items` and `PATCH /items/:id` add `warnings` to the JSON **only when non-empty** (existing `toEqual({ok:true})` tests stay valid). The existing duplicate signal stays in `/items/duplicates`. No repository signature change, no migration. |
| Tests | `src/database/e2f1-isbn-warning.test.ts`: `0-306-40615-2` (valid) → no warning, stored `9780306406157`; `0-306-40615-3` (bad digit) → one warning, item saved, stored as typed `0306406153`; `080442957x` (valid, lower x) → none; 9-digit code → none; EAN-13 → none; in-house `ABC1234567` → none; a plain 10-digit non-ISBN `1234567890` → warning (documented false positive); PATCH with bad digit → 200 `{ok:true, warnings:[…]}`; POST → 201 `{id, warnings}`; clearing a barcode (null) → none. |
| Order / risk | Tiny; independent of `repository.ts`. Run BEFORE BF-9 (same file `barcode.ts`). |
| Done when | new test green + `s23-item-barcode.test.ts` unchanged green; tsc 0. |

### BF-9 — E2-F2: upper-case in-house codes at save and scan; one-time conversion with a collision report

| | |
|---|---|
| Ruling | S28-1 (8): upper-case at save and scan, keep stripping hyphens; existing codes: FIRST list codes that would collide after upper-casing / hyphen removal and have HIM resolve them, then update. |
| Current | `normaliseBarcode` strips spaces and hyphens, keeps case (`barcode.ts:32-43`), converts a valid ISBN-10 to ISBN-13; barcodes are **deliberately not unique** (`item-barcode-schema.ts:6-9`), so identical stored codes are NOT a collision. Scan compares `item.barcode === code` (`findItemsByBarcode`, `repository.ts:2483-2493`), so after the change an old lower-case stored code would stop matching a scan. Existing codes were already hyphen-stripped at save (v41), so the only new collisions are **distinct stored values that differ only by case** within one company. |
| Change | (1) `normaliseBarcode`: after the checks, `code = stripped.toUpperCase()` (this also covers the `x` → `X` special case). (2) `findItemsByBarcode`: compare on the upper-cased form of the stored value as well (`(item.barcode ?? "").toUpperCase() === code`) so scans work before conversion. (3) Conversion as a **repository method, not a migration**: `previewBarcodeCaseConversion(companyId?): { toConvert: number; conflicts: Array<{ companyId; code /*upper-cased*/; items: Array<{ itemId; name; storedCode; active: boolean }> }> }` and `applyBarcodeCaseConversion(companyId?): { converted: number; conflicts: … }` which converts only when `conflicts` is empty (all-or-nothing, one transaction, one audit event per item `item.barcode_uppercased` with before/after). Routes: `GET /items/barcode-case-conflicts?companyId=` and `POST /items/barcode-case-conversion`. **Why not a migration:** a migration that throws on a collision blocks start-up AND `restoreBackup` (it opens the repository, `backup.ts:558`), and a migration that silently skips leaves the owner unaware; an explicit action gives the report he asked for. No migration number consumed. |
| Report he sees | One block per colliding code: "Code `ABC1234` is used by 2 items that differ only in capital letters: **Maths Class 5** (`abc1234`, active) and **Maths Class 5 workbook** (`ABC1234`, active). Change one of the codes, or confirm they are the same book." He resolves each by editing an item's barcode (`PATCH /items/:id`, no new route), then re-runs the conversion. Nothing is merged or deleted; no item is touched while any conflict remains. |
| Tests | `src/database/e2f2-barcode-uppercase.test.ts`: save `abc-123` → stored `ABC123`; ISBN-10 valid stored as ISBN-13 unchanged; scan `abc123` finds item saved as `ABC123` and an old lower-case `abc123`; preview with items `abc123` and `ABC123` (same company) → 1 conflict naming both, `toConvert` counts the others; apply → refuses (returns the conflict), nothing changed (assert every `items.barcode` byte-equal); after he PATCHes one to `ABC124`, apply → converted 2, one audit event each with before/after; two items with identical `ABC123` (already shared) → NOT a conflict, converted; different companies with `abc1`/`ABC1` → not a conflict; inactive items included in the check; re-run apply → `converted 0`. Existing barcode tests that assert a lower-case stored code (`s23-item-barcode`, `import-masters`) will move: orchestrator updates them and lists the figures. |
| Order / risk | After BF-8 (same file); `repository.ts` slot (small). Risk: import (`import-masters.ts` 10 barcode refs) and OCR matching (`ocr/match.ts`) must use `normaliseBarcode`; check by grep after the change. |
| Done when | new test green; full suite with the listed updated tests; tsc 0. |

### BF-10 — F1-F1: verify the audit chain at start-up and after a restore; banner names the first broken event

| | |
|---|---|
| Ruling | S28-1 (9). |
| Current | `verifyAuditChain(db)` (`audit-log.ts:179-264`) returns `{ok, checked, headHash}` or `{ok:false, checked, brokenAtId, position, failure, message}`; `AccountingRepository.verifyAuditChain()` (`repository.ts:1152`); `GET /audit/verify` (`server.ts:2010-2015`) **drops `headHash`**. Nothing calls it automatically. App start-up is `src/api/main.ts` → `createApi` (`server.ts:2141`) → `new AccountingRepository(path)`. Restore is offline with no route (`restoreBackup`, `backup.ts:480`): it constructs the repository on the restored file (`:558`). Migrations write no audit events and run before `requireAuditActor` (`server.ts:833`). |
| Change | Repository: `lastAuditCheck: { trigger: "STARTUP"\|"RESTORE"\|"MANUAL"; checkedAt; ok; checked; headHash?; brokenAtId?; failure?; message? }`, filled by `runAuditCheck(trigger)`; called once at the end of the constructor (`trigger STARTUP`; reads the whole chain, O(n), accepted for a single-PC app). In `restoreBackup` after the restored repository opens, read `repo.lastAuditCheck`, add `auditCheck` to `RestoreResult` and, if not ok, a first-position warning: "The saved history of changes was altered at event #N (what happened); do not rely on the books until you have looked at it." (A broken chain after restore does NOT roll back the restore: the owner needs his data and the pre-restore copy exists.) Routes: `GET /audit/status` returns `lastAuditCheck` (the banner reads it on app load, cheap); `GET /audit/verify` now also returns `headHash` and `trigger:"MANUAL"` and refreshes `lastAuditCheck`. Persisting the result is unnecessary: it is recomputed each start. No migration. |
| Tests | `src/database/f1f1-audit-startup.test.ts`: clean DB → opening a new repository gives `lastAuditCheck.ok true, checked N, trigger STARTUP`; tamper one row as `audit-chain.test.ts` does (UNVERIFIED which technique; copy it) and reopen → `ok false, brokenAtId = that id, failure HASH_MISMATCH`, message names the event id; truncated tail → `TAIL_TRUNCATED`; restore a backup whose audit row was edited → `RestoreResult.auditCheck.ok false` and `warnings[0]` names the event; restore of a clean backup → ok; `GET /audit/status` and `/audit/verify` shapes incl. `headHash`; a start-up check never throws on a broken chain (the app must still open). |
| Order / risk | Constructor edit in `repository.ts` (slot); `backup.ts` + `server.ts` small. Risk: start-up time on a huge log (measure on the 2,000-invoice R10 test; keep the 15 s bar). |
| Done when | new test green; `backup.test.ts` + `audit-chain.test.ts` unchanged green; full suite; tsc 0. |

### BF-11 — F1-F2: print the latest audit fingerprint on backups and month-end reports (unkeyed hash kept for v1)

| | |
|---|---|
| Ruling | S28-1 (9). |
| Current | The fingerprint is `headHash` of the last verified row (`audit-log.ts:263`). `createBackup` (`backup.ts:327-392`) writes a manifest validated by `manifestSchema` (`:78-100`, non-strict `z.object`, `formatVersion` literal 1); the backup copy is `db.backup(dbCopy)` (`:341`), `describeDatabase` reads it (`:146`). Reports are PDFs via `renderReportPdf` (`pdf-report.ts:142`) whose footer is "Page x of y" (`:254-264`). "Month-end report" is **not a defined thing in code** (UNVERIFIED): treat it as the trial balance / P&L / balance sheet PDFs. |
| Change | Pure helper `auditFingerprintOf(db): { headHash: string; eventCount: number } \| null` in `audit-log.ts` (reuses `verifyAuditChain`; null when the chain is broken or empty). Backup: compute it from the **copy** (`dbCopy` opened read-only), not the live database (the live log moves while copying), add optional `auditFingerprint: z.object({ headHash, eventCount }).nullable().optional()` to `manifestSchema` (old manifests still parse; `formatVersion` stays 1), show it in the backup list. PDF: `PdfReportInput.auditFingerprint?: string`; footer line "Audit fingerprint: <first 16 hex of headHash> (N events)" on every page; `export-routes.ts` fills it from `repository.verifyAuditChain()`; a broken chain prints "Audit history failed its check" instead of a hash. CSV/XLSX unchanged. No migration. |
| Tests | `src/backup/f1f2-fingerprint.test.ts`: backup manifest carries `headHash` equal to the one `verifyAuditChain` gives for that backup file; an old manifest without the field still lists; after more events the live head differs but the backup's stays; `pdf` test (`compress:false`): footer text contains the 16 hex chars and the event count on every page of a 2-page report; broken chain → the warning text. |
| Order / risk | After BF-10 (reuses its helper). Risk: the manifest field is optional so no format bump. |
| Done when | new test green; `backup.test.ts`, `pdf-fonts.test.ts`, `export-routes.test.ts` unchanged green; full suite; tsc 0. |

---


---

## Part 2 — Missing backend

> Read-only plan, 2 Dec 2026. Nothing here is built. Dhruv alone decides every BUILD / LATER / HIDE below (S28-2). Facts were checked in code on branch `autonomous/book-buddha-finish` (migration v42). **Absence check:** one case-insensitive search over non-test `book-buddha/src` for `challan | purchase_order | customer_merge | bad_debt | write_off | custom_field | error_log` returned 0 hits, so every "missing" below is confirmed missing. The graph marks `repository.ts` as partly indexed, so this literal search was the check that counted.

**Rules every item obeys (not repeated below):** posting is automatic double entry; every new action writes an audit event (R6); nothing posted is edited or deleted, only cancelled with a reversal; money is integer paise; documents the app creates get an app number (S17-4), documents received from others keep their own number; new dated postings take `confirmBeforeOpening` + `confirmBackdatedMonth` and respect the FY lock; inactive masters are refused (`assertMasterActive`). Migrations are numbered "next free" and registered only by the orchestrator. `repository.ts` is touched by one worker at a time, so each slice below names its single repository.ts worker.

**Facts found that change the brief**
- Restore: `HOT.md` and the header of `src/api/backup-routes.ts` both say NO restore route, by design (a request handler must not swap the open database file). MB-15 therefore plans a staged restore applied in `main.ts` before the database opens. That departs from "no route", so it is marked OPEN.
- `app_settings` (key/value, v36) already exists, with one key `today_override` (`repository.ts` 1104-1149). S24.8 and S24.11 need no new table.
- Payments have NO app number: no `PMT` string exists in non-test src. DD §9.8 (`PMT-001/26-27`) is unbuilt. Allocation (MB-3) must number its receipt, so this needs a ruling.
- `getCustomer` (`repository.ts` 1315) and `getSupplier` (1321) exist; only the routes are missing.
- Audit rows already store actor, reason, entity type, before and after, hash and prev_hash (`database/audit-log.ts` 98-132). Only `GET /audit-events` returns a thin shape, so S25.1 is a read-side fix.
- `journal_lines.account` is a foreign key to `chart_accounts(code)` (no fixed CHECK since v9), so a new account is a seed row in a migration, exactly like `DISCOUNT_ALLOWED` in v37. No table rebuild.
- `UNEARNED_REVENUE` already exists in the chart (`chart-accounts-schema.ts` 88).
- `nextBusinessNumber` (`repository.ts` 2606) takes a closed union `"INV"|"QUO"|"CN"|"PR"`; slice 3 adds `"DN"`. Any new prefix (PO, DC, WO, RCT) is a repository.ts change that must queue behind slice 3.
- `updateDraft` (`repository.ts` 2704-2711) refuses anything but DRAFT/QUOTATION: verified. No update method exists for bills or expenses.
- Slice 3 (draft plan) rebuilds `credit_notes` and `purchase_returns`, adds `customer_id` to notes, and REMOVES `settlementDiscountPaise` / `remainder` from receipts. Merge (MB-1), allocation (MB-3), write-off (MB-4), statement range (MB-39) and integrity (MB-36) must wait for it.

---

### A. Missing screens (16 screens, 16 items)

#### MB-1 Customer merge (S12.5) — **BUILD v1** (Q2 puts merge in V1), size L, after slice 3
- **Spec:** DD §5.5, app-flow §3.5. Pick primary + duplicate, preview both, transfer all documents, resolve contact conflicts, combined balance recalculated. It "merges identities, not transactions": never creates or alters an entry, original ids / dates / numbers kept, old id stays as an alias, audit-logged, undo while safe.
- **Now:** absent. Only `GET /customers/duplicates` exists (`findDuplicateCustomers`, `repository.ts` 1559).
- **Holders of a customer id found in non-test src:** `invoices.customer_id` (also holds quotations), `fairs.host_customer_id`, `recurring_invoice_templates.customer_id`, `opening_customer_balances.customer_id`, `opening_customer_credits.customer_id`, `attachments` (`entity_type='CUSTOMER'`, `entity_id`), plus `credit_notes.customer_id` after slice 3. Payments, refunds and credit applications reach the customer through their invoice or note, so they move with it. `banking/review-queue.ts` 530 only joins `customers` for display names; it stores no customer column (the bank-feed tables were not read in full: **UNVERIFIED**, check before building).
- **Design:** migration yes. `customers.merged_into_id TEXT NULL` + `customers.merged_at`; table `customer_merges(id, primary_id, duplicate_id, merged_at, merged_by, reason, kept_fields_json, moved_json, undone_at, undone_by)`, where `moved_json` lists every repointed row as `{table, id}`. Repoint = `UPDATE ... SET customer_id = primary WHERE id IN (moved ids)`, one transaction. The duplicate is set inactive and merged. **Audit rows are never rewritten** (hash chain): the old id stays in `entity_id` and the alias table resolves it.
- **Journal:** none. Journal lines carry no customer, so the Trial Balance cannot move. Worked example: A owes 5,000 (INV-001), B owes 3,000 (INV-007). Before: Receivables 8,000. Merge B into A: A's statement closing 8,000, Receivables 8,000, TB identical to the paise.
- **Routes:** `GET /customers/:id/merge-preview?duplicateId=` (counts per document kind, both balances, conflicting fields); `POST /customers/:id/merge {duplicateId, keep:{name,email,phone,gstin,contacts:"PRIMARY"|"DUPLICATE"}, reason}` returns the merge record; `POST /customer-merges/:id/undo`. `GET /customers/:id` on a merged id answers `{mergedInto}`; `GET /customers?q=` also matches merged names and returns the primary.
- **Audit:** `customer.merged` (before/after both customers), `customer.merge_undone`.
- **Guards:** same company; never itself; neither already merged; refuse while a document of either is mid-edit is not needed (single user). Undo is allowed only while every moved row still points at the primary and the primary is not itself merged; otherwise refused with the reason. FY lock and past-month confirm do not apply (no entry). **OPEN — rec:** a fair host customer is merged and the fair's host and its invoices follow the primary (needs his OK; else block). **OPEN — rec:** opening balances and recurring templates of both customers are kept as separate rows under the primary.
- **Tests:** `src/database/customer-merge.test.ts`: `merge moves invoices quotations templates fairs openings attachments` (counts), `trial balance identical before and after` (8,000), `statement closing is sum` (8,000), `merge into itself refused`, `alias search finds primary`, `undo restores all rows`, `undo refused after primary merged away`, `one audit event`, `cross-company refused`. API: `src/api/customer-merge-routes.test.ts`.
- **Depends:** slice 3 committed; MB-22 (GET by id).

#### MB-2 Standalone challan (S14.6) — **BUILD v1**, size M
- **Spec:** DD §8.3, app-flow §6.3. A real numbered document; standalone challan posts nothing; visually distinct from linked; print without prices.
- **Now:** absent. Linked behaviour is MB-7 (LATER).
- **Design:** migration yes. `challans(id, business_id, customer_id, fair_id NULL, number, challan_date, ship_to TEXT NULL, notes, status DRAFT|ISSUED|CANCELLED, kind STANDALONE|LINKED, invoice_id NULL, created_at, cancelled_at, cancellation_reason)`, `challan_lines(challan_id, line_no, item_id NULL, description, quantity)` (no prices). Number `DC-001/26-27` per business per FY. **OPEN — rec:** prefix `DC` (not ruled in S17-9). Standalone posts no journal and moves no stock, even for a tracked item (DD §11.1 "posts nothing"). Cancel = status change, number never reused, no entry to reverse.
- **Routes:** `POST /challans {businessId, customerId, challanDate, shipTo?, notes?, lines[]}` (number refused in body like invoices, `refuseNumber`); `GET /challans?businessId&customerId&kind&status`; `GET /challans/:id`; `PUT /challans/:id` (DRAFT only); `POST /challans/:id/issue`; `POST /challans/:id/cancel {reason?}`. `kind` is always STANDALONE here; MB-7 enables LINKED.
- **Audit:** `challan.created | updated | issued | cancelled`.
- **Guards:** inactive customer / item refused; issue date goes through `assertIsoDate`; no FY-lock or past-month confirm (nothing posts) — **OPEN — rec:** still refuse a date in a locked FY so documents cannot be back-dated into closed years.
- **Tests:** `src/database/challan-standalone.test.ts`: `posts no journal entry and no stock movement` (journal count and stock on hand unchanged, tracked item 10 stays 10), `numbered DC-001/26-27 then DC-002`, `cancelled number not reused`, `edit only draft`, `body number refused`, `inactive customer refused`.
- **Depends:** slice 3 (numbering kind union). Needed for fair deliveries; also the base for MB-7.

#### MB-3 Payment allocation across invoices + bulk mark paid (S15.2, S14.1) — **BUILD v1**, size M, after slice 3 (and slice 4 for left-over)
- **Spec:** DD §9.2, §7.7, app-flow §7.2: one payment split over several invoices of the same customer; "apply oldest first"; overpaying a line blocked; bulk "Mark paid" asks once for date + method then records a proper payment for each.
- **Now:** absent. `recordPayment` (`repository.ts` 3887) is per invoice and caps at `invoiceOutstandingPaise`. No receipt number exists.
- **Design (rec: receipt header + one ordinary payment per invoice):** migration yes. `customer_receipts(id, business_id, customer_id, number, received_on, amount_paise, money_account, payment_mode, payment_reference, status ACTIVE|CANCELLED, created_at)`; `payments.receipt_id TEXT NULL`. Each allocation calls the existing `recordPayment` inside ONE transaction, so every invoice keeps its own journal entry and all existing statement / cash-basis / cancel logic is unchanged. **OPEN — rec:** number the receipt `RCT-001/26-27` (payments themselves stay unnumbered, as today). The alternative, one journal entry for the whole receipt, adds nothing and breaks per-invoice cancel.
- **Journal, worked example:** received 10,000 for INV-1 (6,000) and INV-2 (7,000), oldest first. Entry 1: Dr Bank 6,000, Cr Receivables 6,000. Entry 2: Dr Bank 4,000, Cr Receivables 4,000. INV-1 paid, INV-2 part paid with 3,000 left.
- **Left-over:** applied total must equal the amount received in v1; otherwise 400 "Allocate the whole amount or lower it". Money above all open invoices becoming customer credit is the S28-1 overpayment confirm, already planned in slices 3/4. **OPEN — rec:** do not duplicate it here.
- **Routes:** `GET /customers/:id/open-invoices` (FINALIZED receivable invoices with balance, oldest first, same shape as the receivables report); `POST /receipts {customerId, businessId, receivedOn, amountPaise, moneyAccount, paymentMode?, paymentReference?, allocations:[{invoiceId, amountPaise}] | applyOldestFirst:true, confirmBeforeOpening?, confirmBackdatedMonth?}`; `GET /receipts?customerId`; `GET /receipts/:id`; `POST /receipts/:id/cancel {reason?}` cancels every child payment (existing `cancelPayment`, each with its reversal) in one transaction. `POST /invoices/bulk-mark-paid {invoiceIds[], paidOn, moneyAccount, paymentMode?, paymentReference?, confirm flags}`: each invoice's whole outstanding becomes one payment; all or nothing; no receipt row.
- **Audit:** `receipt.created`, `receipt.cancelled`, plus each child's existing `invoice.payment_received`; `invoice.bulk_mark_paid` per invoice.
- **Guards:** all invoices same customer and business; each allocation ≤ outstanding; FY lock, past-month and before-opening confirms apply once and to every child; inactive customer refused; a failure part-way saves nothing.
- **Tests:** `src/database/receipt-allocation.test.ts`: `oldest first 10,000 over 6,000 and 7,000` (INV-1 0 left, INV-2 3,000 left, bank +10,000, receivables −10,000), `over-allocating one invoice refused`, `other customer's invoice refused`, `amount not fully allocated refused`, `all or nothing when the second allocation fails` (no payments, no entries, no audit), `cancel receipt reverses both` (both invoices back to outstanding; TB nets nil), `cash-basis P&L follows each payment`; `bulk mark paid 3 invoices` (3 payments, outstanding 0). API test `src/api/receipt-routes.test.ts`.
- **Depends:** slice 3 (payments lose the discount fields), MB-22.

#### MB-4 Bad-debt write-off (S15.6) — **BUILD LATER** (needs a GST ruling), size M, after slice 3
- **Spec:** DD §9.5, app-flow §7.4: a real write-off that preserves history; a later recovery links back. The design text says it "cannot be undone"; the fixed rule is cancel-with-reversal, so this plan gives it a reversal.
- **Now:** absent; no bad-debt account exists.
- **Design:** migration yes: seed account `BAD_DEBTS` (EXPENSE) like v37; `write_offs(id, invoice_id, number, amount_paise, written_off_on, reason, status ACTIVE|CANCELLED, created_at, cancelled_at)`, `write_off_recoveries(id, write_off_id, amount_paise, recovered_on, money_account, payment_mode, status, cancelled_at)`. Number `WO-001/26-27`. **OPEN — rec:** prefix WO.
- **Journal, worked example:** invoice balance 1,000, write off 1,000: Dr Bad Debts 1,000, Cr Receivables 1,000. Receivable 0, P&L expense 1,000. Later the customer pays 400: Dr Bank 400, Cr Bad Debts 400 (net expense 600). Cancelling a write-off reverses both lines and is refused while a live recovery exists.
- **Routes:** `POST /invoices/:id/write-offs {amountPaise, writtenOffOn, reason, confirm flags}`; `GET /write-offs?invoiceId`; `POST /write-offs/:id/recoveries {amountPaise, recoveredOn, moneyAccount, paymentMode?, confirm flags}`; `POST /write-offs/:id/cancel {reason?}`; `POST /write-off-recoveries/:id/cancel`.
- **Audit:** `write_off.created | cancelled`, `write_off.recovery_recorded | cancelled`.
- **Guards:** amount ≤ outstanding; FY lock / past-month / before-opening; inactive customer refused. **Needs Dhruv (CA call):** GST on a written-off sale (v1 rec: GST is NOT reversed). **OPEN — rec:** the cash-basis P&L ignores a write-off (nothing was ever received for that sale); needs `cash-flow.ts` and `open-items.ts` to count a write-off as discharge, and statements gain a WRITE_OFF row (closing still Receivables − Credits).
- **Tests:** `src/database/write-off.test.ts`: `write off 1,000 balance` (receivable 0, expense 1,000), `more than balance refused`, `recovery 400 nets expense to 600`, `cancel write-off restores receivable`, `cancel refused while recovery live`, `accrual P&L shows it, cash P&L does not`, `statement shows row and closing unchanged rule`.
- **Why LATER:** touches `open-items.ts`, statements and cash view, all being rewritten by slice 3.

#### MB-5 Purchase orders (S20.5) — **BUILD LATER**, size M, after slice 3
- **Spec:** DD §8.6, app-flow §6.6: Draft / Sent / Accepted / Received / Cancelled; "Received increments stock"; links to a bill or expense; cannot become a sales invoice.
- **Now:** absent. `POST /inventory/movements` refuses PURCHASE; stock enters by bill, opening or adjustment (Q15).
- **Conflict (state to Dhruv):** "Received increments stock" collides with that rule: stock added at receipt and again when the bill is finalised counts twice. **OPEN — rec A (v1):** "Mark received" records received quantities and status only (no stock, no journal); the bill created from the PO brings the stock in at its cost. **Alt B:** receive posts stock Dr Inventory / Cr Goods-received-not-billed, and the bill clears it: a new accrual account and a double-count guard, size L.
- **Design:** migration yes. `purchase_orders(id, business_id, supplier_id, number, order_date, expected_date, status, notes, created_at)`, `purchase_order_lines(po_id, line_no, item_id NOT NULL, quantity, unit_price_paise, received_quantity)`, `purchase_bills.purchase_order_id NULL`. Number `PO-001/26-27` (**OPEN — rec:** PO). Transitions: DRAFT → SENT → ACCEPTED → RECEIVED; CANCELLED from any state before a bill exists. Item must exist (unknown item: 400 "Add the item first").
- **Routes:** `POST /purchase-orders`, `GET /purchase-orders?supplierId&status`, `GET /purchase-orders/:id`, `PUT /purchase-orders/:id` (DRAFT), `POST /purchase-orders/:id/status {status}`, `POST /purchase-orders/:id/receive {lines:[{lineNo, quantity}]}`, `POST /purchase-orders/:id/create-bill` (builds a DRAFT bill through `createPurchaseBill` with the PO lines, links both ways, one bill per PO in v1), `POST /purchase-orders/:id/cancel`. No route turns a PO into a sales invoice.
- **Journal:** none under rec A. Worked example: PO 10 × ₹100; receive 10; create bill → DRAFT bill 1,000; on finalise Dr Inventory 1,000, Cr Payables 1,000, stock +10 (existing bill path, counted once).
- **Audit:** `purchase_order.created | status_changed | received | bill_created | cancelled`.
- **Guards:** inactive supplier / item refused; cancel refused once a bill exists (cancel the bill first); receive twice refused.
- **Tests:** `src/database/purchase-order.test.ts`: `receive adds no stock and no entry`, `bill from PO finalised adds stock once (10)`, `unknown item refused`, `receive twice refused`, `cancel after bill refused`, `numbers PO-001 then PO-002, cancelled not reused`, `no route to sales invoice`.
- **Depends:** slice 3 (numbering kinds), MB-29 (bill draft edit shares validation).

#### MB-6 Subscription flag + advance invoice (S22.6, S22.7) — **BUILD LATER** (hide the two screens), size L
- **Spec:** DD §11.1-11.2, app-flow §9.1-9.2. Customer flag pre-fills a per-invoice switch "Delivered now / Deliver over time". Advance invoice: Dr Receivables, Cr Unearned Revenue; no sale, no COGS yet.
- **Now:** absent (no field on `customerInput` or `invoiceInput`); the `UNEARNED_REVENUE` account exists and the cash view treats it as customer money.
- **Why not v1:** S1-5 deferred subscriptions; DD §11.6 still has three open sub-decisions (early closure, statement layout, refund vs carry-forward); M4 is recorded as pending in DEC and decided in DD §11.4; GST on an advance is a CA item (Dhruv's call, app-flow Part E #8). The blast radius is every sales report (an advance invoice must not count as a sale until delivered).
- **Design if built:** migration yes: `customers.subscription INTEGER NOT NULL DEFAULT 0`, `invoices.delivery_mode TEXT NOT NULL DEFAULT 'NOW' CHECK IN ('NOW','OVER_TIME')`, `invoices.subscription_start/end TEXT NULL`. The "item carries a linked Unearned Revenue account" (DD §11.2) is dropped: **OPEN — rec:** use the single `UNEARNED_REVENUE` account. Finalising an OVER_TIME invoice: Dr Receivables, Cr Unearned Revenue; stock untouched. Worked example: 12 issues at ₹1,000 invoiced as 12,000: Dr Receivables 12,000, Cr Unearned Revenue 12,000; P&L sales 0; Balance Sheet liability 12,000. Cancel is blocked while any finalised linked challan exists.
- **Routes:** `PATCH /customers/:id {subscription}`; `POST|PUT /invoices` accept `deliveryMode`; `GET /invoices` exposes it for the "Deferred" chip.
- **Audit:** `customer.updated` (flag in before/after); the invoice events carry the mode.
- **Tests:** `src/database/subscription-advance.test.ts`: `advance 12,000 posts to unearned revenue, sales 0`, `P&L no sale, balance sheet liability 12,000`, `cancel reverses`, `payment normal`, `customer flag pre-fills only on create`, `cash basis unchanged`.
- **Depends:** slice 3; MB-7 and MB-8 only make sense together. **Rec:** hide S22.6-S22.9 until Dhruv rules the CA items.

#### MB-7 Linked challan, delivery recognises revenue (S22.8; challan → invoice link) — **BUILD LATER**, size L
- **Spec:** DD §11.3-11.4, app-flow §6.3 / §9.3. Finalising a linked challan recognises the delivered part; tracked item also Dr COGS / Cr Stock (FIFO). One invoice → many challans, one challan → one invoice. Delivered vs pending tracked per invoice line; never counted twice.
- **Now:** absent; builds on MB-2 (`challans.invoice_id`, `challan_lines.invoice_line_id`).
- **Design:** migration yes (`challan_lines.invoice_line_id`, `challans.finalized_at`, `challans.journal_entry_id`). Finalise a LINKED challan for delivered quantity q at the invoice line's rate: Dr Unearned Revenue, Cr Sales; tracked item: Dr COGS, Cr Inventory at FIFO cost, stock −q (reuse the invoice stock-out). Over-delivery refused (`delivered + q ≤ invoice quantity`). Cancel = reversal and stock restored (like `restoreInvoiceStock`). Worked example: invoice 12 × 1,000; challan 1 delivers 1: Dr Unearned 1,000, Cr Sales 1,000; item cost 600: Dr COGS 600, Cr Inventory 600; pending 11.
- **Routes:** `POST /challans {kind:"LINKED", invoiceId, lines:[{invoiceLineId, quantity}]}`; `POST /challans/:id/finalize`; `GET /invoices/:id/deliveries` (delivered vs pending per line).
- **Audit:** `challan.finalized`, `challan.cancelled` (with reversal entry id).
- **Guards:** invoice must be FINALIZED and OVER_TIME; FY lock, past-month, before-opening confirms; supply-date rate (DD §11.5) is not built: **OPEN — rec:** use the invoice line rate in v1.
- **Tests:** `src/database/challan-linked.test.ts`: `deliver 1 of 12 posts sales 1,000 and cogs 600`, `deliver 13 of 12 refused`, `two challans one invoice`, `cancel challan reverses sales cogs and stock`, `double finalise refused`, `stock falls on finalise (tracked)`.
- **Depends:** MB-2, MB-6.

#### MB-8 Variance / settlement engine (S22.9) — **BUILD LATER (v2 rec)**, size L
- **Spec:** DD §11.6, app-flow §9.5: at period end or early closure compare prepaid received vs delivered value at selling rates; statement in two forms (customer narrative, internal per-item / per-rate table), exportable; outcome = refund, carry-forward or balance-due invoice.
- **Now:** absent. Customer refunds exist for credit notes only.
- **Open (Dhruv's call, app-flow Part E #5):** early-closure behaviour, statement layout, refund-vs-carry-forward default. None is ruled, so no design is final.
- **Design sketch:** migration yes: `subscription_settlements(id, customer_id, period_from, period_to, prepaid_paise, delivered_paise, outcome, journal_entry_id, status, created_at)`. `GET /subscriptions/:customerId/settlement?from&to` computes (read-only, exportable through the dataset list). `POST /subscription-settlements {customerId, from, to, outcome}`. Worked example: prepaid 12,000, delivered 9,000, over by 3,000. Refund path: Dr Unearned Revenue 3,000, Cr Customer Credits 3,000, then the existing credit refund (Dr Customer Credits, Cr Bank). Under-delivered by 2,000: balance-due invoice for 2,000 (Dr Receivables, Cr Unearned Revenue).
- **Tests (when built):** `subscription-settlement.test.ts`: `over by 3,000 refunded`, `carry forward becomes credit`, `under delivered raises invoice`, `per-rate rows after a price change`, `statement ties to unearned revenue balance`.
- **Depends:** MB-6, MB-7. **Rec:** hide S22.9.

#### MB-9 Simple report builder (S23.16) — **BUILD LATER**, size M
- **Spec:** DD §12.3 (Q4 = B): pick an entity, columns, filter, group with subtotals, export. Pivot / group-by-3 is v2.
- **Now:** no generic route. The 19 export datasets (`import-export/exports.ts` 58) already produce row sets per entity.
- **Design (rec: built on the export datasets, no new SQL):** no migration. `GET /report-builder/entities` returns per dataset the columns (name, type, filterable, groupable, summable). `POST /report-builder/run {dataset, columns[], filters:[{column, op, value}], groupBy?, subtotalColumns[], format?}` computes in memory from the dataset rows, never takes SQL from the client; columns outside the whitelist are refused. Saved reports are MB-32. Money columns stay paise integers, subtotals are integer sums.
- **Audit:** none (read-only, like other reports).
- **Tests:** `src/api/report-builder-routes.test.ts`: `customers by city filter and group` (rows and subtotals), `invoices total column ties to sales-by-customer` (equal to the paise), `unknown column refused`, `date filter inclusive`, `empty result`.
- **Depends:** MB-38 (more datasets make it useful). **Rec:** later; CSV/xlsx export already covers the need.

#### MB-10 Custom fields (S24.7) — **BUILD LATER**, size L
- **Spec:** DD §13.2, §17: user-named, no limit; types text, multiline, dropdown, switch, date; any field can be a duplicate-check key; managed in Settings; gear icon on record pages. Which records get them is an open gap (app-flow Part E #3).
- **Now:** absent.
- **Design:** migration yes: `custom_field_defs(id, company_id, name, field_type, options_json, applies_to_json, duplicate_key, active, sort_order)`, `custom_field_values(def_id, entity_type, entity_id, value)` (one table for all records). **OPEN — rec:** v1 records = customers, items, invoices, purchase bills (the four DD confirms); reports/exports later. Removing a field in use only deactivates it (values kept, hidden). A value on a finalised invoice may be edited: it is not a ledger edit, audited with before/after.
- **Routes:** `GET|POST /custom-fields`, `PATCH /custom-fields/:id`, `POST /custom-fields/:id/active`, `GET|PUT /custom-fields/values/:entityType/:entityId`. Duplicate-key fields extend `GET /customers/duplicates` and `GET /items/duplicates`.
- **Audit:** `custom_field.created | updated | deactivated`, `custom_field.value_set`.
- **Tests:** `custom-fields.test.ts`: `text field on invoice saved and read`, `dropdown refuses a value not in options`, `duplicate key warns on customers`, `existing records read empty`, `deactivate keeps values`, `switch and date types validated`.
- **Rec:** later; it widens every form, export and report.

#### MB-11 Settings store: product defaults and low-stock fallback (S24.8, S24.11 backend part) — **BUILD v1**, size S
- **Spec:** DD §17 accepted additions: default Track-stock, show stock qty on challan/PDF, low-stock alert on/off; Q10 business-level low-stock fallback; DD §17 amount grouping and date format.
- **Now:** `app_settings` exists (v36) with only `today_override`; no generic route. `createItem` default and `getLowStockReport` read no setting (item create has per-item `trackStock`, `reorderThreshold`).
- **Design:** no migration. Whitelisted keys in `app_settings`: `products.trackStockDefault` (bool), `products.showStockOnChallan` (bool, used by MB-2 print), `products.lowStockAlerts` (bool), `lowStock.fallbackThreshold` (int ≥ 0). **OPEN — rec:** one company-wide fallback, not per business. Amount grouping and date format stay in the browser (S24.11 step 1): no backend. Effects: `POST /items` uses `trackStockDefault` only when `trackStock` is omitted; the low-stock report applies the fallback to items with no `reorderThreshold` and returns nothing when alerts are off. Existing items never change.
- **Routes:** `GET /settings` (all whitelisted keys with defaults), `PUT /settings/:key {value, reason?}`; unknown key 400.
- **Audit:** `setting.changed` with before/after (as `settings/today` does).
- **Check before build — UNVERIFIED:** what `restoreBackup`'s sanitiser keeps (backup.ts 577-587 clears `today_override`); confirm the new keys survive a restore.
- **Tests:** `settings-store.test.ts`: `trackStock default off applies to new item only`, `existing item unchanged`, `fallback threshold 5 lists an item with 3`, `alerts off lists none`, `unknown key refused`, `change audited`.

#### MB-12 Email account (S24.9) — **HIDE** for v1 (LATER), size L
- **Spec:** DD §17: optional, enables reminders, scheduled reports, bulk email; reply-to, BCC, signature, attach-PDF; needs internet.
- **Now:** absent; no mail library in the project.
- **Why hidden:** offline-first; a mail password is a secret (hard rule 1) and `app_settings` rows go into backups. Sending needs a package install (Dhruv's yes) and a secret store: **OPEN — rec:** none exists in plain Node; options are a key file outside the backup folder, or sending through the user's own mail client with a `mailto:` + saved PDF (no secret, works with no new backend). The `mailto:` route needs no backend at all.
- **Design if built:** non-secret fields in `app_settings` (`email.host`, `port`, `from`, `replyTo`, `bcc`, `signature`, `attachPdf`); secret in a separate file excluded from backups and never returned. `PUT /settings/email` (password write-only), `POST /email/test`, `POST /invoices/:id/send`. Failure goes to the error log (MB-14, area MAIL), never blocks the app offline.
- **Tests (when built):** secret never in any GET or backup; offline gives a plain message; BCC and signature present.

#### MB-13 Business identity and company edit (S24.10, S10.3 rename, S24.11 accounting basis) — **BUILD v1**, size M
- **Spec:** DD §17 "Business identity: name, address, logo".
- **Now:** `companies(id, name, currency, accounting_basis, financial_year_start_month)` and `businesses(id, company_id, name)` only (`database/schema.ts` 6-22); no PATCH; `attachments.entity_type` CHECK has no company or business (`attachments-schema.ts` 13).
- **Design:** migration yes: add `address`, `gstin`, `phone`, `email` to `companies` and `businesses` (nullable); rebuild `attachments` to allow `'COMPANY','BUSINESS'` (and `'ITEM'` for MB-24) in one migration; logo = an attachment of the business (`GET /businesses/:id/logo`). **OPEN — rec:** documents print the current identity, not a snapshot at issue. Renaming keeps `UNIQUE(company_id, name)`.
- **Routes:** `PATCH /companies/:id {name?, address?, gstin?, phone?, email?, accountingBasis?}`; `PATCH /businesses/:id {name?, address?, gstin?, phone?, email?}`; `POST /businesses/:id/logo` (multipart, reuses attachment storage rules: size and type limits); `GET /businesses/:id/logo`. Accounting basis is a report default only (never posting), so changing it moves no entry; it is audited.
- **Audit:** `company.updated`, `business.updated`, `business.logo_set` (before/after, no file bytes).
- **Guards:** empty name refused; duplicate business name refused; deactivating a business is MB-18 (LATER).
- **Tests:** `identity.test.ts`: `rename company`, `duplicate business name refused`, `address and gstin saved`, `logo stored and returned`, `basis change audited and trial balance unchanged`, `existing documents unaffected`.

#### MB-14 Technical error log (S25.2) — **BUILD v1**, size S
- **Spec:** DD §16.2: a separate developer log for crashes and failures (PDF, mail, security), not business actions.
- **Now:** absent. The fastify handler (`server.ts` 782-801) only calls `request.log.error` for non-validation errors and answers "Internal server error."
- **Design:** migration yes: `error_log(id INTEGER PK, occurred_at, area TEXT CHECK IN ('SERVER','PDF','MAIL','SECURITY','BACKUP'), message TEXT, route TEXT, method TEXT)`. Written from the 500 branch of `setErrorHandler` and by the pdf / backup modules. Message = `error.message` cut to 500 characters with anything shaped like a bearer token or long hex string replaced by `[hidden]`; NO request body, headers, query values or stack. Kept to the newest 1,000 rows (oldest dropped on insert). Written outside any open transaction and never throws. Not part of the hash-chained audit log (not a business action). No delete route.
- **Route:** `GET /admin/error-log?limit=` (newest first). 400 refusals and validation errors are not logged.
- **Tests:** `error-log.test.ts`: `forced 500 appears with route and area`, `400 validation not logged`, `token in message hidden`, `cap 1,000 drops oldest`, `no delete route`, `order newest first`.

#### MB-15 Restore (S25.8) — **BUILD LATER; HIDE the button until decided**, size M
- **Spec:** DD §14.3: warn, offer a pre-restore backup first, sanitise settings, can preserve users and counters.
- **Now:** `restoreBackup(RestoreBackupInput)` (`backup.ts` 480-669) is complete (verifies first, takes a PRE_RESTORE backup, moves the old file aside, audits `backup.restored` inside the restored database, clears a set "today"). It has 0 callers outside tests and writes to a path NOT in use.
- **Conflict:** HOT: "NO restore route — by design". **OPEN — rec:** do not add a handler that swaps the open file. Stage it: `POST /backups/:id/restore {confirm:true, preserveUsersAndCounters?}` only verifies the backup and writes `pending-restore.json` beside the database; the user closes and reopens the app; `main.ts` calls a new `applyPendingRestore(dbPath, backupsRoot)` BEFORE `createApi` opens the file, then deletes the marker. A failure leaves the old database untouched and writes `restore-failed.json`, which `GET /backups/restore-status` shows. `DELETE /backups/restore-pending` cancels. Alternative with no HTTP at all: a documented command `npm run restore -- <backupId>` (size S). Both are Dhruv's call and tied to the packaging decision (Q25).
- **Audit:** `backup.restore_staged`, `backup.restore_cancelled` (before restart); `backup.restored` is already written by the function.
- **Tests:** `src/backup/restore-apply.test.ts` (temp folders): `backup, add invoice, stage, apply: invoice gone`, `pre-restore backup exists`, `damaged backup refused before replacing`, `failed apply leaves old database and reports`, `audit backup.restored present`, `counters continue (numbers do not repeat)`, `session invalid after restore`, `audit chain verifies after restore`.

#### MB-16 Automatic backup reachable (S25.7) — **BUILD v1**, size S
- **Spec:** DD §14.3, R11.
- **Now:** `runAutomaticBackup(db, {backupsRoot, keep?, now?})` (`backup.ts` 688) exists (daily gate by `AUTOMATIC_BACKUP_INTERVAL_MS`, keeps 7, DATABASE_ONLY, kind `AUTOMATIC`); only tests call it. `main.ts` (14 lines) never does.
- **Design:** no migration. New `src/backup/auto-backup.ts` exports `startAutomaticBackups(db, {backupsRoot, intervalMs, onError, now?})`: runs once at start-up, then on a timer (hourly check; the daily gate decides), `unref()`ed so it never holds the process; failures go to the error log (MB-14, area BACKUP), never crash. `main.ts` calls it after `createApi` with `resolveBackupsRoot(databasePath)`. `GET /backups` already lists kind AUTOMATIC. Backups taken while the audit chain is broken still run (they are evidence).
- **Audit:** `backup.automatic_created`.
- **Tests:** `src/backup/auto-backup.test.ts` (fake timer and `now`): `first start creates one`, `second start within a day creates none`, `eighth is pruned (7 kept)`, `failure logged and process alive`, `timer is unref'd`.

---

### B. Partial backend (28 rows, MB-17 to MB-44)

Each row: what is missing, what to build, size, recommendation.

| id | screen | missing piece (verified) | to build | size | rec |
|---|---|---|---|---|---|
| MB-17 | S10.1 | No Google sign-in; setup takes optional `email` / `googleSub` only; D9 "Google path not built" | nothing: needs internet and an OAuth app; the app-password path works offline | - | **HIDE** the Google button |
| MB-18 | S10.3 | No business rename (in MB-13) or deactivate route | `POST /businesses/:id/active` with a refusal while open documents exist | S | **LATER** |
| MB-19 | S10.4 | No ready-made chart templates route; the chart is already seeded | `GET /chart-templates` (static) + `POST /accounts/apply-template` | S | **HIDE** (add accounts by hand) |
| MB-20 | S10.6, S24.2 | Fixed INV / QUO / CN / PR format inside `nextBusinessNumber`; nothing reads it | `GET /settings/numbering?businessId` returns per kind `{prefix, pattern, financialYear, nextNumber}` using a non-mutating peek; changing patterns stays refused (S17-9 fixed formats; Dhruv decides if custom prefixes ever return) | S | **BUILD v1** (read only) |
| MB-21 | S12.2 | `numberingCategory` is create-only; no per-customer defaults; no custom fields | none now: category change would change the customer number; custom fields are MB-10 | - | **HIDE** the extras |
| MB-22 | S12.3 | No `GET /customers/:id`; `getCustomer` exists (`repository.ts` 1315) | route only; returns alias info after MB-1 | S | **BUILD v1** |
| MB-23 | S13.2 (+S13.1) | D7 ISBN-10 bad check digit warns but saves; D8 barcodes upper-cased at save and at scan, one-time conversion with a collision list; `barcode.ts` exists, response warning not verified | `warnings:[]` in `POST/PATCH /items` responses; normalise to upper-case in create, patch, `GET /items/by-barcode`, `GET /items/duplicates`; a one-time conversion function that lists collisions and changes nothing on a collision; `trackStock` on PATCH is **UNVERIFIED** | S | **BUILD v1** |
| MB-24 | S13.2 | No item image (attachments CHECK lacks ITEM) and no supplier price list | `ITEM` added in the MB-13 attachments rebuild; price list table `item_supplier_prices` | M | **LATER** |
| MB-25 | S14.3 | Edit after issue: DD §4.4 allows it "with the prior version kept", but the fixed rule forbids editing posted entries; `updateDraft` refuses finalised invoices (verified). Test point C12 only covers drafts | **OPEN — rec:** not an edit: `POST /invoices/:id/correct` cancels the original with its reversal (payments must be cancelled first, as cancel already requires), copies it into a new DRAFT linked by `corrected_from`; the old document stays visible as the kept version; the corrected draft gets a new number. Dhruv decides whether the number is kept | M | **LATER** |
| MB-26 | S14.4 | No quotation list route (quotes live in `invoices`, `GET /invoices` filters only `businessId`, `server.ts` 1602) | `GET /quotations?businessId&status` | S | **BUILD v1** |
| MB-27 | S14.4 | No Sent / Approved / Rejected states; Expired is calculated from a valid-until date (column not confirmed: **UNVERIFIED**) | `quotation_status` column + `POST /quotations/:id/status`; migration yes | S | **LATER** |
| MB-28 | S20.3 | No `GET /suppliers/:id` (`getSupplier` exists, 1321); `/purchase-returns` filters by `billId` only | route; add `supplierId` filter to returns and supplier payments | S | **BUILD v1** |
| MB-29 | S20.7 | Bill draft edit absent; `createPurchaseBill` (6616) holds all validation inline | `PUT /purchase-bills/:id` (DRAFT only): extract the validation into one shared function used by create and update; number, supplier invoice number, lines, discount, round-off editable; replace lines in one transaction; audit `purchase_bill.updated` (before/after); finalised bills refused ("cancel and re-enter"). Cancel reason is already built | M | **BUILD v1** |
| MB-30 | S20.12 | Expense draft edit absent; whether `expenseInput` still demands a typed `number` (B7) is **UNVERIFIED** (`server.ts` ~1943 passes `input.number`) | `PUT /expenses/:id` (DRAFT only), same pattern; **OPEN — rec:** the expense number is the supplier's document number as with bills (received document, S17-4), so typed stays; only if Dhruv wants app-numbered `EXP-` does it change | M | **BUILD v1** (with MB-29, one worker) |
| MB-31 | S22.3 | No fair filter on lists: `GET /invoices` takes `businessId` only; `GET /purchase-bills` takes `businessId, supplierId, status` (`server.ts` 1918); expenses same | add `fairId` query to the three list routes and repository list functions | S | **BUILD v1** |
| MB-32 | S23.3 | Customize panel: no save, no schedule, no grouping routes | `saved_reports(id, name, report_key, params_json)` + CRUD; scheduling needs email (MB-12) so it is hidden; grouping stays client-side | S | **LATER** |
| MB-33 | S24.5 | No named tax list (rates are per line in basis points since v34), no units or classification lists | `tax_rates(id, company_id, name, basis_points, active)` + routes, feeding pickers only (never changes posting) | S | **LATER** |
| MB-34 | S24.11 | Document-lock mode absent (only FY lock). Date format and grouping are browser-side (no backend). Basis edit is in MB-13 | per-document lock flag: **OPEN — rec:** skip; it fights cancel-with-reversal and Dhruv has never asked for it | M | **LATER** |
| MB-35 | S25.1 | `GET /audit-events` returns `action, entity_id, occurred_at` only (`repository.ts` ~4340) although the table holds actor, entity type, reason, before, after, hash | extend the read: add `id, actorId, actorName, entityType, reason, before, after, hash`; filters `from, to, action, entityType, entityId, actorId`; paging `limit, beforeId`. Read-only, no migration | S | **BUILD v1** |
| MB-36 | S25.9 | `GET /audit/verify` is built; no "do the books tie" checks | `GET /integrity` read-only: audit chain, Trial Balance debits = credits, Receivables control = open invoice balances + opening balances − credit uses, Payables control likewise, Inventory account = inventory valuation, Customer / Supplier Credits control = credit-note balances. Each `{name, ok, detail}`; tolerance zero paise. Worked example: Receivables 8,000 vs open items 7,900 returns `ok:false, detail "differs by 100.00"` | M | **BUILD v1** (after slice 3) |
| MB-37 | S25.10 | No list of documents dated on or before the opening date (flag `beforeOpening`, v33) | `GET /reports/before-opening?businessId` | S | **BUILD v1** |
| MB-38 | S20.11, S20.6, S22.1, S20.4, S20.15 | `EXPORT_DATASETS` (19) has no `supplier-statement`, `payables`, `payables-ageing`, `expenses`, `fairs`, `receivables-ageing` | add datasets in `exports.ts` using the existing report functions; `supplier-statement` takes `supplierId` like `customer-statement` | S | **BUILD v1** |
| MB-39 | S12.4, S20.4 | Statements have no date range or opening-at-date (found S26, HOT item 4) | add `from`, `to` to `customer-statement` and `supplier-statement`: one opening row = closing at `from − 1`, then rows in range, closing as before. **OPEN — Dhruv has not yet said he wants it** | M | **BUILD v1** if he asks; after slice 3 (it rewrites statement rows) |
| MB-40 | S23.7 | General ledger has no running balance per account | add `runningBalancePaise` per row within each account section, sign by account type | S | **BUILD v1** |
| MB-41 | S23.x (D5) | No Supplier Balance Detail report (S28-1 B4-F2) | mirror `customer-balance-detail` for suppliers incl. credits; also an export dataset | M | **LATER** (after slice 3) |
| MB-42 | S23.15, S25.6 (D3-F1) | PDF text that prints as `?` is not detected before download | `GET /exports/:dataset?format=pdf&check=1` returns `{unprintable:[{row,column,characters}]}`; mechanism in `pdf-report.ts` **UNVERIFIED** | S | **BUILD v1** |
| MB-43 | S24.3, S25.3 (D10 / C5-F1) | Lock route takes `reason?`; reopening a locked FY must REQUIRE one | make `reason` mandatory (non-blank) when `locked:false`; audit carries it | S | **BUILD v1** |
| MB-44 | S25.7 (F1-F2) | Backups and month-end carry no fingerprint | store the database SHA-256 and the audit chain head hash in the manifest at create; show in `GET /backups`; verify compares both. Whether the manifest already stores a database checksum is **UNVERIFIED** | S | **BUILD v1** |

Sizes assumed: S = under half a day of worker time, one or two files; M = a day, a migration or one repository.ts method family; L = several days, migration plus report / statement changes.

---

### C. Reverse gaps — screen needed, backend done (no backend task)

Barcode scan lookup and duplicate check (`GET /items/by-barcode`, `GET /items/duplicates`); bill OCR (`POST /bills/scan`, `/bills/scan/save`); opening customer credits (create, list, refund, cancel refund, reverse, use, undo use: 9 routes) and opening supplier credits (create, list, receipts, cancel receipt, use, undo use, reverse: 8 routes); A2 slice 1 cancel-refund and undo-credit-use routes (`POST /credit-note-refunds/:id/cancel`, `/credit-note-applications/:id/undo`, `/supplier-refunds/:id/cancel`); A2 slice 2 "Return and refund now" (`POST /credit-notes/return-and-refund`, `/purchase-returns/return-and-refund`); `GET /audit/verify`; settable today; FY lock; xlsx and PDF export. Slice 3 removes the settlement-discount field (`settlementDiscountPaise`, `remainder`) from receipts and payments, so the S15.1 screen must NOT add that field.

---

### D. Recommended order

Counts: 44 items; **BUILD v1 24** (MB-1, 2, 3, 11, 13, 14, 16, 20, 22, 23, 26, 28, 29, 30, 31, 35, 36, 37, 38, 39, 40, 42, 43, 44); **BUILD LATER 16** (MB-4, 5, 6, 7, 8, 9, 10, 15, 18, 24, 25, 27, 32, 33, 34, 41); **HIDE 4** (MB-12, 17, 19, 21).

**Slice B1 — safe now, independent of Batch A (can start after the orchestrator registers one migration)**
- Files: `src/api/main.ts`, `src/backup/*`, `server.ts` handler and new route files, `exports.ts`, `export-routes.ts`.
- Items: MB-16 auto backup, MB-14 error log (the one migration), MB-38 export datasets, MB-42 PDF check, MB-44 backup fingerprint (these touch `backup.ts`, so the same worker), MB-22 + MB-28 GET-by-id routes, MB-20 numbering read.
- repository.ts: none or one small worker (MB-20 peek function only).

**Slice B2 — repository.ts worker 1: reads and small fixes (after slice 3 commits, because slice 3 also edits repository.ts)**
- MB-35 audit read, MB-43 FY reopen reason, MB-31 fair filters, MB-26 quotation list, MB-23 barcode warnings and upper-case, MB-37 before-opening list, MB-40 GL running balance.

**Slice B3 — settings and identity**
- MB-11 settings store, MB-13 identity (one migration: columns + attachments rebuild). Unlocks MB-2's "show stock on challan" and the print headers. No dependency on Batch A.

**Slice B4 — purchases drafts (repository.ts worker, after B2)**
- MB-29 bill draft edit + MB-30 expense draft edit (shared validation). Needs a ruling on typed expense number (Open question 7).

**MUST WAIT for Batch A slices 3-4:** MB-3 allocation and bulk mark paid (payments change in slice 3; left-over-as-credit in slices 3/4), MB-1 merge (slice 3 adds `credit_notes.customer_id`), MB-36 integrity (credit controls), MB-39 statement range, MB-41 supplier balance detail, MB-4 write-off, MB-5 PO and MB-2 challan numbering kinds (slice 3 touches `nextBusinessNumber`).

**Slice B5 — after slice 3:** MB-3, MB-1, MB-39, MB-36 (in that order, one repository.ts worker at a time). **Slice B6 — after B5:** MB-2 standalone challan, then MB-4 write-off, MB-5 purchase orders if he builds them. **Later pack:** subscriptions (MB-6 → 7 → 8), custom fields (MB-10), report builder (MB-9), restore (MB-15), email (MB-12), MB-25 correct-after-issue.

Migrations expected: B1: 1 (error_log); B3: 1; B5: 2 (receipts; merges); B6: up to 3 (challans; write-offs + BAD_DEBTS seed; purchase orders). Each is registered by the orchestrator only.

---

### E. Open questions for Dhruv (each with a recommendation)

1. **Restore (MB-15):** staged restore applied at the next start, or a documented command, or leave it hidden until packaging (Q25) is decided? *Rec:* hide now, build the staged restore with packaging; HOT's "no restore route" would then change by his decision.
2. **Subscriptions (MB-6 to MB-8):** keep deferred (S1-5)? *Rec:* yes, hide S22.6-S22.9; settle the three DD §11.6 sub-decisions and the CA items (principal vs agent, GST on advances) first. That is his call with his CA.
3. **Receipt number (MB-3):** payments carry no number today. *Rec:* number the receipt `RCT-001/26-27`, leave single payments unnumbered.
4. **Allocation left-over (MB-3):** refuse in v1 and let the S28-1 overpayment-to-credit confirm (slices 3/4) cover it? *Rec:* yes.
5. **Merge and fair hosts (MB-1):** transfer the fair and its invoices to the primary, or block the merge? *Rec:* transfer, with the preview showing it.
6. **Purchase order "Mark received" (MB-5):** quantity only (rec A, stock comes with the bill) or stock at receipt (Alt B, new accrual account)? *Rec:* A, and keep POs LATER.
7. **Expense number (MB-30):** keep it typed (the supplier's document number) or app-number expenses `EXP-`? *Rec:* keep typed, consistent with bills.
8. **Write-off GST (MB-4):** is GST reversed on a written-off sale? CA call. *Rec:* no in v1; build write-off after his answer.
9. **Edit after issue (MB-25):** accept "Correct = cancel and copy to a new draft" instead of editing a posted invoice? *Rec:* yes; keep the new draft's number new.
10. **Statement date range (MB-39):** does he want it? *Rec:* yes for the customer statement.
11. **Custom fields scope (MB-10):** which records? *Rec:* later; when built, customers, items, invoices, bills.
12. **Email (MB-12):** hide, or only a `mailto:` + saved PDF? *Rec:* hide for v1, no secret stored.
13. **Prefixes for new documents:** DC (challan), PO, WO, RCT. *Rec:* as listed; slice 3 already uses DN.
14. **Identity on printed documents (MB-13):** current identity or a snapshot at issue? *Rec:* current (simpler); a snapshot adds columns to every document.
15. **Challan date in a locked year (MB-2):** refuse? *Rec:* refuse.

**UNVERIFIED in this plan:** bank-feed tables' customer references (MB-1); what restore's sanitiser keeps among `app_settings` keys (MB-11); whether `PATCH /items` accepts `trackStock` and whether the barcode ISBN-10 warning reaches the response (MB-23); whether quotations have a valid-until column (MB-27); whether `expenseInput` still demands a typed number (MB-30); how `pdf-report.ts` detects unprintable characters (MB-42); whether backup manifests already hold a database checksum (MB-44).

---

## Part 3 — Known defects

Testing.md "Known defects": D1–D16 all fixed; `src/e2e/known-defects.test.ts` holds no live `knownDefect(...)` (it.fails) case (UNVERIFIED beyond a count of 1 grep hit, which is the helper definition). The S16-6 cash-basis October defect is closed (October e2e 22/22 incl. cash basis, S16-5). **No other defect is open in Testing.md**; the four below are the open owner items (O-1, O-2, Testing.md Part A "Endpoint contract" TODO, B3 half-stale audit list).

### DEF-1 — AccountingError and unknown-id lookups answer 500 (O-2)

| | |
|---|---|
| Ruling | O-2 (open for him; recommend yes). S25-1 D1 already moved some to 400. |
| Current | `app.setErrorHandler` (`server.ts:782-801`) maps `RequestValidationError` → 400, `AuthenticationError` → its status, `RepositoryValidationError` → 400, **everything else → 500 "Internal server error."** Gaps: (a) `AccountingError` (`engine.ts:15`, 33 throw sites) is turned into a 400 only where the repository wraps the call in `guard()` (`repository.ts:6451`); an engine call outside it (bad rate, bad quantity) reaches the handler as 500. (b) Plain `Error` for unknown ids: `getInvoice` (`repository.ts:3659`), `getCreditNote` (`:3631`), plus `:3568` and `:10355` (internal, stay 500). (c) Fastify's own 4xx errors (malformed JSON body, wrong content type: `error.statusCode` 400/415) also fall to the generic 500, because the handler never checks `statusCode`. |
| Change | One shared function `mapError(error): { status; body }` exported from a new `src/api/error-envelope.ts`, used by `buildApi`'s handler AND by the bare Fastify apps in route tests that install their own handler (so tests and prod cannot drift). Rules in order: RequestValidationError → 400 `VALIDATION`; AuthenticationError → its status `AUTH`; **AccountingError → 400 `VALIDATION`**; RepositoryNotFoundError → 400 or 404 (see question Q-D1); RepositoryValidationError → 400 `VALIDATION` (or its own `code`, DEF-2); Fastify error with `statusCode` 400–499 → that status, `code "BAD_REQUEST"`, message passed through; else 500 `INTERNAL`. New `RepositoryNotFoundError extends RepositoryValidationError` (`errors.ts`) so the 240 existing `instanceof RepositoryValidationError` checks and tests keep working; used by `getInvoice` and `getCreditNote` (and, in later passes only, the other "was not found" sites). **Do not turn the existing 400 "was not found" sites into 404 in this task**: slice 3's constraints and 240 sites use 400 for ids inside a body. |
| Tests | `src/api/def1-error-mapping.test.ts`: `GET /invoices/does-not-exist` → no longer 500 (400 or 404 per Q-D1) body `error` "Invoice does-not-exist was not found."; `POST /invoices` with a line `quantity: 0`, `-3`, `1.5` → 400; line `taxRateBasisPoints: -1` and `99999` → 400 (the exact inputs that give 500 today: **UNVERIFIED, the first step of the worker is to find 2 real ones by probing**, the S25 note behind O-2 was not located); malformed JSON body → 400 not 500; unsupported media type → 415; a genuine bug (route throws `new Error("boom")`) → still 500 with the generic message and **no stack in the body**; `mapError` unit table test for each rule. Existing test `server.test.ts` (500 → 400 at l.227, S25-1) stays green. |
| Order / risk | Independent of money code; `server.ts` (CRLF) + `errors.ts`; `repository.ts` only two `throw` lines (slot). Risk: a test somewhere pins a 500; grep `statusCode).toBe(500)` first and report each. |
| Done when | `npx vitest run --root . src/api/def1-error-mapping.test.ts src/api/server.test.ts` green; full suite; tsc 0. |

### DEF-2 — A consistent error envelope (Testing.md Part A "Endpoint contract / error envelope: TODO")

| | |
|---|---|
| Ruling | none yet; propose to Dhruv, recommend yes. Today's shapes: `{error: string, issues?: [{path, message}]}` (handler), `{error, manifest}` (`backup-routes.ts:59`), `reply.code(404).send({error})` (`:72`), auth `{error}`. All frontend code is still to be written, so fixing the contract now is cheap. |
| Shape (additive, `error` stays a string so no existing test or client breaks) | `{ "error": "<plain-English message>", "code": "VALIDATION" \| "NOT_FOUND" \| "AUTH" \| "CONFIRMATION_REQUIRED" \| "BAD_REQUEST" \| "INTERNAL", "issues"?: [{ "path": (string\|number)[], "message": string }], "details"?: object }`. `issues` only on `VALIDATION` from zod. `CONFIRMATION_REQUIRED` carries `details`, e.g. `{ "needs": ["BEFORE_OPENING","BACKDATED_MONTH"], "openingDate": "2026-04-01" }` or `{ "needs": ["EXCESS"], "outstandingPaise": 500000, "excessPaise": 50000 }`, so the frontend renders the right checkboxes without parsing text. Status stays 400 (not 409) for confirmations, matching today. 500 never carries internals. |
| Change | `RepositoryValidationError(message, extra?: { code?: string; details?: object })` (backward compatible); `mapError` (DEF-1) emits the shape; `assertOverlapConfirmed` / `assertBackdatedConfirmed` (`ist-date.ts:60`) attach `code CONFIRMATION_REQUIRED` + `needs` (single item each; combined list comes from BF-1's route). Backup route 500 keeps `manifest` inside `details`. Write the contract as a table in `context/architecture.md` (orchestrator, not the worker). |
| Tests | extend `def1-error-mapping.test.ts`: every status class returns `error` string + `code`; zod failure has `issues[0].path` and `.message`; confirmation refusal on a back-dated payment has `code CONFIRMATION_REQUIRED, details.needs == ["BACKDATED_MONTH"]`; before-opening refusal `["BEFORE_OPENING"]` with `openingDate`; **all existing tests asserting `body.error` as a string pass untouched** (this is the check that it is additive). |
| Order / risk | Right after DEF-1 (same file). Risk: none to money. |
| Done when | full suite green and unchanged except new tests; tsc 0. |
| Acceptance S31 (F6) | Must also cover, from the 3 Dec acceptance: an EMPTY import file answers `contentBase64: Too small…` (TST-Q16-2); refusals quoting paise ("Only 200000 paise is outstanding", "30000 paise already refunded", "…balance of 100000 paise": OC2, OC3, A2-8, DISC-3) → rupees; refusals naming a record by internal id (OC3, A2-2) → its number; one date style (`15 March 2026`, never `2026-03-15`: S21-4579, FY-1, C6-2); bank-feed Add refusal says "payment voucher" (G-3) → "this bank entry". Re-run those cards after. |

### DEF-3 — Statements have no date range or opening balance at a date (O-1)

| | |
|---|---|
| Ruling | O-1 open (found S26); recommend yes: a statement without a "from" date is unusable for a customer who asks "what happened since 1 October". |
| Current | `customerStatementQuery` (`server.ts:590-598`) takes `customerId, businessId, fairId`; `buildCustomerStatement` (`reports-customers.ts:109-270`) builds `pending` rows then a running balance (`:251-256`). `getSupplierStatement(supplierId)` (`repository.ts:8040-8144`) builds `items`, sorts, runs the balance (`:8137-8143`); route `/reports/supplier-statement` takes only `supplierId` (`server.ts:2003`). Supplier payment rows use `payment.paidAt`, an **instant** (`:8060`), as the row date. Export `customer-statement` takes `customerId, businessId, fairId` only (`exports.ts:365`). |
| Change | Both builders take optional `fromDate`, `toDate` (the names the other reports use, `server.ts:510-550`; `YYYY-MM-DD`, `from <= to`, else 400). **Filter after the full row list is built, on the IST day** (`istDateOf` for instants), then: rows with day `< from` collapse into ONE row `{ type: "BALANCE_BROUGHT_FORWARD", date: from, reference: "Opening balance", documentId: "", amountPaise: Σ earlier, balancePaise: Σ earlier }` (**new type**: `OPENING` already means the opening-balance document); rows with `from <= day <= to` keep their order and run on from that balance; rows after `to` dropped; `closingBalancePaise` = balance at the last kept row (= brought-forward when no rows). With neither date the output is byte-identical to today. Row omitted when the brought-forward amount is 0 and there are no earlier rows? **No: always emit it when `fromDate` is given** (so the frontend can print "Opening balance 0.00"). `documents`, `unappliedCreditPaise`, `excludedOpeningBalancesPaise` keep meaning "now"; document in the response as `asOf: "now"` note field `documentsAsOfNow: true`. Statement of a past date is **the books as they read now** (a cancelled payment has no row, S13-1), not a re-creation of what was printed then. Export datasets `customer-statement` accepts `fromDate/toDate` (`REPORT_PARAMS`), new dataset `supplier-statement` is **not** added (the inventory lists the missing export; leave to him). No migration. |
| Tests | `src/database/def3-statement-range.test.ts` (hand figures, customer Sunrise): INV-001 5,000 on 1 Oct; payment 2,000 on 10 Oct; INV-002 3,000 on 20 Oct → no dates: rows 5,000 / −2,000 / 3,000 balances 5,000, 3,000, 6,000, closing 6,000 (**identical to today's output, deep-equal**); `fromDate 2026-10-15` → rows: BALANCE_BROUGHT_FORWARD 3,000 (5,000 − 2,000), INV-002 3,000, closing **6,000**; `fromDate 2026-10-10` → bf 5,000, payment −2,000 → 3,000, INV-002 → 6,000; `toDate 2026-10-15` → rows to the payment, closing **3,000**; `from 2026-10-11, to 2026-10-19` → only bf 3,000, closing 3,000; `from` after every row → bf = full closing; `from > to` → 400; bad date → 400. Supplier mirror with bill 8,000 (1 Oct), payment 3,000 (10 Oct, paid at 23:50 IST on the 10th = 18:20 UTC, and one at 00:10 IST on the 11th = 18:40 UTC the 10th) → the IST-day filter puts the second on 11 Oct (pins the instant trap). Cancelled payment never appears. Route + export tests for both. |
| Order / risk | `reports-customers.ts` (LF) and `getSupplierStatement` (`repository.ts` slot) edits; must run **before slice 3 Task 7** or be merged with it (both edit these two builders), recommend before. Risk: running-balance re-base error; the "no dates = identical" deep-equal test and the closing identity (Receivables − Customer Credits) guard it. October statement rows stay as accepted (S26-11). |
| Done when | new test green; `a2-statement-paid-at-once`, `statement-option-a`, October e2e unchanged green; full suite; tsc 0. |

### DEF-4 — `GET /audit-events` returns only action, entity id and time

| | |
|---|---|
| Ruling | B3 review (inventory B row, 2 Dec); fixes the audit-log screen S25.1. |
| Current | `listAuditEvents(entityId?)` (`repository.ts:4336-4357`) selects `action, entity_id, occurred_at` only, type `AuditEvent` (`accounting/types.ts:193`); the table also has `id, actor_id, company_id, entity_type, reason, before_values, after_values, prev_hash, hash` (`audit-log.ts:120-137`). 20 test usages of `listAuditEvents` / `/audit-events` (grep) likely `toEqual` the 3-field shape (UNVERIFIED: worker reads them). Many events are written with only three fields (e.g. `createItem` `repository.ts:1655`), so for those `reason / before / after` are legitimately null. |
| Change | Keep `listAuditEvents` and `AuditEvent` **unchanged** (no test breaks). Add `listAuditEventDetails(filter: { entityId?; entityType?; actorId?; action?; from?; to?; limit?; beforeId? })` returning `AuditEventDetail { id; action; entityId; entityType: string \| null; actorId: string \| null; actorName: string \| null /* auth_users join, null if absent */; occurredAt; reason: string \| null; before: unknown \| null; after: unknown \| null }` (JSON parsed with a safe fallback to the raw string; **never** `prev_hash` / `hash` in the list). Route `GET /audit-events` returns the **detail** shape when `?detail=1` is passed (default stays the 3-field list until the frontend ships, then flip the default in one commit); newest first with `limit` (default 200, max 1000) and `beforeId` paging. Read-only, no migration. |
| Tests | `src/database/def4-audit-detail.test.ts`: reopen a locked FY with reason "Auditor asked for a correction" → detail row has `actorId` (the signed-in user in the API test), `reason` equal, `before {status:"LOCKED"}`, `after {status:"OPEN", startsOn, endsOn}`; an event written with three fields → `reason null, before null, after null`; filter by `entityId`, `actorId`, date range; paging stable across a new event; `detail` absent → exactly the old 3-field shape (deep-equal to today); hash columns never in output. |
| Order / risk | Independent; `repository.ts` slot (small, one method). Risk: PII in `before/after`: list is behind sign-in like every route. |
| Done when | new test green; the 20 existing audit tests unchanged green; tsc 0. |

### DEF-5 — Customer Balance Detail leaves out unused credit-note credit (acceptance F2; S31-4)

| | |
|---|---|
| Ruling | **S31-4 (3 Dec): YES, add it** (his words: "Yes, add it"). Found by acceptance TST-OC4 (report F2). QuickBooks lists an unapplied credit memo as a minus open line; the report must agree with Receivables − Customer Credits. |
| Current | `buildCustomerBalanceDetail` (`reports-customers.ts:368-404`) = open items + `openingCreditLines` (`:412`, the S22-3 minus line). Credit notes are not read, so a customer with Receivables 5,000 and Customer Credits 10,000 (opening credit 5,000 + an unused note 5,000) shows **Rs 0**; statement and ledgers say **−Rs 5,000**. The unused amount of a note already exists as arithmetic: `refundable_paise − live refunds − live applications` (`unappliedCredit`, `:277-290`, same as `getCreditNoteBalance`). |
| Change | New `creditNoteCreditLines(db, filter)` beside `openingCreditLines`: one line per FINALIZED note (`before_opening = 0`) whose unused amount > 0, kind **`CREDIT_NOTE`** (add to `CustomerBalanceItem.kind`), number = the note's number, date = `note_date`, `fairId` = the note's invoice's fair, `totalPaise = −refundable`, `settledPaise = −(refunded + applied)`, `outstandingPaise = −unused`. Scoping as `unappliedCredit`: business and fair through the note's invoice, customer filter, as-at leaves out a note dated after it and reads what is left NOW (same rule as the open items). New field `creditNoteCreditsPaise` (negative, 0 when none) next to `openingCreditsPaise`; `totalPaise` doc becomes "Receivables less unused opening credits less unused note credits". Export table (`exports.ts`, customer balance detail) prints the new kind as "Credit note". No migration. |
| Tests | `src/database/def5-balance-detail-note-credit.test.ts`, OC4 hand figures: opening credit 5,000 (31 Mar); invoice 8,000; use 5,000; full credit note 8,000 (Dr Sales 8,000 / Cr Receivables 3,000 / Cr Customer Credits 5,000); undo the use → lines invoice **+5,000**, opening credit **−5,000**, CN **−5,000**; subtotal and total **−5,000** = Receivables 5,000 − Customer Credits 10,000. Refund 2,000 of the note → CN line −3,000, total −3,000. Use the rest on a new invoice → CN line gone. Cancelled note → no line. As-at before the note date → no line. Fair filter on another fair → no line. `creditNoteCreditsPaise` equals the sum of CN lines. Route + export test. |
| Order / risk | Touches `reports-customers.ts` only (LF), no `repository.ts` slot. Build right after DEF-3 (same file) and BEFORE slice 3, whose party-level notes (`credit_notes.customer_id`, no invoice) must then widen this query's join to the note's own customer — write that into slice 3 Task 7 when it is built. Risk: OC5 and existing Balance Detail tests change only where a live unused note exists; acceptance TST-OC4/OC5 re-run. |
| Done when | new test green; existing customer-report and October tests unchanged green; acceptance `open` area re-run: OC4 Balance Detail −5,000; tsc 0. |

### DEF-6 — Stock reports "as at" a past date show today's stock (acceptance F1; S31-5)

| | |
|---|---|
| Ruling | **S31-5 (3 Dec): plan it** (his "Yes, plan them"). Today this is a DOCUMENTED limitation, not an accident: `reports-stock.ts:15-19` says `asAtDate` only moves the date ages are measured from. Acceptance TST-OCT-1: "as at 1 Oct" after October was entered showed Novel A 92 @ 150 + 5 @ 100 and Notebook 50 @ 25 (today's lots), not 150 @ 100. QuickBooks' inventory valuation as of a date shows that date's stock. The Inventory account in the Trial Balance is right at every date; only these reports are wrong. |
| Current | `inventoryValuationDetail` (`reports-stock.ts:165`) and `stockAgeing` (`:111`) both use `stockItemsWithLayers` (`:104`) → `datedStockLayers(db, itemId)` (`stock-layers.ts:46`), a FIFO replay of ALL `stock_movements` in `occurred_at, rowid` order (insertion order is sacred, `:36-39`). Each lot already gets a business date (`receivedOn`, looked up from the ledger). Valuation summary `getInventoryValuation` reads the same replay. |
| Change | `datedStockLayers(db, itemId, asAtDate?)`: with a date, replay only movements whose BUSINESS date (the same ledger-date lookup `receivedOn` uses, extended to outflows: invoice / note / return / adjustment / write-down entry date; an entry-instant row uses its IST day) is on or before `asAtDate`, still in `occurred_at, rowid` order. Without a date: byte-identical to today (all existing callers unchanged; costing paths never pass a date). The three stock reports pass `asAtDate` through; `futureDatedLayerCount` becomes 0 by construction (keep the field, document it). New field `ledgerInventoryPaise` (Inventory account balance at the date) + `differencePaise` on the summary, so a back-dated entry that FIFO costed at insertion time shows as a visible difference instead of a silent mismatch. Replace the `:15-19` comment. No migration. |
| Tests | `src/database/def6-stock-as-at.test.ts` on the October world (hand figures from the e2e): as at 1 Oct → Novel A 150 @ Rs 100 = Rs 15,000, total Rs 15,000 = Inventory ledger 1 Oct, difference 0; as at 22 Oct (before INV-004) → the layers TST-OCT-1 read live that day (Novel A 2 @ 100, 110 @ 150, 5 @ 100; Notebook 50 @ 25); as at 31 Oct / no date → today's lots, total Rs 15,550 = TB. A back-dated purchase entered after a later sale → `differencePaise` ≠ 0 and named. No-date output deep-equal to today for every existing stock test. Stock Ageing at 1 Oct buckets only the 1 Oct stock. |
| Order / risk | `stock-layers.ts` + `reports-stock.ts` (+ summary in `repository.ts`, one small slot). Size M. Independent of Batch A. Risk: an outflow whose business date cannot be found → treat as dated its IST insertion day and count it in `entryInstantLayerCount`. Re-run acceptance `oct` (OCT-1, OCT-6) and `out` (C6-1). |
| Done when | new test green; all stock-report and costing tests unchanged; October e2e green; tsc 0. |

### DEF-7 — A completing purchase return refused when the bill's round-off is negative (acceptance F4; S31-5)

| | |
|---|---|
| Ruling | S31-5 (plan it). TST-I-4 Bill 3: Rs 100.00 + Rs 0.20, round-off −0.30, payable Rs 99.90. Return the Rs 100 line → Dr Payables 99.90 / Dr Supplier Credits 0.10 / Cr Expense 100 (right). The last Rs 0.20 line is then refused FOR EVER ("worth less than the round-off… return the other lines together") — no longer possible, so 10 paise is stranded and the line can never go back. A fully returned bill must net to nil. |
| Current | `repository.ts` ~7046-7052: `owedBackPaise = netValuePaise + postedTaxPaise + carriedRoundOffPaise`; `if (owedBackPaise < 0) throw …`. The settlement split that follows assumes owed-back ≥ 0. |
| Change | Throw only when the return does NOT complete the bill (then "return the other lines together" is still possible). A COMPLETING return with `owedBackPaise < 0` posts the party side as a CREDIT: first Cr Supplier Credits up to this bill's live supplier credit (what its earlier returns left), any rest Cr Payables. Bill 3 final return → Dr Round off 0.30 / Cr Expense 0.20 / Cr Supplier Credits 0.10; afterwards Payables 0, Supplier Credits 0, Round off 0, the bill fully returned. Positive round-off (Bill 2) unchanged. Cancel of that return reverses it exactly. |
| Tests | `src/database/def7-negative-roundoff-return.test.ts`: Bill 3 figures above → journal exactly that, balances nil; cancel → back to Supplier Credits 0.10 / line returnable again; a NON-completing return worth less than a negative round-off still refused with today's message; Bill 1 and Bill 2 (positive) deep-equal to today. Re-run acceptance `sales` TST-I-4. |
| Order / risk | `repository.ts` slot (one method), size S. Independent. Risk: low; paise-sized; the "fully returned = nil" identity guards it. |
| Done when | new test green; purchase-return and round-off tests unchanged; tsc 0. |

### DEF-8 — A bank entry posted from the statement during a reconciliation arrives unticked (acceptance F5; S31-5)

| | |
|---|---|
| Ruling | S31-5 (plan it). TST-R12-1: reconciliation open at −354; the Rs 354 charges posted from the bank line (Dr Bank charges 300, Dr Input CGST 27, Dr Input SGST 27, Cr HDFC 354 — right) but the difference stays −354 until ticked by hand. A line created from or matched to the bank statement has cleared by definition (QuickBooks marks bank-feed entries cleared). |
| Current | `startReconciliation` (`src/banking/reconciliation.ts` ~255-275) PRE-TICKS book lines linked to a statement line dated on or before the end date (rule R12 set two, 12f) — but only at start. Links are written by one helper in `src/banking/review-queue.ts:277-282` (`INSERT INTO bank_statement_line_links`), used by match / Add / Split / rule. |
| Change | In that helper, after the link insert: if an IN_PROGRESS reconciliation exists for the line's bank account and company and the statement line is dated on or before its `statement_end_date`, `INSERT OR IGNORE` the journal line into `bank_reconciliation_lines` (the same condition the start uses; share one function so the two cannot drift). Undoing the line in the review queue removes that tick (check the existing undo path; `assertNotReconciled` already blocks undo after FINISH). The user can still untick. Audit: the existing link event is enough. |
| Tests | add to `src/banking/reconciliation.test.ts` (or `def8-…`): R12-1 world → start (−354) → Add charges from the bank line → difference **0** with no manual tick → finish accepted, report 84,066 − 18,000 + 5,900 = 71,966; a statement line dated AFTER the end date → not ticked; a match on another bank account → not ticked; undo the Add → tick gone, difference −354. Re-run acceptance `bank` R12-1. |
| Order / risk | `review-queue.ts` + `reconciliation.ts`; no `repository.ts` slot; size S. Batch A slice 4 (bank line → refund) uses the same link helper, so it gets the tick for free — build DEF-8 before slice 4. |
| Done when | new tests green; R12 e2e set one + two unchanged; tsc 0. |

### DEF-9 — Switching a document to Cash keeps the old bank mode and reference (acceptance P13; S31-5)

| | |
|---|---|
| Ruling | S31-5 (plan it). TST-MA-2: draft paid into HDFC by NEFT ref UTR1, edited sending only `moneyAccount: CASH` → account Cash (right, S17 keep-on-edit rule) but mode NEFT and ref UTR1 stay, so a cash receipt could print "NEFT UTR1". |
| Current | Invoice edit merge `repository.ts` ~2737-2756: each of `moneyAccount`, `paymentMode`, `paymentReference` left out keeps the stored value (owner ruling S17). Bills (~7790-7800) and other paid-at-once documents use `resolveDocumentMoney` the same way (worker: grep every caller of the merge). |
| Change | Narrow exception to the S17 rule, in ONE shared helper: when the sent `moneyAccount` is a cash account and differs from the stored one, and `paymentMode` / `paymentReference` were NOT sent, they become null (a cash receipt has no NEFT/UPI mode or bank reference). Sending them explicitly still wins. Every other keep-on-edit case unchanged. |
| Tests | `src/database/def9-cash-clears-mode.test.ts`: MA-2 world → after "choose Cash" mode null, reference null, account CASH; plain edit (nothing sent) still keeps HDFC/NEFT/UTR1; Cash sent WITH mode "CASH"/a reference → kept as sent; same three for a paid-at-once bill. Re-run acceptance `in` MA-1, MA-2. |
| Order / risk | `repository.ts` slot (small), size S. Independent. Risk: low. |
| Done when | new test green; money-account tests unchanged; tsc 0. |

### DEF-10 (record only) — nothing else open

Searched Testing.md "Known defects, slow tests" and Progress: no further open defect. Parked items (RC-6 cancel reason S22, journal entries by hand, `run-agent-pair.ps1`, purchase-line MRP/discount O-3, purchase-return import) are decisions for Dhruv, not defects.

---

## Build order across Part 1 + Part 3

**Rule:** `repository.ts` (LF) is edited by one worker at a time. Each step lists what may run in parallel with it.

| Step | Tasks | Touches `repository.ts`? | Parallel with |
|---|---|---|---|
| 1 | DEF-1, then DEF-2 (error mapping and envelope) | 2 lines (`getInvoice`, `getCreditNote`) + `errors.ts`, `ist-date.ts`, `server.ts` | BF-7, BF-8 (no repository edits) |
| 1' | BF-7 (PDF check), BF-8 (ISBN warning) | no | each other, DEF-1 |
| 2 | BF-6 (reopen reason), then BF-9 (barcode case) | yes, small | BF-4 groundwork only after step 3 |
| 2' | DEF-7 (negative round-off return), then DEF-9 (Cash clears mode) — S31-5 | yes, small (one method each) | DEF-8 (no repository edit) |
| 2'' | DEF-6 (stock as-at, size M) — S31-5 | one small slot (valuation summary) | DEF-8 |
| 3 | DEF-4 (audit detail), BF-10 (audit start-up check), then BF-11 (fingerprint) | yes (one method; constructor) then none | BF-1 (route only needs two public helpers) |
| 4 | DEF-3 (statement range), then DEF-5 (Balance Detail note credit, S31-4), BEFORE slice 3 Task 7 | `getSupplierStatement` + `reports-customers.ts` | nothing on `repository.ts` |
| 5 | **Slice 3 Tasks 1–6** (his OK + Q1/Q2), unchanged | yes | n/a |
| 6 | BF-3 (opening supplier credit on expenses) | yes | n/a |
| 7 | BF-5 Task 5b, then slice 3 Task 7 including 7b | yes | n/a |
| 8 | BF-4 (Supplier Balance Detail; reads the final shapes of BF-3 and BF-5) | tiny export | BF-1 |
| 9 | Slice 3 Tasks 8–9 (import/export, full gate, hand-check) | | |

Migrations: only BF-3 (MIG-A) and BF-5 (MIG-B) need one; the orchestrator numbers them after slice 3's v43/v44 (and updates the version pins listed in the slice 3 plan, "Global Constraints"). Nothing else in Part 1 or 3 needs a migration. Steps 1-4 do not depend on his answers to slice 3's Q1/Q2, so they can start as soon as he says go; steps 5-9 wait on his approval of the slice 3 plan.

## Open questions for Dhruv (recommendation each)

| # | Question | Recommendation |
|---|---|---|
| Q-D1 | Unknown id on a GET by id: answer **404** (path resource) or keep **400**? (240 existing sites say 400.) | 404 only for the path resource (`GET /invoices/:id`, credit note); keep 400 for ids inside a body. Frontend can treat both as "not found". |
| Q-D2 | DEF-2 envelope: add `code` and `details` while `error` stays a string? | Yes, additive, before any frontend code exists. |
| Q-D3 | DEF-3: date range on statements; also add a `supplier-statement` export dataset? | Range yes. Export dataset: yes, small, with it (the inventory lists the gap). |
| Q-BF1 | Add the tiny `GET /posting-checks` route so one dialog shows both checkboxes up front? | Yes. Without it the second prompt appears only after the first is confirmed. |
| Q-BF5a | Service-advance GST posting as designed (GST-inclusive extra at a rate he picks; reversed on use and on refund; no ITC on supplier prepayments)? Which default rate and who confirms the receipt/refund voucher duty? | Approve the inclusive posting; no default rate (he picks at the confirm); he confirms the statutory wording. |
| Q-BF5b | Bank line with no invoice ("customer advance" / "supplier advance"): allowed from the review queue? | Yes, same `party_credits` path, kind ORDINARY unless he ticks service advance. |
| Q-BF5c | The excess is its own `party_credits` family (3 tables), not a credit note (a note is a numbered GST document). OK? | Yes. |
| Q-BF6 | Reopen reason enforced in the repository (about 12 existing tests need a reason added) or only at the route? | Repository: one door, cannot be bypassed. |
| Q-BF9 | Barcode conversion as an explicit button/route with a collision report (no migration) instead of a migration? | Yes: a migration cannot ask him, and throwing would block start-up and restore. |
| Q-BF11 | "Month-end report" has no definition in code. Print the fingerprint on the trial balance, P&L and balance sheet PDFs only? | Yes; every PDF report footer is cheap, so do all nine. |
| Q-BF10 | After a restore with a broken audit chain: warn only (do not roll back)? | Warn only, loudly; the pre-restore copy exists. |
| Q-BF3 | Opening supplier credit on expenses lands after slice 3 as ruled, using a table rebuild (MIG-A). OK, or wait and fold into slice 3's v44? | Separate migration after v44 so slice 3 stays reviewable. |

**UNVERIFIED in this plan:** exact 500-producing inputs for DEF-1 (a) (worker probes first); whether existing tests pin a 500 or the 3-field audit shape; the tamper technique in `audit-chain.test.ts`; how the bank reconciliation ticks entries when a payment now has two entries (BF-5); the engine's odd-paise CGST/SGST rule; statutory subsections for the receipt / refund voucher; the 12 reopen call sites (counted by grep, not listed); that no `knownDefect(` case exists.
