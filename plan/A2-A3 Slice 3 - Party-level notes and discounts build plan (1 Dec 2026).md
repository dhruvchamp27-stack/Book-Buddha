# A2/A3 Slice 3: Party-level notes, account lines, debit notes, discounts. Build plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Status:** DRAFT for Dhruv's review. Nothing in this slice is built. No code until he approves this plan (and answers Q1–Q2 below).

**Goal:** A credit note (customer) or debit note (supplier) is raised against the **party**; linking an invoice / bill / expense is optional. Each line is an **item line** (a return) or an **account line** (Discount, or another account the user picks) with GST "no change" (default) or a rate. The supplier document is labelled **Debit note** and numbered **DN-001/25-26**. Supplier credit can be **used on a later bill or expense**, and undone. The settlement-discount option on receipts and payments (FIX-3b) is **removed**: a discount is now a note.

**Architecture:**
- Approach A of the design: the existing `credit_notes` / `purchase_returns` tables are extended, not replaced. One migration rebuilds the two header tables (the link becomes optional; party, business, fair, tax type and GST note number move onto the note) and adds a line kind and account to the line tables. Internal names stay (`purchase_returns`, `/purchase-returns`); only the label and the prefix change.
- A **linked** note keeps posting exactly as today (open balance first, rest to Customer / Supplier Credits). An **unlinked** note posts everything to Customer / Supplier Credits, and its entries carry the note itself as their source (`source_type` CREDIT_NOTE / PURCHASE_RETURN, `source_id` = note id; `source_type` has no CHECK, so this is a TypeScript widening only, `accounting/types.ts:139`).
- On the cash basis an unlinked note counts when its credit is refunded or used, with the same per-note ledger slice 2 built for paid-at-once notes.
- Supplier credit use copies the opening-supplier-credit pattern (`applyOpeningSupplierCredit` / `unapplyOpeningSupplierCredit`, `repository.ts:~9870/9973`).

**Tech Stack:** TypeScript, better-sqlite3, Fastify + zod, vitest. All work inside `book-buddha/`.

**Spec:** `plan/A2-A3 - Refunds and notes design (1 Dec 2026).md` §6.1, §6.3, §6.4 (unlinked rows), §6.6, §6.7, §8 slice 3, §9 slice 3 rows, §10, §11. Rulings S26-2, S26-3, S26-5, S26-8.

**Depends on:** slices 1 and 2 (slice 1 committed locally; slice 2 built and verified, commit awaiting his OK).

**Out of this slice:** bank-line refunds (slice 4). Screens (backend only).

## Questions for Dhruv (need his answer before the tasks they name)

- **Q1 (Task 6) — delete the FIX-3b tests.** They test the feature this slice removes; note-based tests replace them. Hard rule 2 needs his yes to delete:
  - `src/database/fix3b-settlement-discount.test.ts` — whole file, 9 tests.
  - `src/database/bill-discount.test.ts` — the `describe("S17-7 Q2 …")` block, about lines 593–654, 2 tests (the file's other 23 stay).
  - Edited, not deleted: `before-opening.test.ts:303` (one `settlementDiscountPaise` in a larger test is dropped); `migration-v37-discount-allowed.test.ts` stays whole (it tests the account seed, which stays).
  - The Testing.md row "bill 1,000 · pay 980 + discount 20" is re-done as pay 980 + **DN-001** "Discount" 20, same end figures (S26-4 Q3 already allows this).
- **Q2 (Task 2) — PR- to DN- in tests.** 19 test files hold `PR-…` number literals (purchase-returns.test.ts has 20 of them). They change mechanically to `DN-…`; no money figure moves. The two October files (`october.e2e.test.ts`, 4 literals; `cash-flow-october.test.ts`, 1) are among the 19: labels only, no October figure. Recommended: the orchestrator updates them under this plan's approval, listed in the Task 2 report.

## Calls made by the orchestrator (Dhruv may overrule any)

1. **Header columns.** `credit_notes`: `customer_id` NOT NULL, `business_id` NOT NULL, `fair_id` NULL, `invoice_id` now NULL, `tax_type` NULL, `gst_note_number` NULL. `purchase_returns`: `supplier_id` NOT NULL, `business_id` NOT NULL, `fair_id` NULL, `bill_id` NULL, new `expense_id` NULL, CHECK at most one of bill / expense, `tax_type` NULL, `gst_note_number` NULL. Existing rows are back-filled from their invoice / bill. No real database exists (S11-16), so this only has to be correct, not gentle.
2. **Line columns.** `line_kind` ITEM / ACCOUNT (default ITEM, so every existing line is an item line) and `account_code` (required on ACCOUNT lines, NULL on ITEM lines). An account line is quantity 1, unit price = its amount. Its `tax_rate_basis_points` NULL means **"no GST change"**; a value means a true GST note line. Item lines keep today's meaning (NULL = the invoice line's rate).
3. **Which accounts an account line may use:** only INCOME or EXPENSE accounts, never ROUNDING, ROUND_OFF or COGS. That alone shuts out every control account (Receivables, Payables, Cash, Bank, Customer / Supplier Credits, GST, Inventory, Inter-fair clearing are assets or liabilities). The chart has no "control" flag (`chart-accounts-schema.ts:34`), so a type rule is safer than a list. Refusal: "Pick an income or expense account for this line." The app offers Discount Allowed (credit note) / Discount Received (debit note) first.
4. **Item lines need a linked invoice or bill.** An unlinked note, or a debit note on an expense, has account lines only (design call 2). A debit note on an expense is capped at the expense's pre-tax amount less earlier notes on it.
5. **Tax type.** Linked: from the document, as today. Unlinked: the user picks; required only when a line carries a rate ("Pick CGST+SGST or IGST for the GST lines.").
6. **Unlinked notes' entries** carry `source_type` CREDIT_NOTE / PURCHASE_RETURN and `source_id` = the note's id. Linked notes keep `source_id` = invoice / bill id, so every reader of linked notes is unchanged.
7. **DN numbering.** `nextBusinessNumber` gains kind "DN"; DN counts only DN- numbers, so old or imported PR- numbers keep theirs and never feed DN. CN- and DN- are read by the note's own `business_id`.
8. **Supplier credit use** (`applyDebitNoteCredit` / `unapplyDebitNoteCredit`) works on a FINALIZED debit note's Supplier Credits left, against a finalized PAYABLES bill or expense of the same supplier and business, never the note's own linked document (mirrors the customer side's rule). Cross-fair goes through INTER_FAIR_CLEARING exactly like `applyOpeningSupplierCredit`. New table `purchase_return_applications` (bill_id OR expense_id), copying `opening_supplier_credit_applications`.
9. **Customer credit use of an unlinked note**: `applyCreditNote` already takes a note and a target invoice; it now reads the note's own customer / business / fair.
10. **FIX-3b requests are refused, not ignored.** A receipt or payment that still sends `settlementDiscountPaise` or `remainder` gets 400 "A discount is now a credit note (customer) or debit note (supplier).", so an old client can never silently lose a discount.
11. **Imports.** Credit-note import: "Invoice number" becomes optional; new columns Customer (required when there is no invoice), Fair, Line account, Line GST (blank = no change on an account line), GST note number, and **Refund account** (S26-8: when filled, a refund of the note's whole refundable amount is recorded on the note date from that account). Export gains the same columns. There is **no purchase-return import or export today**; this slice does not add one (list it for his later review).
12. **Statement rows of unlinked notes**: same row types as linked (CREDIT_NOTE −, refund +, CREDIT_USED + …), `documentId` = the note's id. The closing stays Receivables − Customer Credits (Payables − Supplier Credits) for the party.
13. **No `/debit-notes` route alias** now (YAGNI); label text only.

## Readers of the note → document link (about 62 sites, fact sheet 1 Dec)

An inner join from a note to its invoice / bill silently drops an unlinked note and no test turns red, so every group is owned by a task and proved by a test that uses an **unlinked** note:

| Group (file) | Task | Test that proves it |
|---|---|---|
| Customer / supplier delete guards (`repository.ts ~1202-1231`) | 2 | A party whose only document is an unlinked note cannot be deleted |
| Numbering, save, get, list (`nextBusinessNumber`, `saveCreditNote`, `getCreditNote`, `listCreditNotes`, purchase-return mirrors) | 2 | List by customer / supplier returns the unlinked note |
| Finalize, cancel, "latest note on the document first", caps, stock back | 3, 4 | Unlinked finalize / cancel; the latest-first rule applies to linked notes only |
| Refunds and uses that call `getInvoice(note.invoiceId)` / the bill for business, period lock, fair (`recordCreditNoteRefund`, `cancelCreditNoteRefund`, `applyCreditNote`, supplier mirrors) | 3, 4, 5 | Refund, cancel-refund and use of an unlinked note; FY lock read from the note's business |
| Statements, open items, credit-balance report (`reports-customers.ts`, `getSupplierStatement`, `open-items.ts`) | 7 | Unlinked rows, closing identity |
| Cash basis (`deriveCashView` notesOf / returnsOf) | 7 | See Task 7 |
| Credit-notes, sales-returns, stock-movement reports (`reports-sales.ts`, `reports-transactions.ts`) | 7 | Unlinked note listed under its own customer |
| Export scope skip (`exports.ts:225-228`) | 8 | An unlinked note is exported, not skipped |
| Import duplicate check (`import-documents.ts:235-243`) | 8 | Re-importing an unlinked note is caught as a duplicate |
| Historic migration back-fills (v6, v7, v34) | none | Unchanged (they ran before the link became optional) |

## Global Constraints

- **Gates**, run from `book-buddha/`, read the count:
  - `npx tsc --noEmit -p .` → 0 errors
  - `npx vitest run --root .` → all green (baseline = slice 2's final count, plus this slice's tests, minus Q1's deletions)
  - `npx vite build` → OK
- Money is integer paise. Correction by reversal only. Bad input or an unknown id → `RepositoryValidationError` → **400**, never 500 (S25-1 D1).
- October end figures and Testing.md "must never move" figures **must not change** (S1-6, S26-4 Q3).
- Back-dating confirm and FY lock on every dated entry (G, S21-3). Every action audited (R6). Pre-opening (S21-3): an unlinked note is "before opening" by its own date.
- Migrations: only the orchestrator registers them in `migrations.ts` (next = v43). Rebuilds follow the v9 pattern (`chart-accounts-schema.ts:290-318`): `transactional: false`, `foreign_keys` OFF, one transaction, `PRAGMA foreign_key_check` empty, `foreign_keys` ON in `finally`, guard on what the migration ADDS. Version pins to update when v43/v44 land: `migration-v42-refund-cancel.test.ts:54-56`, `backup.test.ts:161`, `bill-discount.test.ts:41`, `payment-cancellation.test.ts:35`, `journal-dimensions.test.ts:211`.
- **Hard rules restated for every worker:** CBM first; never open or print `.env` or secrets; no file in `context/`; no commit, install or delete; never change existing tests (report every moved figure; the orchestrator updates it); one worker on `repository.ts` at a time; keep each file's line endings (`repository.ts`, `reports-customers.ts`, `open-items.ts` LF; `server.ts` CRLF; others: byte count).

## Review Focus

1. **A linked note mixing item and account lines** whose total passes what the invoice charged before tax → refused, nothing saved. Test: Task 3 `mixed cap`.
2. **An account line pointing at a control account** (Receivables, Cash, Customer Credits, GST) → 400. Test: Task 3 `control account refused`.
3. **An unlinked note with a GST rate and no tax type** → 400; with a tax type → Output GST debited at that split. Test: Task 3 `unlinked GST`.
4. **Cancelling a note (linked or not) while its credit is used or refunded** → refused ("undo the use / cancel the refund first"); after the undo, the cancel nets everything to nil. Test: Task 3 and Task 5 `cancel order`.
5. **Supplier credit used on a bill of another fair** → two entries through INTER_FAIR_CLEARING; each fair's trial balance still balances; undo reverses both. Test: Task 5 `cross-fair use`.

---

### Task 1: Migration v43 (notes become party-level) and v44 (supplier credit uses)

**Files:** create `src/database/party-notes-schema.ts`, `src/database/purchase-return-applications-schema.ts`; modify `migrations.ts` (orchestrator registers), `accounting/types.ts`, `purchasing-types.ts`; test `src/database/migration-v43-party-notes.test.ts`.

- [ ] Tests: on a v42 database holding a linked credit note (with lines, a refund, an application) and a purchase return (with lines and a refund), migrating to v44 keeps every row and id, back-fills `customer_id` / `business_id` / `fair_id` / `tax_type` from the invoice and `supplier_id` / `business_id` / `fair_id` / `tax_type` from the bill, sets every line to ITEM, leaves `foreign_key_check` empty, keeps the indexes, and refuses: a note with neither party, an ACCOUNT line without an account, a return with both bill and expense. A second run changes nothing.
- [ ] Implement per calls 1, 2, 8. Types gain the optional fields; nothing reads them yet.
- [ ] Gate: full suite green with **no behaviour change** (only version pins move).

### Task 2: Notes carry their own header; DN prefix; GST note number

**Files:** `repository.ts` (`saveCreditNote`, `createPurchaseReturn`, `nextBusinessNumber`, get/list), `server.ts` (inputs accept `customerId` / `supplierId`, optional link, `gstNoteNumber`); test `src/database/a3-party-notes-header.test.ts`.

- [ ] Tests: a linked note stores the invoice's customer / business / fair / tax type and refuses a `customerId` that differs; a linked debit note is numbered DN-001/25-26, the next DN-002/25-26, and an imported "PR-007/25-26" does not move the DN counter; CN numbering follows the note's own business; `gstNoteNumber` is saved, returned and listed; a customer / supplier whose only document is a note cannot be deleted; list by customer / supplier returns the note. (Unlinked notes can be saved as drafts here; finalizing them comes in Tasks 3 and 4.)
- [ ] Implement per calls 6, 7. Linked-note posting untouched.
- [ ] Report every failing test; the orchestrator updates PR- → DN- literals per Q2.

### Task 3: Account lines, GST choice, unlinked credit notes (customer side)

**Files:** `repository.ts` (`validateCreditNoteLines`, `creditNotePostings`, `finalizeCreditNote`, `cancelCreditNote`, `applyCreditNote`, refunds), `server.ts`; test `src/database/a3-credit-note-account-lines.test.ts`.

- [ ] Tests, with the design §9 figures:
  - `linked discount`: INV 1,000 · receipt 980 · CN "Discount" 20 linked, GST no change → CN Dr Discount Allowed 20 / Cr Receivables 20; invoice owed nil.
  - `unlinked then used`: same CN unlinked → Dr Discount Allowed 20 / Cr Customer Credits 20; used on the INV → Dr Customer Credits 20 / Cr Receivables 20.
  - `rated line`: CN "Discount" 100 @ 18% CGST+SGST linked → Dr Discount Allowed 100, Dr Output CGST 9, Dr Output SGST 9 / Cr Receivables 118.
  - `mixed cap`, `control account refused`, `unlinked GST` (Review Focus 1–3).
  - `item line needs a link`: an unlinked note with an item line → 400.
  - `unlinked refund`: refund of an unlinked note's credit → Dr Customer Credits / Cr the picked account; cancel works (slice 1).
  - `cancel order`: unlinked note with a use → cancel refused; undo, then cancel → nil.
- [ ] Implement per calls 3–6, 9. Linked item-only notes must post byte-identically (October proves it).

### Task 4: Debit notes (supplier side mirror), including a debit note on an expense

**Files:** `repository.ts` (`validatePurchaseReturnLines`, `finalizePurchaseReturn`, `cancelPurchaseReturn`, `recordSupplierRefund`), `server.ts`; test `src/database/a3-debit-note-account-lines.test.ts`.

- [ ] Tests: `bill discount` — Bill 1,000 · pay 980 · DN-001/25-26 "Discount" 20 linked → Dr Payables 20 / Cr Discount Received 20; Payables 0, Discount Received 20. `unlinked` → Dr Supplier Credits / Cr Discount Received. `expense link` — DN on a PAYABLES expense of that supplier, capped at its pre-tax amount; an item line refused there; an expense of another supplier refused. `rated line` — Input GST credited at the rate. `control account refused`.
- [ ] Implement as the mirror of Task 3.

### Task 5: Use supplier credit on a bill or expense, and undo it

**Files:** `repository.ts` (new `applyDebitNoteCredit`, `unapplyDebitNoteCredit`, `listDebitNoteApplications`), `server.ts` (`POST /purchase-returns/:returnId/applications`, `GET` same, `POST /purchase-return-applications/:id/undo`); tests `src/database/a3-supplier-credit-use.test.ts`, `src/api/a3-supplier-credit-use-routes.test.ts`.

**Interfaces (Task 7 and the routes consume these):**
- `applyDebitNoteCredit(input: { id: string; purchaseReturnId: string; billId?: string; expenseId?: string; amountPaise: number; appliedOn: string; confirmBackdatedMonth?: boolean; confirmBeforeOpening?: boolean }): JournalEntry` — exactly one of `billId` / `expenseId`. Entry id `je-debit-note-apply-<id>` (cross-fair: `-a` / `-b` pair, as the opening mirror).
- `unapplyDebitNoteCredit(input: { id: string; reversedOn: string; confirmBackdatedMonth?: boolean }): JournalEntry`
- `listDebitNoteApplications(purchaseReturnId: string): Array<{ id; purchaseReturnId; billId: string | null; expenseId: string | null; amountPaise; appliedOn; reversedOn: string | null }>`

- [ ] Tests: use DN credit 500 on a 2,000 bill → Dr Payables 500 / Cr Supplier Credits 500, bill owes 1,500; on an expense the same; refused on: another supplier, another business, more than the credit left, more than the bill owes, the note's own bill, a cancelled or draft note; `cross-fair use` (Review Focus 5); undo → reversal dated the undo day, credit open again; `cancel order` (a debit note with a live use cannot be cancelled). Audit events `purchase_return.applied` / `.unapplied`.
- [ ] Implement per call 8. The bill's and expense's open amounts, `recordSupplierPayment` caps and open items count the use (as `applyOpeningSupplierCredit` is counted today).

### Task 6: Remove FIX-3b (needs Q1)

Done before the reports task, so the cash-basis walk's FIX-3b special-casing of DISCOUNT_ALLOWED / PURCHASE_DISCOUNT on payment entries is gone before discount notes are tested there.


**Files:** `repository.ts` (`recordPayment`, `resolveSettlementDiscount`, `receiptDiscountOfPayment`, `recordSupplierPayment`, settled amounts, cash-basis discount reads, supplier statement), `accounting/engine.ts:571-595`, `accounting/types.ts:176-179, 230`, `purchasing-types.ts:181-187`, `open-items.ts:101-104`, `reports-customers.ts:118-120`, `server.ts:299-300, 322-326, 1671-1672, 1975-1976`, `cash-flow.ts:90-93` (check only); tests deleted per Q1; new `src/database/a3-discount-by-note.test.ts`.

- [ ] Tests: call 10 (400 on both routes); the Testing.md "980 + 20" row re-done with DN-001; a receipt of 980 on a 1,000 invoice leaves 20 owed (a part payment) until a CN is made.
- [ ] Implement. DISCOUNT_ALLOWED and PURCHASE_DISCOUNT stay; the bill header discount and its return claw-back (`engine.ts:364-453`, `repository.ts` return claw-back) are not touched.

### Task 7: Reports, cash basis and statements see unlinked notes, account lines and supplier uses

**Files:** `reports-customers.ts`, `repository.ts` (`getSupplierStatement`, `deriveCashView`), `reports-sales.ts`, `reports-transactions.ts`, `cash-flow.ts`, `open-items.ts`; test `src/database/a3-reports-party-notes.test.ts`.

**Cash basis, where unlinked notes enter the walk:** the walk goes document by document (invoices, bills, expenses), and an unlinked note has no parent document. So unlinked notes join the walk's `documents` list as their own document types **CREDIT_NOTE** (signed like an invoice) and **PURCHASE_RETURN** (signed like a bill). The recognition, `roundingFor` and `documentType` unions widen to match. Such a document never takes the per-entry path: its value entry is held, and it is recognised only through slice 2's per-note ledger, at each refund or use, and taken back at each cancel / undo. Extract that ledger into a private helper only if the paid-at-once output stays byte-identical. The credit-document path is not restructured.

**Supplier uses as discharges:** debit-note uses (`purchase_return_applications`, Task 5) feed the bill-side discharge list beside `refundsOf`, both in the paid-at-once ledger and in the credit-document path, with `cancelledOn` = `reversed_on`. Otherwise used supplier credit would never count on the cash basis. On the target bill / expense a use counts like a payment of it.

- [ ] Tests:
  - Statements: an unlinked CN −20, then CREDIT_USED +20 / CREDIT_APPLIED −20, closing = Receivables − Customer Credits. Supplier DN use rows likewise. The "bill 980 + DN 20" statement shows 1,000 / −980 / −20, closing 0.
  - Cash basis:
    - An unlinked CN 20 made in Dec and used in Jan: accrual P&L shows Discount Allowed 20 in **Dec**; cash P&L shows it in **Jan**. Undo in Feb → cash +20 back in Feb.
    - A linked discount CN on an open invoice counts with the invoice's collections, as a linked note does today.
    - A debit-note credit used on a bill in a later month counts in the use month on the source side; on the target bill it counts like a payment.
    - A refunded paid-at-once bill return, then a use of the rest: both discharges are recognised.
  - Credit-notes and sales-returns reports list unlinked notes under their own customer (sales-returns: item lines only). Cash flow: a note never moves cash. The customer-credit report includes unlinked notes.
- [ ] Implement. Report every moved figure.

### Task 8: Import and export columns

**Files:** `import-export/import-documents.ts` (`CREDIT_NOTE_FIELDS`, the credit-notes kind), `exports.ts`; test `src/import-export/a3-credit-note-import.test.ts`.

- [ ] Tests: an imported note with no invoice and a Customer + Line account → unlinked note, finalized; Line GST blank → no GST; a "Refund account" cell → one refund for the whole refundable amount on the note date (cash sale and unlinked cases); an unknown account or a control account → row error, nothing imported (as other import errors); export → import round-trip keeps the new columns; an unlinked note is exported, not skipped (`exports.ts:225-228`); re-importing an unlinked note is caught as a duplicate (`import-documents.ts:235-243`).
- [ ] Implement per call 11.

### Task 9: Full gate, moved figures, hand-check

- [ ] Three gates. List every failing expectation (file:line, old → new, rule). **STOP** and report to Dhruv if an October / "must never move" / hand-accepted figure moves.
- [ ] Hand-check script (scratch `vite-node`, fixed `today`): prints the four §9 slice 3 rows (entries, balances, statements, cash-basis and accrual P&L) with MATCH / MISMATCH, plus the supplier credit use case.

## Checkpoints and commits

- Slice 3 is the biggest slice. Two acceptance points for Dhruv: **after Task 5** (documents and postings: hand-check rows 1–4) and **after Task 9** (reports, FIX-3b gone, imports).
- Commits (each announced first, hard rule 4; push only on a separate yes): migration (T1); notes header + DN (T2); credit-note account lines (T3); debit notes (T4); supplier credit use (T5); FIX-3b removal (T6); reports (T7); import / export (T8); this plan.
