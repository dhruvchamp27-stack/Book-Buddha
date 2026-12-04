# A2/A3 Slice 4: A bank statement line becomes a refund. Build plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Status:** DRAFT for Dhruv's review. Nothing in this slice is built. No code until he approves this plan and answers Q1 to Q6 below (each has a recommendation). Written 4 Dec 2026 against the working tree as it stands (slice 3 is planned, not built).

## What this slice does (plain English)

Today the bank review queue can match a bank line to an invoice or a bill, add it as an expense or income, or transfer it. It cannot turn a line into a **refund**. If money went back to a customer, or came back from a supplier, the user has to record the refund by hand and then link the bank line to it.

After this slice, on a bank line the user can say:

- **Money OUT of the bank = "Customer refund".** Pick the customer. The app shows that customer's open credit (credit notes with money left, opening credits). Pick one or more. The app posts the refund from this line: **Dr Customer Credits / Cr the bank account**, dated the line date. The bank account is the account of the statement the user imported, so nothing is guessed (S21-2).
- **Money IN to the bank = "Supplier refund".** Same, the other way round: **Dr the bank account / Cr Supplier Credits**.
- Or the user has **no note yet**: the app makes the credit note (or debit note) and the refund in one step from the line.
- **Never posted twice.** A refund already typed in by hand is offered first as "matches a posted entry" and is linked, not posted again. One bank line can be resolved only once. A refund that came from a bank line cannot be cancelled from its own screen.
- **Undo** on the bank line cancels the refund (a reversing entry dated the day of the undo). The note stays and its credit is open again.

Backend only (no screens: owner's standing rule).

**Goal:** One new bank-line action, **refund**, with two link kinds (CUSTOMER_REFUND for an OUT line, SUPPLIER_REFUND for an IN line), a "link existing credit(s)" path, a "create note and refund" path, and undo that cancels the refund.

**Architecture:**
- The bank queue only calls the doors that already exist: `recordCreditNoteRefund`, `recordSupplierRefund`, `refundOpeningCustomerCredit`, `receiveOpeningSupplierCredit`, and (create path) the note create / finalize doors from slice 3. **No new posting code, so no `repository.ts` change is expected.** The refund entries are exactly the entries a hand-made refund posts.
- One migration rebuilds `bank_statement_line_links` (a CHECK cannot be altered): it adds the two link kinds and one nullable column `credit_kind`. The column says which of the four credit sources the refund came from, so undo calls the right cancel door. `credit_kind` has no CHECK (validated in TypeScript, as `source_type` is) so that BF-5's party credits can be added later without a second rebuild.
- All work is in `src/banking/` and `src/api/review-queue-routes.ts`. Both queue files use **CRLF** line endings.

**Tech Stack:** TypeScript, better-sqlite3, Fastify + zod, vitest. All work inside `book-buddha/`.

**Spec:** `plan/A2-A3 - Refunds and notes design (1 Dec 2026).md` §6.5, §8 slice 4, §9 slice 4 row, and anti-goal 1 (§2). Rulings S25-2 (1) and (2), S21-2, S26-1, S28-1 (4), S32-2.

## Builds AFTER slice 3 (what it needs from slice 3)

Slice 3 lands first and takes migrations v43 and v44. BF-3 and BF-5 take the next ones. This slice's migration takes **the next free number after all of those, assigned by the orchestrator** (never hard-coded here).

Slice 4 needs these from slice 3 (check each before Task 2 starts):

1. `credit_notes` and `purchase_returns` carry their own `customer_id` / `supplier_id` and `business_id` (slice 3 call 1). Task 2 lists open credit by party straight from these columns, so an **unlinked** note is found. Before slice 3 they are only reachable through the invoice or bill.
2. The refund doors (`recordCreditNoteRefund`, `cancelCreditNoteRefund`, `recordSupplierRefund`, `cancelSupplierRefund`) read business, fair and customer from the **note**, not from `getInvoice(note.invoiceId)` (slice 3 Tasks 3 and 4, "Readers of the note to document link" table). Otherwise an unlinked note cannot be refunded from a bank line.
3. The note create / finalize doors accept account lines, an optional link, and the party (slice 3 Tasks 2 to 4). Needed by Task 5 only.
4. The cancel-order rule (a note with a live refund cannot be cancelled). Already true since slice 1; slice 3 keeps it.

From slices 1 and 2 (built): refund cancel for all four kinds, with the `assertNotOnBankLine` guard already inside each cancel door (`repository.ts` `cancelCreditNoteRefund` ~3213, `cancelSupplierRefund` ~7356, `cancelOpeningCustomerCreditRefund` ~9502, `cancelOpeningSupplierCreditReceipt` ~9876). From DEF-8 (built, uncommitted): `insertLink` ticks a new link when a reconciliation is in progress, so a refund made from a line arrives ticked with no new code.

**Shares `review-queue.ts` with BF-5** (overpayment excess changes `matchDocuments`). Different functions, so either order works, but **one worker on that file at a time**. This slice adds new functions and changes only `insertLink`, `undoLine` and the `linkKind` list.

**Out of this slice:** screens (frontend phase 7); refunding BF-5 overpayment credits from a bank line (Q5, a follow-on after BF-5); a bank rule that pre-fills "Customer refund" (12g rules only suggest accounts today); purchase-return import (later review).

## Questions for Dhruv (answer needed before the Tasks they name)

- **Q1 (Task 3). A bank line bigger than the credit left.** Example: line OUT 500, Ramesh has 300 of credit. **Recommended: refuse**, plain message, nothing posts: "The credits you picked add up to ₹300.00 but the bank line is ₹500.00. Pick more credit, or use Add for the rest." Reason: BF-5's "excess becomes credit" (S28-1 (4)) is about money **received** above what a customer owes; here the extra money has gone out, so it would be money the customer owes **us** (a debit), not a credit. That is not a refund. The user can Add the line (for example to an advance account). The alternative (post the excess as a receivable) is not recommended: it hides a typo.
- **Q2 (Task 3). A bank line smaller than the credit left.** Example: OUT 200 against a 300 credit. **Recommended: allowed.** The refund is 200, 100 stays open. (A part refund is already allowed by hand.)
- **Q3 (Task 6). Possible duplicate of a refund typed in by hand.** If an unlinked refund of the **same amount** already sits on this bank account within 30 days before to 5 days after the line (the window "matches a posted entry" already uses), **recommended: refuse "Customer / Supplier refund" with a plain message** ("A refund of ₹300.00 was already recorded on 12 Dec. Link the line to it instead, or tick 'this is a different refund'"), and allow it only with an explicit `confirmNotDuplicate: true`. This is the anti-goal "one refund posts twice". The cost is one extra tick in the rare case of two equal refunds in one week.
- **Q4 (Task 5). Note date on the create path.** **Recommended: the note is dated the line date**, the same as "Return and refund now" (slice 2); the user may pick an **earlier** date (a refund cannot predate its note). If the new note is linked to an open credit invoice, the note first reduces what is owed, only the rest can be refunded; if the line is more than that, the whole step is refused and nothing is saved (same as slice 2's "refuses a credit invoice" message).
- **Q5 (after BF-5). Overpayment credits (BF-5) refundable from a bank line.** **Recommended: yes, as a small follow-on task once BF-5 is built**, using the same two link kinds and a fifth `credit_kind`. Not in this slice (BF-5 is not built; its tables do not exist yet).
- **Q6 (Task 4). Undo date.** Undo cancels the refund with a reversing entry dated **the day of the undo** (the rule for every cancel since slice 1, so a month already reported never moves), not the line date. **Recommended: keep.** The bank register then shows the refund on the line date and its reversal on the undo date.

## Calls made by the orchestrator (Dhruv may overrule any)

1. **Direction rule.** An OUT line (negative) can only be a **Customer refund**; an IN line (positive) can only be a **Supplier refund**. The other way is refused with a plain message. (A customer paying us is a receipt; a supplier we pay is a payment: both already exist.)
2. **One party, one business per line.** A bank line is one person's money. All credits chosen on one line must belong to the same customer (or supplier) and the same business, and that business must belong to the line's company. The line's business is then set from the credit's business (as `matchDocuments` does).
3. **The four credit sources.** Customer side: a credit note's refundable amount (credit-note refunds) and an opening customer credit. Supplier side: a purchase return (debit note) and an opening supplier credit. Each is refunded through its own existing door, so each keeps its own refund table, entry id (`je-refund-`, `je-supplier-refund-`, `je-opening-credit-refund-`, `je-opening-credit-receipt-`) and cancel door.
4. **Dates.** The refund is dated the **line date**. The doors already refuse a refund dated before its note, or on or before an opening credit's opening date; those refusals stand and are shown as the plain message. Back-dating confirm (`confirmBackdatedMonth`, RC-3 / G) and the opening-overlap confirm (`confirmBeforeOpening`, S21-3) are passed through; a preview (`confirm` false) runs the same path and rolls back, as every queue action does.
5. **Money account = the line's account.** `moneyAccount: line.accountCode`, `paymentMode` from the request, `paymentReference: line.reference`. No suggested account anywhere (S21-2): the user already chose the bank account when the statement was imported.
6. **Status.** The line becomes `MATCHED` (the existing status). The `bank_statement_lines` CHECK is not touched.
7. **`link_kind` plus `credit_kind`** (not four link kinds). `document_id` = the refund id. Undo reads `credit_kind` to pick the cancel door.
8. **A refund made from a line is `posted_by_feed = 1`** (undo cancels it, reason required, as for payments). An "existing refund" link (`EXISTING`, `posted_by_feed = 0`) is unchanged: undo only unlinks and never cancels.
9. **Audit.** New event `BANK_LINE_REFUNDED` on the line (credit kinds, ids, amounts, whether a note was created). The refund doors and note doors write their own events as usual. Undo keeps `BANK_LINE_UNDONE` and the doors write `credit_note.refund_cancelled` (and the supplier and opening equivalents).
10. **No `repository.ts` edit planned.** Listing open credit uses its own read-only SQL in a new `src/banking/refund-credits.ts`. If a worker finds a change in `repository.ts` is truly needed, it stops and reports; it then gets the single writer slot after BF-5 (see "repository.ts slots").

## Global Constraints

- **Gates**, run from `book-buddha/`, read the count:
  - `.\node_modules\.bin\tsc.cmd --noEmit -p .` gives 0 errors
  - `.\node_modules\.bin\vitest.cmd run --root .` gives all green (baseline = the count at the end of slice 3 plus BF-3 / BF-5 if they landed first; plus this slice's tests)
  - `.\node_modules\.bin\vite.cmd build` gives OK
- Money is integer paise. Correction by reversal only. Bad input or an unknown id gives `RepositoryValidationError` and a **400**, never 500 (S25-1 D1).
- October end figures and Testing.md "must never move" figures **must not change**. October has no bank-line refund, so nothing there should move. If anything does, **STOP** and report.
- Back-dating confirm and FY lock on every dated entry. Every action audited (R6). The fixed parts stay: automatic double entry, tamper-evident audit log, cancel-with-reversal.
- **Migration:** only the orchestrator registers it in `migrations.ts` (number = next free after slice 3's v43 / v44 and BF-3 / BF-5). Rebuild follows the v9 pattern (`chart-accounts-schema.ts:290-318`): `foreign_keys` OFF, one transaction, `PRAGMA foreign_key_check` empty, `foreign_keys` ON in `finally`, guard on what the migration ADDS (the `credit_kind` column), never on the old CHECK being absent. The v28 schema function (`statement-lines-schema.ts`) is **not edited**. The orchestrator updates every test that pins the latest migration version (the list in slice 3's Global Constraints, plus any BF-3 / BF-5 pins).
- **Hard rules restated for every worker:** CBM first (`search_graph`, `get_code_snippet`, `trace_path`; Read with offset and limit only for gaps); never open or print `.env`, `config.json`, `*.db` or secrets; no file in `context/`; no commit, install or delete; never change existing tests (report every moved figure; the orchestrator updates it); one worker on `review-queue.ts` at a time; keep CRLF in `review-queue.ts`, `review-queue-routes.ts`, `statement-lines.ts`, `statement-lines-schema.ts` (check each new file's endings against its neighbours by byte count).

## repository.ts slots

**None planned.** `repository.ts` is not edited by this slice. For the orchestrator's scheduling: BF-3, BF-5 and slice 3 own the `repository.ts` slots, in that order; slice 4 does not queue for one. Task 2 may run in parallel with any `repository.ts` worker (new file, reads tables only); Tasks 3 to 6 are serial because they all edit `review-queue.ts`.

## Never posted twice: the five guards (every one has a test)

| # | Guard | Where it lives | Test |
|---|---|---|---|
| 1 | A line is resolved once. Every action refuses a line that is not FOR_REVIEW. | `requireForReview` (existing) | Task 3 `second action on a resolved line` |
| 2 | One journal line serves one bank line (UNIQUE index). | `idx_bank_statement_line_links_journal_line` (existing, kept by the rebuild) | Task 1 `index kept`; Task 6 `existing refund linked once` |
| 3 | A refund already recorded by hand is offered as "matches a posted entry" and is **linked** (EXISTING), not re-posted. The new Q3 guard refuses "Customer refund" while such an entry exists, unless the user says it is a different refund. | `candidateJournalLines`, `matchPostedLines` (existing) plus the Task 6 check | Task 6 |
| 4 | A refund cannot take more than the credit left, so two bank lines for one credit cannot both post. | The refund doors' own caps (existing) | Task 3 `two lines, one credit` |
| 5 | A refund that came from a bank line cannot be cancelled from its own screen (mirror of TST-R12-5). | `assertNotOnBankLine` inside the four cancel doors (existing) | Task 4 `cancel guard` |

## Hand-worked figures (rupees; GST left out; every entry shows Dr = Cr)

World: Ramesh (customer), HDFC bank. INV-001 ₹1,000, receipt ₹1,000 on 5 Dec into HDFC, CN-001 ₹300 on 10 Dec. HDFC after the receipt = ₹1,000 Dr.

**Case A (design §9 slice 4, TST-A4-1). Customer refund, link CN-001.** Bank line 12 Dec, OUT ₹300.

| Step | Entry | Dr | Cr | Total |
|---|---|---|---|---|
| CN-001 (already posted) | note, 10 Dec | Sales 300 | Customer Credits 300 | 300 = 300 |
| Line marked "Customer refund", CN-001 | refund, 12 Dec | **Customer Credits 300** | **HDFC 300** | 300 = 300 |
| Undo the line (say on 14 Dec) | reversal, 14 Dec | HDFC 300 | Customer Credits 300 | 300 = 300 |

- After the refund: Customer Credits 0; HDFC 1,000 − 300 = ₹700 Dr; line MATCHED; one link, kind CUSTOMER_REFUND, `credit_kind` CREDIT_NOTE. Ramesh's statement 1,000 / 0 / −300 / **0**.
- After the undo: line FOR_REVIEW, link gone, refund row kept with `cancelled_on`. Customer Credits ₹300 Cr; HDFC ₹1,000 Dr; CN-001 outstanding ₹300 (open again). Statement ends **300 Cr** (the cancelled refund has no row, S13-1).

**Case B. Supplier refund, link a debit note.** Bill ₹2,000 paid, return ₹500 (Dr Supplier Credits 500 / Cr Purchases 500, 500 = 500). Bank line, IN ₹500.

| Step | Dr | Cr | Total |
|---|---|---|---|
| Refund from the line | **HDFC 500** | **Supplier Credits 500** | 500 = 500 |
| Undo | Supplier Credits 500 | HDFC 500 | 500 = 500 |

Supplier statement: before the refund the supplier owes us ₹500 (500 Dr); after the refund 0; after undo 500 Dr again.

**Case C. One line, two credits (the line is the sum).** Ramesh also has an opening customer credit of ₹200 (opening date 1 Apr). Bank line 12 Dec, OUT ₹500, credits CN-001 ₹300 and the opening credit ₹200.

| Entry | Dr | Cr | Total |
|---|---|---|---|
| Refund of CN-001 | Customer Credits 300 | HDFC 300 | 300 = 300 |
| Refund of the opening credit | Customer Credits 200 | HDFC 200 | 200 = 200 |
| Whole line | Customer Credits 500 | HDFC 500 | **500 = 500** |

Two links on the one line (CREDIT_NOTE and OPENING_CUSTOMER_CREDIT), both CUSTOMER_REFUND. Undo cancels both. If the line is ₹500 but the credits picked add up to ₹300, the whole step is refused (Q1) and nothing posts.

**Case D. Part refund (Q2).** OUT ₹200 against CN-001 (₹300 left): Dr Customer Credits 200 / Cr HDFC 200 (200 = 200). CN-001 outstanding ₹100.

**Case E. No note yet: create the note and the refund (design §6.5).** OUT ₹120 on 12 Dec for Ramesh. The user makes an unlinked credit note with one **account line** ₹120 on the income account Sales (a customer returned goods bought before the books started, for example).

| Entry | Dr | Cr | Total |
|---|---|---|---|
| New CN (unlinked, to Customer Credits, slice 3) | Sales 120 | Customer Credits 120 | 120 = 120 |
| Refund from the line | Customer Credits 120 | HDFC 120 | 120 = 120 |
| Net | **Sales 120** | **HDFC 120** | 120 = 120 |

Customer Credits 0. Supplier mirror: IN ₹80, new unlinked debit note with an account line on an expense account (for example Purchases): Dr Supplier Credits 80 / Cr Purchases 80, then Dr HDFC 80 / Cr Supplier Credits 80. Net Dr HDFC 80 / Cr Purchases 80 (80 = 80). Undo cancels the **refund only**; the new note stays and its ₹120 (₹80) credit is open.

**Case F. Refund already recorded by hand.** Ramesh's refund of ₹300 was typed in on 12 Dec (Dr Customer Credits 300 / Cr HDFC 300). The bank line arrives 13 Dec, OUT ₹300.
- "Matches a posted entry": the hand refund is offered; the user links it. **No new entry.** Customer Credits 0, HDFC 700 Dr, counted once. Link kind EXISTING.
- Undo of that line only unlinks; the hand refund stays.
- Trying "Customer refund" on this line instead: refused (Q3) until `confirmNotDuplicate`. If forced, the second ₹300 would be refused anyway because CN-001 has nothing left (guard 4).

**Case G. Cash basis (free, no new code).** CN on 10 Dec, bank line dated 5 Jan. Accrual Dec Sales 700. Cash basis: the credit counts in **Jan** (the refund date), as slice 2 built. Test only.

## Acceptance cards this slice unlocks

| Card | What | After this slice |
|---|---|---|
| **TST-A4-1** | Bank line marked Customer refund; undo | Runnable by API: Case A. |
| **TST-C5** | Bank line to refund, never posted twice | Runnable by API: Cases A, B, E, F. Screen part waits for frontend phase 7. |
| **TST-C6** | Cancel refund / undo bank match | The undo-bank-match half runs by API (Case A undo, Task 4). The screen half waits for phases 5 to 7. |
| **TST-R12-5** (mirror) | A matched bank item cannot be cancelled from its own screen | New test, Task 4: a bank-line refund cannot be cancelled from its refund screen. |

Task 7 adds the card runs to the acceptance harness (record only, no expected figures in the harness: S30-1) and the orchestrator flips the cards' status after Dhruv's review.

---

### Task 1: Migration, the link table learns the two refund kinds

**Files:** create `src/banking/statement-line-links-refund-schema.ts`; modify `src/banking/statement-lines.ts` (the `LinkKind` union, `StatementLineLink.creditKind`, `linksOfLine`), `src/database/migrations.ts` (**orchestrator registers**, next free number); test `src/banking/migration-bank-link-refund.test.ts`.

**Interfaces:**
- `LinkKind` gains `"CUSTOMER_REFUND" | "SUPPLIER_REFUND"`.
- `StatementLineLink` gains `creditKind: string | null` (`CREDIT_NOTE | OPENING_CUSTOMER_CREDIT | PURCHASE_RETURN | OPENING_SUPPLIER_CREDIT`, null for every older kind).
- The rebuilt table: same columns and primary key as today, plus `credit_kind TEXT NULL`; `link_kind` CHECK now lists the seven kinds; the UNIQUE index on `journal_line_id` is recreated under its old name.

- [ ] **Step 1: Tests** (on a database built up to the previous migration, holding a line with a PAYMENT link, one with an EXISTING link and one with a VOUCHER link):
  - Migrating keeps every link row, with all columns, and `credit_kind` null.
  - `index kept`: the UNIQUE index on `journal_line_id` exists; inserting a second link to the same journal line fails.
  - A CUSTOMER_REFUND and a SUPPLIER_REFUND row can now be inserted; an unknown kind is still refused by the CHECK.
  - `PRAGMA foreign_key_check` is empty; `foreign_keys` is ON afterwards; a second run changes nothing (guard on the added column).
  - `linksOfLine` returns `creditKind`.
- [ ] **Step 2: Run, confirm FAIL.**
- [ ] **Step 3: Implement** (v9 pattern). No behaviour change anywhere else: nothing writes the new kinds yet.
- [ ] **Step 4: Gate.** Full suite green with only version pins moved. **Done when** the test file passes, `tsc` is 0 and the full suite shows no other change.

### Task 2: List the credit that can be refunded (read only)

**Files:** create `src/banking/refund-credits.ts`; modify `src/api/review-queue-routes.ts` (one GET route); tests `src/banking/refund-credits.test.ts`, `src/api/a4-refund-credits-routes.test.ts`. May run in parallel with Task 1 and with any `repository.ts` worker.

**Interfaces:**
- `listRefundableCredits(ctx, lineId, filter?: { partyId?: string }): RefundableCredit[]`, each `{ creditKind, id, number, date, partyId, partyName, businessId, businessName, outstandingPaise }`, only credits with `outstandingPaise > 0`, finalized and not cancelled, in a business of the line's company. OUT line: customer credits (notes via `getCreditNoteBalance` arithmetic, opening customer credits). IN line: supplier credits (purchase returns, opening supplier credits). Ranked like `findMatches`: outstanding equal to the line first, then the party name or number in the description, then nearest date.
- `GET /bank-feed/lines/:id/refund-credits?partyId=` returns `{ direction: "CUSTOMER_REFUND" | "SUPPLIER_REFUND", credits: [...] }`. Without `partyId` it lists every party with credit. A line that is not FOR_REVIEW is refused (400).
- Reads only: it does not use `getReceivables`, so a CASH-sale note (slice 2) and an unlinked note (slice 3) both appear.

- [ ] **Step 1: Tests:**
  - OUT line, Ramesh has CN-001 ₹300 and an opening credit ₹200: both listed; a fully refunded note, a cancelled note, a draft note and another company's credit are not.
  - IN line: purchase return and opening supplier credit listed; customer credits never listed on an IN line (direction rule).
  - An **unlinked** note (slice 3) is listed under its own customer.
  - A CASH-sale note (slice 2) is listed.
  - Ranking: the credit equal to the line comes first.
  - Route: 200 shape; 400 on a resolved line; 404 for an unknown line id (Q-D1: 404 for the path record).
- [ ] **Step 2: Run, confirm FAIL. Step 3: Implement. Step 4: Run, `tsc` 0.**

### Task 3: Link the line to existing credit(s) and post the refund

**Files:** `src/banking/review-queue.ts` (new `refundLine` plus its work function; `insertLink` gains an optional `creditKind` argument; `MatchLineInput` is **not** changed), `src/api/review-queue-routes.ts` (one POST route); tests `src/banking/a4-bank-line-refund.test.ts`, `src/api/a4-bank-line-refund-routes.test.ts`.

**Interfaces:**
- `refundLine(ctx, id, input: { credits: Array<{ creditKind, id, amountPaise }>; paymentMode?; confirmBackdatedMonth?; confirmBeforeOpening?; confirmNotDuplicate?; confirm?: boolean }): ReviewResult`, run through the existing `execute` (preview when `confirm` is not true; the preview shows the entries that would post).
- Rules, in this order, all refused with a plain 400 and nothing saved:
  1. Line is FOR_REVIEW; the amount sign gives the direction (call 1); the credit kinds fit the direction.
  2. Each amount is a whole number of paise above zero and is at most that credit's outstanding amount.
  3. The credits add up to the line amount **exactly** (Q1 refused if short; Q2 means a part refund of one credit is fine as long as the sum equals the line).
  4. All credits: same party, same business, business in the line's company (call 2).
- Posting, per credit, through the existing door with `moneyAccount: line.accountCode`, dated `line.txnDate`: CREDIT_NOTE gives `recordCreditNoteRefund`; PURCHASE_RETURN gives `recordSupplierRefund`; OPENING_CUSTOMER_CREDIT gives `refundOpeningCustomerCredit`; OPENING_SUPPLIER_CREDIT gives `receiveOpeningSupplierCredit`. Refund ids come from `randomUUID()` in the route (a repository-level test passes its own). Each refund's bank journal line is found with `bankJournalLineId(db, entryId, line.accountCode)` and linked with `insertLink(..., "CUSTOMER_REFUND" | "SUPPLIER_REFUND", refundId, true, creditKind)`. Line status MATCHED, business set from the credits, audit `BANK_LINE_REFUNDED`.
- Route: `POST /bank-feed/lines/:id/refund` body `{ credits: [{ creditKind, id, amountPaise }], paymentMode?, confirmBackdatedMonth?, confirmBeforeOpening?, confirmNotDuplicate?, confirm? }`.

- [ ] **Step 1: Tests (the hand figures):**
  - `case A`: Dr Customer Credits 300 / Cr HDFC 300, dated the line date; link CUSTOMER_REFUND with `credit_kind` CREDIT_NOTE and `document_id` = the refund id; line MATCHED; CN-001 outstanding 0; Ramesh's statement ends 0.
  - `case B`: Dr HDFC 500 / Cr Supplier Credits 500; link SUPPLIER_REFUND.
  - `case C`: two credits, two entries, two links, HDFC 500 out; `case D`: part refund 200, CN left 100.
  - `too big` (Q1): OUT 500 with credits adding to 300 is refused; **no** journal entry, no refund row, no link, no audit row, line still FOR_REVIEW (count rows before and after).
  - `wrong direction`: an IN line with a customer credit, and an OUT line with a supplier credit, refused. `two parties`, `two businesses`, `another company's credit`: refused.
  - `refund before the note`: line dated 9 Dec, CN dated 10 Dec: refused with the door's message. `opening credit, line on or before the opening date`: refused.
  - `preview`: `confirm` absent returns `willPost` with the entries and nothing persists. `back-dated month`: needs one `confirmBackdatedMonth`; the preview says so. FY lock refuses.
  - `second action on a resolved line` (guard 1): marking a MATCHED line again is refused.
  - `two lines, one credit` (guard 4): two OUT ₹300 lines against CN-001 ₹300; the first posts, the second is refused and stays FOR_REVIEW.
  - `unlinked note and CASH-sale note` (slice 3 / slice 2): both refundable from a line.
  - `reconciliation in progress` (DEF-8 for free): a refund made while a reconciliation of HDFC is in progress arrives ticked.
  - `cash basis` (Case G).
  - API: 200 with `confirm: false` preview; 200 confirmed; 400 shapes; 404 unknown line.
- [ ] **Step 2: Run, confirm FAIL. Step 3: Implement. Step 4: Run the new files plus `review-queue.test.ts` and `def8-reconciliation-autotick.test.ts` (must stay green unchanged); `tsc` 0.**

### Task 4: Undo cancels the refund; cancel guard

**Files:** `src/banking/review-queue.ts` (`undoLine`: two new branches); test `src/banking/a4-bank-line-refund-undo.test.ts` (and one case added in the routes test file of Task 3).

**Interfaces:**
- In `undoLine`'s loop over posted links: `CUSTOMER_REFUND` and `SUPPLIER_REFUND` call the cancel door chosen by `credit_kind`: CREDIT_NOTE gives `cancelCreditNoteRefund`; PURCHASE_RETURN gives `cancelSupplierRefund`; OPENING_CUSTOMER_CREDIT gives `cancelOpeningCustomerCreditRefund`; OPENING_SUPPLIER_CREDIT gives `cancelOpeningSupplierCreditReceipt`. An unknown or null `credit_kind` on a refund link throws a plain error (never silently skips). The existing order stays: unlink first, then cancel, so `assertNotOnBankLine` passes; a reason is required because the link is posted by the feed; a preview needs `confirm`.
- The reversal is dated the undo day (Q6). The note is not touched.

- [ ] **Step 1: Tests:**
  - `case A undo`: reversal Dr HDFC 300 / Cr Customer Credits 300 dated the undo day; refund row has `cancelled_on` and the reversal id; CN-001 outstanding 300; line FOR_REVIEW; links gone; audit has `BANK_LINE_UNDONE` and `credit_note.refund_cancelled`; the statement shows no refund row and ends 300 Cr.
  - `case B undo`, `case C undo` (both refunds cancelled in one undo, one reason), and an undo of each of the four credit kinds.
  - `cancel guard` (TST-R12-5 mirror): cancelling a bank-line refund through its own cancel door is refused with the "Undo that line in the bank review queue instead" message, for each of the four doors. After the undo, **cancelling again is refused as already cancelled** and the note can then be cancelled (cancel order).
  - `undo without a reason` refused; `undo preview` rolls back.
  - `reconciliation`: a link ticked in an in-progress reconciliation is unticked and the undo works; a FINISHED reconciliation refuses the undo with the existing message.
  - `undo of an EXISTING refund link` only unlinks (Case F).
  - `FY lock on the undo day` refuses.
- [ ] **Step 2: Run, confirm FAIL. Step 3: Implement. Step 4: Run these plus `cancel-guard.test.ts` and the Task 3 files; `tsc` 0.**

### Task 5: No note yet: create the note and the refund from the line (needs slice 3 Task 3 or 4)

**Files:** `src/banking/review-queue.ts` (new `refundLineWithNewNote`), `src/api/review-queue-routes.ts` (one POST route); tests `src/banking/a4-bank-line-new-note.test.ts`, route cases in `src/api/a4-bank-line-refund-routes.test.ts`.

**Interfaces:**
- `refundLineWithNewNote(ctx, id, input: { partyId: string; noteDate?: string; reason: string; lines: <the note line input of slice 3>; invoiceId?: string; billId?: string; expenseId?: string; gstNoteNumber?: string; paymentMode?; confirmBackdatedMonth?; confirmBeforeOpening?; confirm?: boolean }): ReviewResult`.
- Inside the one queue transaction: save the note as a draft, finalize it, then refund its **whole** refundable amount from the line (same as slice 2's counter action), then link and set the status exactly like Task 3. The note's amount after tax and after any offset against a linked open invoice must **equal the line amount**; otherwise the whole step is refused (Q4) and nothing is saved (no draft note, no entry, no audit row).
- The note date defaults to the line date; an earlier date is allowed; a later date is refused.
- Audit `BANK_LINE_REFUNDED` with `noteCreated: true` and the note id; the note doors write their own events.
- Route: `POST /bank-feed/lines/:id/refund-with-note`; the server makes the note id and the refund id with `randomUUID()`.

- [ ] **Step 1: Tests:** `case E` customer (Dr Sales 120 / Cr Customer Credits 120, Dr Customer Credits 120 / Cr HDFC 120, net Sales / HDFC 120, Customer Credits 0) and the supplier mirror (IN 80); `all or nothing` (a line of 120 and a note of 100: refused; row counts unchanged for credit notes, entries, links, audit); `a note linked to an open credit invoice` (the note first offsets what is owed; the refund is only the excess; a line larger than that is refused); `control account refused` (slice 3 rule shows through); `undo` cancels the refund only, the new note stays with its credit open; `back-dated` one confirm covers note and refund; `note date later than the line` refused.
- [ ] **Step 2: Run, confirm FAIL. Step 3: Implement. Step 4: Run, `tsc` 0.**

### Task 6: A refund already recorded by hand is linked, not posted again

**Files:** `src/banking/review-queue.ts` (a check at the top of `refundLine` and `refundLineWithNewNote`; `findMatches` unchanged); test `src/banking/a4-no-double-post.test.ts`.

**Rule (Q3):** before posting, look at `candidateJournalLines(db, line, true)` (same account, same signed amount, within the window, not linked, not reversed, not in a finished reconciliation) and keep those whose entry id starts with `je-refund-`, `je-supplier-refund-`, `je-opening-credit-refund-` or `je-opening-credit-receipt-`. If any exists and `confirmNotDuplicate` is not true: refuse with the plain message naming the refund's date and amount and telling the user to link it instead ("matches a posted entry").

- [ ] **Step 1: Tests:** `case F` (the hand refund is in `findMatches().postedLines`; linking it as EXISTING posts nothing and leaves one entry; Customer Credits 0; HDFC counted once); `refuse the double` (refund-from-line refused while that hand refund exists; **no** new entry); `confirmNotDuplicate` allows it only when the credit still has money left (a second ₹300 on a CN with nothing left is refused by the cap); `different amount or older than the window` does not trigger the guard; `already linked to another line` does not trigger it; `existing refund linked once` (a second line cannot link the same journal line: existing message); `a payment of the same amount is not mistaken for a refund` (only the four refund entry prefixes count).
- [ ] **Step 2: Run, confirm FAIL. Step 3: Implement. Step 4: Run, `tsc` 0.**

### Task 7: Full gate, acceptance harness, hand-check

**Files:** `acceptance/bank.run.ts` or `acceptance/batchA.run.ts` (add record-only runs for TST-A4-1, TST-C5, the undo half of TST-C6; no expected figures in the harness); scratch hand-check script (not committed).

- [ ] **Step 1:** Run the three gates. List every failing expectation (file:line, old figure to new figure, rule). The worker changes nothing; the orchestrator updates version pins. **STOP** and report to Dhruv if an October / "must never move" / hand-accepted figure moves.
- [ ] **Step 2:** Add the three card runs. Run the harness for batchA and bank only; the run writes down what the app answered.
- [ ] **Step 3: Hand-check script** (scratch `vite-node`, fixed `today`, no `test-clock` import). It prints Cases A to F with entries, Dr = Cr totals, bank and Customer / Supplier Credits balances, statement rows, the link rows and the audit actions, each with MATCH / MISMATCH against the figures in this plan.
- [ ] **Step 4:** Update the hand-check list for Dhruv: after Task 3 (Cases A to D, posting), after Task 6 (all cases, never posted twice).

## Checkpoints and commits

- Two acceptance points for Dhruv: **after Task 4** (link, post, undo: Cases A to D and the TST-A4-1 and TST-C6 figures) and **after Task 7** (create-note path, never-twice guard, harness runs).
- Commits (each announced first, hard rule 4; push only on a separate yes): migration and types (T1); credit listing (T2); link-and-refund (T3); undo (T4); create note and refund (T5); duplicate guard (T6); harness runs (T7); this plan. Work stays on the current branch.

## UNVERIFIED (could not be confirmed in code; the worker checks each first)

1. **Slice 3 is not built.** Every dependency in "Builds AFTER slice 3" comes from its plan, not code: the new `credit_notes` / `purchase_returns` party columns, the refund doors reading the note instead of `getInvoice(note.invoiceId)`, and the exact input shape for note lines (Task 5 refers to it by name only).
2. **Line numbers in `repository.ts` are as read on 4 Dec** and shift while other workers edit it. Function names are the reference. Today every one of the four refund doors and all four cancel doors call `getInvoice` / `getPurchaseBill` for business and fair (read directly for `recordCreditNoteRefund`, `recordSupplierRefund`, `cancelCreditNoteRefund`).
3. **`cancelSupplierRefund` and `cancelOpeningSupplierCreditReceipt` bodies** were located (the guard `assertNotOnBankLine` is at ~7356 and ~9876) but not read in full; the "reason", "today" and period-lock behaviour is assumed to mirror `cancelCreditNoteRefund`.
4. **Whether the opening-credit refund doors accept a `confirmBeforeOpening` flag.** They do not (they refuse a date on or before the opening date instead); the route must not pass it to them.
5. **Reconciliation and the reversal pair.** How a finished reconciliation treats a refund and its undo-day reversal when the statement is reconciled after an undo was not traced (reconciliation.ts read only at `tickStatementLinks`).
6. **`statement-lines.ts` consumers outside `src/banking/`** (frontend code, exports, reports) that switch on `linkKind` were searched under `src/` only; none found, but `book-buddha/` UI code and the acceptance harness were not searched for a `linkKind` switch.
7. **Bank rules (12g)** `LineSuggestion` was not read, so whether a rule could today pre-fill a conflicting action on an OUT line is not confirmed (it is believed to propose accounts only).
8. **Entry business on opening-credit refunds** satisfies the `candidateJournalLines` join to `businesses` (they are inserted with the credit's business id), but no test was run to prove an opening-credit refund appears in "matches a posted entry".
9. **Acceptance card status flags** (`r:"f"` in the workbook, `cards.json`) are maintained by the orchestrator; whether the harness flips them automatically was not checked.
10. **Baseline test count** after slice 3 and BF-3 / BF-5 is unknown until they land.
