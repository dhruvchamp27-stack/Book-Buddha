# A2 + A3 — Refunds, credit / debit notes and discounts: design

*Book Buddha · 1 Dec 2026 · status: **APPROVED by Dhruv, 1 Dec 2026 ("Consider approved and go ahead")** · rulings: decisions.md S25-2, S26-1, S26-2,
S26-3, S26-4. Backend only (no UI — owner's standing rule). Branch `autonomous/book-buddha-finish`.*

---

## 1. Why

Dhruv reviewed Batch A (his review, S25–S26) and compared it with QuickBooks Online. He wants refunds and
discounts to work the way an accountant expects, and the way QBO and Tally do:

- **A note never means money moved.** A credit note (customer) or debit note (supplier) changes what is owed.
  Money changing hands is always its own document: a receipt, a payment or a **refund**.
- **The party's statement tells the whole story.** Note and refund are separate rows; one running balance that
  may go below zero while the party is in credit.
- **Discounts are notes, the QBO way.** A short payment is just a part payment; the discount is a credit note
  (customer) or debit note (supplier) with a "Discount" line.
- **Refunds come in from the bank feed.** A bank line can be marked "Customer refund" / "Supplier refund" and
  linked to a note (or the note created there and then), never posted twice.

Success = his hand-worked figures (section 9) come out of the app, and every accepted figure that moves is
re-agreed by him first.

## 2. Goals, non-goals, anti-goals

**Goals**
1. Refunds of every kind can be **cancelled** (with reversal), and that is what undoing a bank refund match does.
2. Customer and supplier statements move to **one running balance** (S26-1, option a).
3. A note on a **paid-at-once** sale or bill goes to Customer / Supplier Credits; the refund is separate. A
   **counter action** "Return and refund now" makes both in one step.
4. Notes are raised **against the customer / supplier**; linking an invoice / bill is optional. A note line is an
   **item line** (a return) or an **account line** (Discount, or another account the user picks).
5. GST on each note line: **default "no GST change"**, or a GST rate for a true GST credit / debit note.
6. Supplier side renamed **Debit note**, numbered **DN-001/25-26**.
7. Supplier note credit can be **used on a later bill / expense** (customer side already can), and every use of
   credit can be **undone**.
8. The built settlement-discount option on receipts / payments (FIX-3b) is **removed**.
9. Bank feed: OUT line → **Customer refund**; IN line → **Supplier refund**.

**Non-goals**
- Screens (frontend comes later; Testing.md "Frontend accounting corners" lists what to test then).
- Cancel reasons on notes (RC-6, deferred by him). Journal entries by hand (parked).
- Automatic early-payment-discount terms ("2/10 net 30").

**Anti-goals (a failure even if it "works")**
- Any path where one refund posts twice (manual + bank, or two bank lines).
- A statement whose closing balance disagrees with Receivables less Customer Credits (or Payables less
  Supplier Credits) for that party.
- An accepted figure (October e2e, Testing.md "must never move") changing without his explicit OK.
- Breaking the fixed parts: automatic double entry, tamper-evident audit log, cancel-with-reversal.

## 3. How it works today (verified, file:line in `book-buddha/src`)

| Area | Today |
|---|---|
| Credit note | `credit_notes.invoice_id` NOT NULL (`database/schema.ts:85`); lines = item or free text, no account (`schema.ts:83-99`). Business, fair, tax type all come from the invoice. Numbered `CN-` via `nextBusinessNumber`, joined through the invoice (`database/repository.ts:2605-2616`). |
| Note posting | `finalizeCreditNote` (`repository.ts:2885`): Dr Sales + GST; Cr the invoice's open balance, rest to CUSTOMER_CREDITS (`:2924-2932`). **A CASH invoice is never split: the note credits Cash/Bank itself** (`:2924-2926`, `invoiceSettlementAccount :2573`). |
| Purchase return | `purchase_returns.bill_id` NOT NULL (`database/purchase-returns-schema.ts:28`); bills only, never expenses. Posting mirror: Dr Payables (or Cash/Bank on a CASH bill) / Supplier Credits (`repository.ts:6721-6729`). Numbered `PR-`. |
| Refunds | 4 kinds: credit-note refund (`:3042`), supplier refund on a return (`:6857`), opening customer credit refund (`:8905`), opening supplier credit receipt (`:9489`). **None can be cancelled.** A note / return with a refund cannot be cancelled (`:3278`, `:6774`). |
| Using credit | `applyCreditNote` (`:3122`) Dr Customer Credits / Cr Receivables, cross-fair via INTER_FAIR_CLEARING; **no undo**. Supplier return credit **cannot be used on a bill** (only refunded). Opening credits can be used and undone (`:8991/9094`, `:9311/9414`). |
| Statements | Customer (`database/reports-customers.ts:105-230`): CREDIT_NOTE row = receivable part only; Customer Credits part and refunds are **not rows**; CREDIT_APPLIED lowers the balance; credit shown beside (`unappliedCreditPaise`). This is **option (b)**. Supplier (`repository.ts:7604-7684`): same shape. **Opening-credit rows already follow option (a)** (OPENING_CREDIT −, REFUND +, USED + paired with APPLIED − under the invoice). CASH invoices are not on the statement at all (`open-items.ts:116`). |
| Bank match | `matchDocuments` (`banking/review-queue.ts:610`): IN → invoices, OUT → bills only. `link_kind` CHECK = VOUCHER, PAYMENT, SUPPLIER_PAYMENT, INTERNAL_TRANSFER, EXISTING (`banking/statement-lines-schema.ts:60`). An already-posted refund can be linked as EXISTING. |
| FIX-3b discount | `recordPayment` / `recordSupplierPayment` options `remainder` / `settlementDiscountPaise` (`:3697-3761`, `:7479-7550`); cash-basis walk (`:4367-4370`, `:4403-4417`, `:4696`); settled amounts (`:5689`, `open-items.ts:101`); statements; API zod (`api/server.ts:288, 311`). No UI, no import column. Accounts DISCOUNT_ALLOWED (expense, v37) and PURCHASE_DISCOUNT ("Discount Received"). |
| Migrations | v41 latest; ordered array `database/migrations.ts:66`; only the orchestrator registers migrations. |

## 4. Approaches considered

| Approach | Trade-off | Verdict |
|---|---|---|
| **A. Extend the existing note / return documents** (link optional, party + business + fair + tax type on the note, item or account lines) | One document per side, one numbering series, every report already reads these tables. Needs table-rebuild migrations and careful work in heavily-tested code. | **Chosen** (orchestrator's call, S26-4). |
| B. Keep returns as they are; add a separate "adjustment note" for discounts / party-level credit | Less risk to return code, but the user meets two kinds of credit note — breaks his ruling S26-2 (3) "one note, the user picks what each line is". | Rejected. |
| C. Discount stays on the receipt (FIX-3b), notes only for returns | Already built; but he ruled the QBO way (S26-2 (1)) and two rows on the statement. | Rejected by his ruling. |

## 5. Decided by Dhruv (as he decided them)

| # | Ruling | Ref |
|---|---|---|
| 1 | Bank line → "Customer refund" / "Supplier refund"; link an existing note or create note + refund in the same flow; never posted twice | S25-2 (1) |
| 2 | A note never implies money moved; a refund / receipt is its own document, also on paid-at-once documents | S25-2 (2) |
| 3 | Note and refund are separate rows on the party statement (not the bank) | S25-2 (3) |
| 4 | One running balance; may go below zero; refund row brings it back | S26-1 |
| 5 | Discount = credit note (customer) / debit note (supplier) for the gap; a short receipt is a part payment | S26-2 (1), S26-3 |
| 6 | Note raised against the party; invoice / bill link optional | S26-2 (2) |
| 7 | User picks what each note line is; the account follows | S26-2 (3) |
| 8 | Receipt and note = two rows; each cancelled on its own | S26-2 (4)(5) |
| 9 | GST per note line, default "no GST change"; a rate only for a true GST note | S26-3 (D5) |
| 10 | Counter return on a cash sale: ONE action makes note + refund | S26-4 Q1 |
| 11 | Supplier document = **Debit note, DN-001/25-26** | S26-4 Q2 |
| 12 | Accepted figures may be re-done with the same end figures (October event 17; bill-discount 980 + 20 row) | S26-4 Q3 |
| 13 | Four slices, in the order of section 8 | S26-4 Q4 |
| 14 | One CN- / DN- series for GST and no-GST notes, plus an optional GST note number field | S26-5 |
| — | Standing rules that still hold: the user always picks the refund money account, no suggestion (S21-2); back-dating confirm on every dated entry + FY lock (G, S21-3); everything audited (R6); a cancelled payment has no statement row (S13-1); fair invoices go to the host customer | earlier |

## 6. The design

### 6.1 Notes (credit note and debit note)

**Header**
- `customer_id` / `supplier_id` — **required**.
- `business_id` — **required** (numbering is per business; today it is read through the invoice / bill).
- `fair_id` — optional (defaults from the linked document).
- `invoice_id` / `bill_id` — **optional** (today NOT NULL → table rebuild). A debit note may also link an
  **expense** (`expense_id`), at most one link.
- `tax_type` (NONE / CGST_SGST / IGST) — defaults from the linked document; required when any line carries a
  GST rate on an unlinked note.
- Date, reason, number as today. A linked document must belong to the same party and business.

**Lines** — each line is one of:
- **Item line (a return)** — as today: item, quantity, price, GST rate; stock goes back at the document's lot
  cost; quantity capped by what was sold / bought less already returned. **Needs a linked invoice / bill.**
- **Account line** — description, amount, **account** (the user picks; offered: Discount Allowed on a credit
  note, Discount Received on a debit note, plus other income / expense accounts — never a control account
  such as Receivables, Payables, Cash, Bank, Customer / Supplier Credits, GST), and **GST**: "no change"
  (default — no GST posted) or a rate.

An unlinked note therefore carries **account lines only**.

**Caps** — a linked note: as today, everything credited on that document (item + account lines, all notes)
cannot exceed what it charged before tax. An unlinked note: amounts positive, no document cap.

**Posting at finalise (customer side; supplier side mirrors)**
- Dr Sales (item lines) / Dr the picked account (account lines) / Dr Output GST (lines with a rate) / round-off.
- Cr: **linked to a RECEIVABLES invoice** → the invoice's open balance first (as today), the rest to
  **Customer Credits**. **Linked to a CASH invoice, or unlinked** → all to **Customer Credits** (this replaces
  "the note credits Cash/Bank", S25-2 (2)).
- Stock back for item lines, as today.

**Numbering** — `CN-001/25-26` as today, now read by the note's own `business_id`. Supplier side: prefix
**DN** instead of PR. Imported numbers are kept as given (S17-4). **One series** for GST and no-GST notes
(S26-5). Each note also has an optional free-text **GST note number** — the number written on a GST credit /
debit note document (e.g. the supplier's own credit note number) — shown, searchable, in import / export, and
never used by the app's own numbering.

**Cancel** — as today (reversal; latest note on the document first), and still refused while any refund or
use of its credit is live ("cancel the refund / undo the use first").

### 6.2 Refunds

- The four refund kinds stay. New **cancel** for each: a reversal entry dated the cancel day (back-dating
  confirm + FY lock as for any entry), the row kept with `cancelled_at`; the note's credit is open again.
- A cancelled refund has **no statement row** (same rule as a cancelled payment, S13-1).
- **Counter action "Return and refund now"** (customer: cash sale; supplier: paid-at-once bill): one call, one
  transaction, makes the finalised note **and** the refund, same date; the user picks the money account (S21-2).
  Two documents, two rows; each can later be cancelled on its own (refund first).

### 6.3 Using credit

- Customer: `applyCreditNote` stays, gains **undo** (reversal, like `unapplyOpeningCustomerCredit`).
- Supplier: new **use of debit-note credit on a bill or expense** of the same supplier and business
  (Dr Payables / Cr Supplier Credits, cross-fair through INTER_FAIR_CLEARING as the customer side does), plus undo.

### 6.4 Statements — option (a)

Copy the opening-credit pattern already in the code.

| Row | Customer statement | Supplier statement |
|---|---|---|
| Invoice / bill / expense on credit | + total | + total (we owe) |
| Receipt / payment | − cash amount (no discount any more) | − cash amount |
| **Note** | − **full note amount** (linked or not, incl. the Customer Credits part) | − full debit note amount |
| **Refund** | + amount (we paid the money back) | + amount (they paid us back) |
| Credit used on a document | two rows netting to nil: CREDIT_USED + under the note, CREDIT_APPLIED − under the invoice | same |
| Cancelled note | two rows netting to nil (as today) | same |
| Cancelled refund / receipt | no row | no row |

- **Closing balance = Receivables less Customer Credits for that customer** (supplier: Payables less Supplier
  Credits); it may be negative. `unappliedCreditPaise` stays as information.
- A cash sale is still not a statement row; a return on it shows as note (−) and refund (+), netting to nil when
  done at the counter. *(Orchestrator's call — see 7.)*

### 6.5 Bank feed

- New link kinds **CUSTOMER_REFUND** (OUT line) and **SUPPLIER_REFUND** (IN line) — rebuild of the
  `bank_statement_line_links` CHECK.
- On the line: pick the party → the app lists that party's open credit (notes with credit left, opening credits)
  → **link one** (the refund is posted from the line, dated the line date, money account = that bank account)
  or **create a note + refund** in the same step (account lines, optional link to a document).
- Amount must equal the line and not exceed the credit left. An already-recorded refund is not re-posted: it is
  offered as an EXISTING candidate first (today's `matchPostedLines`), so it cannot post twice.
- **Undo** the line → **cancels the refund** (6.2); the note stays.

### 6.6 FIX-3b removed

- `remainder` / `settlementDiscountPaise` leave `recordPayment`, `recordSupplierPayment`, the API schemas and
  responses; the cash-basis, settled-amount and statement code that read the discount off a payment goes.
- DISCOUNT_ALLOWED and PURCHASE_DISCOUNT accounts **stay** (account lines use them).
- Its tests (`fix3b-settlement-discount.test.ts`, `migration-v37-discount-allowed.test.ts` parts, the
  `bill-discount.test.ts` "S17-7 Q2" block) are replaced by note-based ones. **Deleting a test file is asked
  for at build time** (hard rule 2).

### 6.7 Everything else touched

- Cash basis (7d/8c): a note's account lines are recognised like its Customer / Supplier Credits part today —
  when the credit is used or refunded (`repository.ts:4438-4449` pattern); a linked note offsetting an open
  invoice as today. *(Orchestrator's call.)*
- Cash flow (R13): a refund is a customer / supplier cash flow; a note never is.
- Import / export (`import-export/import-documents.ts`, `exports.ts`): optional link column, party, business,
  line account and GST choice; DN prefix.
- Audit log: every new action (refund cancel, credit-use undo, counter action, bank refund link / undo).
- Pre-opening (S21-3): an unlinked note is "before opening" by its own date.

## 7. Calls made by the orchestrator (Dhruv may overrule any)

1. Extend the existing documents (approach A), table-rebuild migrations.
2. Item (return) lines need a linked document; an unlinked note is account lines only.
3. A debit note may link an expense; control accounts are never offered on an account line.
4. Linked-note cap covers item + account lines; unlinked notes have no document cap.
5. Internal names stay (`purchase_returns`, `/purchase-returns` routes); only the label "Debit note" and the
   DN prefix change. A `/debit-notes` alias may be added.
6. A cancelled refund has no statement row (follows S13-1).
7. A cash-sale return shows on the host / customer statement as note − and refund + (nets to nil).
8. Cash-basis recognition of account lines follows the existing Customer / Supplier Credits pattern.

## 8. Slices (his order, S26-4 Q4) — each: mini-plan → build → test → his hand-check → accept

| Slice | Contents | Migration(s) |
|---|---|---|
| **1. Refund cancel + statement (a)** | Cancel for the 4 refund kinds; undo `applyCreditNote`; statements to option (a) both sides | probably none (columns `cancelled_at`) or one small |
| **2. Paid-at-once notes** | CASH invoice / bill note → Customer / Supplier Credits; counter action "Return and refund now"; October event 17 re-done | none expected |
| **3. Party-level notes + discounts** | Optional link, party / business / fair / tax type on the note, account lines + GST choice, DN prefix, optional GST note number, supplier credit use on bill / expense + undo, FIX-3b removed, import / export | table rebuilds: credit_notes, purchase_returns (+ lines) |
| **4. Bank-line refunds** | CUSTOMER_REFUND / SUPPLIER_REFUND link kinds, link or create, undo = cancel refund | rebuild of bank_statement_line_links CHECK |

## 9. Hand-check figures (GST left out unless stated)

| Slice | Case | Expected |
|---|---|---|
| 1 | Ramesh: INV 1,000 (1 Dec) · receipt 1,000 (5 Dec) · CN-001 300 (10 Dec) · refund 300 bank (12 Dec) | Statement 1,000 / 0 / **300 Cr** / 0. Entries: CN Dr Sales 300 / Cr Customer Credits 300; refund Dr Customer Credits 300 / Cr Bank 300 |
| 1 | Cancel that refund | Reversal Dr Bank 300 / Cr Customer Credits 300; statement ends 300 Cr; CN-001 refundable 300 again |
| 1 | Use CN-001's 300 on INV-002 1,000 instead | Statement rows +300 / −300 (net nil); balance = 1,000 − 300 = 700; Receivables 700 |
| 1 | Supplier: bill 2,000 paid · return 500 · refund 500 received | Supplier statement 2,000 / 0 / **500 Dr (owes us)** / 0 |
| 2 | Cash sale INV 1,000 · "Return and refund now" 300 cash | Note Dr Sales 300 / Cr Customer Credits 300; refund Dr Customer Credits 300 / Cr Cash 300. Cash 700, Sales 700, Customer Credits 0 |
| 2 | October event 17 (CN-001 on INV-002, 5 × 200, cash) | Same end figures as accepted (cash, P&L, cash flow "customers out 6,000"); the e2e gains the refund step |
| 3 | INV 1,000 · receipt 980 · CN "Discount" 20 linked, GST no change | Receipt Dr Bank 980 / Cr Receivables 980; CN Dr Discount Allowed 20 / Cr Receivables 20; owed nil; statement 1,000 / 20 / 0 |
| 3 | Same CN unlinked, then used on the INV | CN Dr Discount Allowed 20 / Cr Customer Credits 20; use Dr Customer Credits 20 / Cr Receivables 20 |
| 3 | CN "Discount" 100 @ 18% CGST+SGST, linked | Dr Discount Allowed 100, Dr Output CGST 9, Dr Output SGST 9 / Cr Receivables 118 |
| 3 | Bill 1,000 · pay 980 · **DN-001/25-26** "Discount" 20 linked (replaces the Testing.md 980 + 20 row) | Dr Payables 20 / Cr Discount Received 20 → Payables 0, Discount Received 20 (same end figures) |
| 4 | Bank OUT 300 → "Customer refund", Ramesh, link CN-001 | Dr Customer Credits 300 / Cr HDFC 300; link CUSTOMER_REFUND; undo → refund cancelled, CN-001 300 open |

## 10. Builder-check answers (a fresh reviewer read this doc cold, 1 Dec)

| Reviewer's question | Answer | Whose |
|---|---|---|
| Real books to convert? | **No real database exists (S11-16).** No data conversion; test fixtures are rebuilt. FIX-3b stored no columns (the discount is read off journal lines), so nothing to drop. Table rebuilds copy whatever rows exist mechanically. | answered |
| Walk-in cash sales with no customer? | Cannot happen: `invoices.customer_id` and `purchase_bills.supplier_id` are NOT NULL; a walk-in sale sits on the host customer with a buyer name. The counter action takes the invoice's customer. | answered |
| GST reports for no-GST notes? | The app has no GSTR return report yet; "GST on sales" reads Output GST lines only, so a "no GST change" line never touches it; only rated lines reduce GST. | answered |
| Unlinked note: fair, tax type? | Fair: optional, the user may pick one; with none, using its credit on a fair's invoice splits through INTER_FAIR_CLEARING (as opening credits already do). Tax type: the user picks; required when any line on an unlinked note has a rate. | orchestrator's call |
| DN numbering vs old PR rows? | DN starts at DN-001 per business per financial year; PR-numbered rows (old or imported) keep their numbers and do not feed the DN counter. CN unchanged. | orchestrator's call |
| Debit-note credit on an expense? | Only on an expense with a supplier, taken on credit (PAYABLES) — those already have a payable balance and supplier payments. | orchestrator's call |
| Cash basis for GST on a rated note line? | Same timing as the line's own income / expense (at once when it offsets an open invoice / bill; else when the credit is used or refunded). October cash-basis figures must not move. | orchestrator's call |
| One CN / DN series for GST and no-GST notes? | **One series** for both, plus an optional **GST note number** field (S26-5, see 6.1). | his |

## 11. Left to the builder (decide and say so in the mini-plan)

- Exact table-rebuild mechanics (copy data, keep ids / triggers / indexes; frozen-list rule in
  `chart-accounts-schema.ts` applies).
- Column names, route shapes, error wording (plain 400 messages, never 500 — S25-1 D1).
- How the cash-basis walk is restructured, provided the October cash-basis figures do not move.
- Test file layout; every slice proves its hand-check figures above and keeps the three gates green.
