# Acceptance review — Book Buddha (3 Dec 2026)

*Run and reviewed by Claude as senior accountant + senior developer (rulings S31-1, S31-2). Replaces the S30 HTML page
as the place to read results. App: branch `autonomous/book-buddha-finish`, migration v42, real backend (HTTP routes on a
fresh in-memory book per card).*

## Bottom line

| | Cards |
|---|---|
| Cards in the workbook | **125** |
| Run on the real backend | **89** (88 runnable + the engine side of TST-C12) |
| **PASS** — figures and journals right, sheet agrees | **83** (of which 10 not fully exercised — list below) |
| **FAIL** — differs from the sheet (I-4, R12-1, Q16-2) | **3** (2 minor, 1 wording) |
| **FAIL** — sheet agrees, but I found a defect beyond it (OCT-1, OC4) | **2** (1 medium, 1 minor) |
| **Ruled by you** — S21-6 (S31-3, 3 Dec: keep the app; card corrected) | **1** → now PASS |
| Not run — needs the new screens (15) or a fix not built yet (21) | **36** |

**The books are right apart from one paise-sized gap (F4, 10 paise left in Supplier Credits).** I re-footed all of these: every journal of every card (346 entries)
has debits = credits, every statement and register running balance adds up, the October Trial Balance balances at
**Rs 1,23,860** both sides (screen, PDF, Excel, CSV, and after a backup is restored), the Balance Sheet balances
(**Rs 1,02,110** = liabilities Rs 360 + equity Rs 1,01,750), P&L net **Rs 13,850** = the Balance Sheet profit line,
Receivables Rs 5,000 = the two customer statements, Inventory Rs 15,550 = the stock valuation (Rs 1,250 + Rs 14,300),
and the HDFC reconciliation ties (84,066 − 18,000 + 5,900 = **71,966** = book). The 5 fails are a report showing the
wrong as-at stock, one report leaving out a credit, two small rounding/tick edge cases, and wording.

---

## FLAGS — only the cards that hit a difference or an error

### F1 · FAIL (medium; fix planned S31-5 → DEF-6) — Stock reports ignore the "as at" date · found in TST-OCT-1
- **What happened:** Inventory Valuation Detail asked "as at 1 Oct 2025" after October was entered returned **today's**
  layers (Novel A 92 at Rs 150 and 5 at Rs 100; Notebook 50 at Rs 25, bought 10 and 16 Oct), not the 1 Oct stock
  (Novel A 150 at Rs 100). Only the age column moves with the date.
- **Accountant view:** an as-at stock report must show stock as it stood on that date (QuickBooks' Inventory Valuation
  reports work that way). Today a past-date stock report cannot be trusted. **The ledger is right** — Inventory in the
  Trial Balance is correct at every date; only this report is wrong.
- **Developer view:** confirmed in code. `inventoryValuationDetail` (`book-buddha/src/database/reports-stock.ts:165`)
  reads the current layers (`stockItemsWithLayers`) and uses `asAtDate` only for `ageDays`. **Correction:** this is a
  documented limitation in the code (`reports-stock.ts:15-19`: "asAtDate only moves the date ages are measured from"),
  not an accident — but from an accountant's view it is still wrong, so it stays a FAIL. Planned as **DEF-6**. Fix: rebuild
  layers from movements dated on or before the as-at date. Small backend task for the backend plan. Not tested at a
  past date: the Inventory Valuation summary and Stock Ageing; check them with the same fix.

### F2 · FAIL (minor, known gap; fix ruled S31-4 → DEF-5) — Customer Balance Detail leaves out an unused credit-note credit · TST-OC4
- **What happened:** customer has Receivables Rs 5,000 and Customer Credits Rs 10,000 (opening credit Rs 5,000 + an
  unused credit note Rs 5,000). Statement and ledgers say the customer is **Rs 5,000 in credit**; Balance Detail shows
  **Rs 0** (it lists the opening credit and the invoice but not the note's credit). OC5 (opening credit only) is fine.
- **Accountant view:** a balance report must agree with the control accounts. QuickBooks lists an unapplied credit memo
  as a minus open line. Balance Detail should show **−Rs 5,000**.
- **Your ruling S31-4 (3 Dec): yes, add the minus line.** Planned as **DEF-5** in the backend plan (Part 3), built
  after DEF-3 and before slice 3. Card stays FAIL until built and re-run.

### F3 · RULED (S31-3): KEEP THE APP — Credit note / purchase return dated before the opening date · TST-S21-6
- **Sheet (S21-2):** refused — "date it after the opening date". **App (S21-3, later):** asks for both confirms
  (before-opening + past month), then posts — same as invoices and payments.
- **Accountant view:** the app is consistent with your later ruling S21-3 ("everything posts; on/before opening needs
  a confirm"), and that is how QuickBooks treats its closing date (warn, then allow). The figures it posts are right
  (invoice owes Rs 7,000 after two Rs 1,000 notes and a Rs 1,000 payment; statement Rs 17,000 including the Rs 10,000
  opening — I worked that myself).
- **Your ruling S31-3 (3 Dec): keep the app (confirm, then post); the card is corrected. No code change. → PASS.**

### F4 · FAIL (minor, paise; fix planned S31-5 → DEF-7) — Supplier bill with a negative round-off can't be fully returned · TST-I-4
- **What happened:** bill Rs 100.00 + Rs 0.20 with round-off −0.30 (payable Rs 99.90). Return the Rs 100 line first →
  Dr Payables 99.90 / Dr Supplier Credits 0.10 / Cr Expense 100 (right). The last Rs 0.20 line is then **refused for
  ever** ("worth less than the round-off… return the other lines together") — but they can't be returned together any
  more. 10 paise stays in Supplier Credits and the line can never go back.
- **Accountant view:** a fully returned bill should net to nil. The final return should post Dr Round off 0.30 /
  Cr Expense 0.20 / Cr Supplier Credits 0.10.
- **Also:** for a **positive** round-off the sheet says "refused", but the app accepts and nets to nil
  (Dr Payables 0.50 / Cr Expense 0.20 / Cr Round off 0.30). **The app is right there; the card is wrong.**
- **Developer view:** `book-buddha/src/database/repository.ts` ~line 7050 throws when `owedBackPaise < 0`. Let a
  completing return go negative into Supplier Credits instead. Tiny fix.

### F5 · FAIL (minor; fix planned S31-5 → DEF-8) — Bank-charges line posted during a reconciliation is not ticked · TST-R12-1
- **What happened:** difference −354, charges posted from the bank line (Dr Bank charges 300, Dr Input CGST 27,
  Dr Input SGST 27, Cr HDFC 354 — right), but the difference **stays −354 until you tick it by hand**. Sheet: "after
  posting −354 the difference is 0". After the tick: 0, finish accepted, report ties.
- **Accountant view:** an entry created *from* a statement line has cleared the bank by definition; it should come in
  ticked (QuickBooks shows bank-feed entries as cleared). **Recommend: auto-tick it.**

### F6 · FAIL (wording; examples added to DEF-2, S31-5) — Error messages a bookkeeper can't read · TST-Q16-2 (+ notes on 7 other cards)
- An **empty import file** answers `contentBase64: Too small…` (technical).
- Refusals quote **paise** — "Only 200000 paise is outstanding", "30000 paise already refunded", "100000 paise"
  (OC2, OC3, A2-8, DISC-3).
- Some name a record by its **internal id** (OC3, A2-2).
- Dates appear as **2026-03-15** in one warning and **15 March 2026** in the next (S21-4579, FY-1, C6-2).
- A bank-feed "Add" refusal calls it a **"payment voucher"** (G-3).
- All belong to **DEF-2 (plain error wording)** in the backend plan. No figure is affected.

---

## Smaller points — no figure wrong, for the build plans (not fails)

| # | Card | Point | My view |
|---|---|---|---|
| P1 | TST-FY-1 | Card says "cancel in a locked year: allowed, reversal dated today" but does not say *today is after the year end*. With today inside the locked year the cancel is refused; after the year end it posts. | App right; reword the card. |
| P2 | TST-FY-1 | Reopening a locked year with no reason is accepted (no reason in the audit). | Already planned as TST-AF-8. |
| P3 | TST-OCT-2, -9 | Trial Balance / CSV show account **codes** (BANK_HDFC_CURRENT, OPENING_BALANCE_EQUITY); rent sits in the generic EXPENSE account. | Frontend must show names; consider a Rent account. |
| P4 | TST-S21-4579 | On the same date the statement lists the INVOICE row before the OPENING row. Totals right. | Opening row should come first. |
| P5 | TST-H-1 | A purchase return's `valuePaise` is the **gross** value (Rs 200) while the posted amount is Rs 157.14 (after the bill discount). Books right; the code uses gross on purpose. | Screen must show the posted figure; add a net field to the API. |
| P6 | TST-OC7 | Two "credit left" figures (opening-credit list Rs 2,000 vs supplier total Rs 5,000) — both right, could confuse. | Label them clearly on screen. |
| P7 | TST-N4 | A cancel's `cancelledAt` stamp uses the real clock; the reversal is dated the app's "today". | Fine as an audit time-stamp. |
| P8 | TST-FY-2 | A *draft* expense can be saved in a locked year; only finalising is refused. | Fine — a draft posts nothing. |
| P9 | TST-R6-3 | Taking a backup writes no audit event. | Fold into TST-AF-13. |
| P10 | TST-C6-2 | A zero-cost stock lot is dated by the real clock (it posts no journal to date it by). | Fine by design; note for Stock Ageing. |
| P11 | TST-SD2 | A discounted receipt shows on the statement as one Rs 1,000 row (no cash/discount split). | Goes away with slice 3 (discount by credit note). |
| P12 | TST-S21-2 | Refund from SBI checked through the refund route; the bank-feed match leg was not driven. | Matching itself passes in TST-R12-4. |
| P13 | TST-MA-2 | Edit sending only "Cash" keeps the old mode NEFT and ref UTR1 (keep-on-edit rule, which the card tests — PASS). A cash receipt could then print "NEFT UTR1". | Planned S31-5 → DEF-9 (Cash clears mode and reference). |

---

## Passed, but not fully exercised (10) — what was NOT covered

| Card | Not covered | Why |
|---|---|---|
| TST-G-3 | Only 3 of the 30 entry points that ask the past-month question (transfer, voucher, bank-feed Add) + invoice in G-1 | The rest are covered by the unit tests named on the card, not re-run here |
| TST-C12 | Reuse of a cancelled invoice's number; the screen side | Screens not built; reuse not driven |
| TST-N2-2, TST-R6-3, TST-OCT-9 | Restore was done by calling the app's restore function, not a route | No restore route exists yet (MB-15) |
| TST-R6-1, TST-R6-2 | Tampering needed the append-only guards dropped first (the guards themselves blocked every edit — good) | Only way to simulate a tamperer |
| TST-OCT-9 | The attached PDF is a 77-byte stub: listed, not rendered | Same as the e2e script |
| TST-BC-3 | The on-screen duplicate warning | Screens not built; the data behind it passes |
| TST-R14-4 | The inactive-item import row used price 98 (card 99) so "nothing applied" is visible | Deliberate, noted on the card |
| TST-S21-2 | Bank-feed match of the refund | Matching passes in TST-R12-4 |

---

## Cards where you were asked for your own figure — I worked them first, then compared

| Card | My hand figure | App | Result |
|---|---|---|---|
| TST-F2-1 | Accrual: income 10,000 − cost 6,000 − freight 1,000 = **3,000**. Cash (50% collected, 50% paid): 5,000 − 3,000 − 500 = **1,500**. Owed: customer 5,900, supplier 3,540. | 3,000 / 1,500; 5,900; 3,540 | PASS |
| TST-A2-9 case 5 | Credit Rs 300 used on a credit invoice on 20 Dec: on cash basis the note's −300 and the +300 it settles fall on the same day → **nil** for 20 Dec; Dec cash 1,000, accrual 1,700. (Same as QuickBooks applying a credit memo.) | 0 on 20 Dec; 1,000 / 1,700 | PASS |
| TST-S21-6 part 3 | 10,000 − 1,000 − 1,000 − 1,000 = **7,000** owed; statement 10,000 opening + 7,000 = **17,000**. | 7,000 / 17,000 | PASS (ruled S31-3) |
| TST-I-1 | 5%: 300 → 15.00 (7.50 + 7.50). 18%: 693 + 86.29 = 779.29 → 140.27 (CGST 70.13 + SGST 70.14). 1,234.56 → **1,235**, round-off 0.44. | identical to the paisa | PASS |
| TST-I-6 | Discount 200 + freight 100 → 950 / 950; GST 47.50 + 171.00; 2,118.50 → **2,119**. | identical | PASS |
| TST-H-1 | (700 − 150) / 7 = 78.5714 → 6 at 78.57 + 1 at 78.58 = 550; return 2 = **157.14**; left 392.86. | identical | PASS |

---

## Brief — every card run, and its result

### Opening balances (12)

| Card | What was tested | What the app gave | Result |
|---|---|---|---|
| TST-OC1 | Customer in credit at opening, then refunded | -Rs 5,000 on 31 Mar, +Rs 3,000 on 10 Apr, closing -Rs 2,000; Not on the list | PASS |
| TST-OC2 | Supplier owes us at opening, received into Cash | -Rs 2,000 then +Rs 2,000 on 5 Apr, closing Rs 0; credit left Rs 0; Refused: "Pick the account the money was received into." | PASS |
| TST-OC3 | Use a customer's opening credit on a later invoice, then undo | Owes Rs 3,000. Rs 5,000 receipt refused; Rs 3,000 accepted; -5,000 / +8,000 / -5,000 / +5,000, closes Rs 3,000 | PASS |
| TST-OC4 | Undo of a credit use after a later credit note | Invoice owes Rs 5,000; Receivables ledger Dr Rs 5,000; Customer Credits ledger Cr Rs 10,000 (opening credit Rs 5,000 left + note Rs 5,000 … | FAIL — F2 |
| TST-OC5 | Customer Balance Detail shows an unused credit as a minus line | Invoice Rs 6,000; opening credit -Rs 3,000; subtotal Rs 3,000. Statement also closes Rs 3,000 | PASS |
| TST-OC6 | Use a supplier's opening credit on a later bill | Bill owes Rs 5,000; credit left Rs 2,000; Rs 5,500 refused ("Payment cannot exceed the outstanding balance."); Rs 5,000 accepted, bill off the list | PASS |
| TST-OC7 | Undo a supplier credit use; a return after the use | A reversal entry (Dr Supplier Credits 3,000 / Cr Payables 3,000); the use stays on file marked 'undone on 25 Apr'; Bill owes Rs 8,000; credit left … | PASS |
| TST-S21-4579 | Entry dated on or before the opening date asks first, then posts | Refused with that warning until BOTH the before-opening and the past-month confirms are given; then it posts. Same for invoice, payment, credit … | PASS |
| TST-F-2 | The opening date itself versus the day after | 31 Mar refused until confirmed; 1 Apr posted with no question; 31 Mar refused for both; 1 Apr accepted for both | PASS |
| TST-S21-9b | Import row dated on or before the opening date fails | 15 Mar and 31 Mar rows FAILED with "Move your opening date back first, then import it."; 5 Apr and 6 Apr rows posted; Ignored (the 5 Apr row … | PASS |
| TST-S21-6 | Credit note or purchase return dated before the opening date | NOT refused outright. Refused only until both confirms (before-opening + past-month) are given, then it posts; Same as the credit note: confirm, … | PASS (ruled S31-3) |
| TST-F-3 | Opening set saved after documents are already posted | "1 posted document is dated on or before 31 March 2026 and would be counted twice ... Confirm to save anyway." Saved after the confirm; All … | PASS |

### Reports and exports (12)

| Card | What was tested | What the app gave | Result |
|---|---|---|---|
| TST-S21-1 | Opening cash is not money received | April and March: opening cash Rs 50,000, no 'received from customers' line, net change Rs 0, ties to the ledger | PASS |
| TST-R13-1 | Cash Flow Statement, October 2025 | Rs 70,000; In Rs 42,860, out Rs 6,000, net Rs 36,860 | PASS |
| TST-R13-2 | Cash Flow with all three sections | Operating Rs 14,300; Investing -Rs 7,000; Financing Rs 75,000; Opening Rs 71,000; net change Rs 82,300; closing Rs 1,53,300; November opens Rs … | PASS |
| TST-R13-3 | Cancelled receipt, transfers and GST inside the document | A September receipt cancelled in October: September +Rs 5,000 stays, October -Rs 5,000. A receipt made and cancelled inside October shows Rs 5,000 … | PASS |
| TST-F2-1 | Cash-basis P&L against accrual (your own figures) | Rs 11,800 / Rs 5,900; GST Rs 1,800 / Rs 900 (cash: CGST Rs 450, SGST Rs 450); Income Rs 10,000 / Rs 5,000; cost of goods Rs 6,000 / Rs 3,000 (so … | PASS |
| TST-F2-2 | Cash-basis edge cases | Both bases: income Rs 10,000, expenses Rs 7,000, net profit Rs 3,000; Cash: income Rs 0, expenses Rs 1,000, net -Rs 1,000 | PASS |
| TST-F2-3 | Payment date in Indian time; stock recount stays out | Payment recorded at 00:30 IST on 1 Feb with no date: January Rs 0, February income Rs 5,000; Payment dated 31 Jan lands in January (income Rs 5,000) | PASS |
| TST-Q16-1 | .xlsx export and import | Same values in .xlsx and CSV (the .xlsx stores numbers, the CSV text, e.g. 1234.5 and 1234.50); 0099 kept; items-2026-01-01.xlsx; Exactly those; … | PASS |
| TST-Q16-2 | .xlsx files that must be refused | Both refusal messages word for word; no crash; but an EMPTY file answers "contentBase64: Too small…" | FAIL — F6 (wording) |
| TST-Q16-3 | PDF amounts, totals and layout | Rs 12,34,567.50 on Item Profitability and the P&L; -Rs 12.00; customer 'Shree ₹5 Store' prints as 'Shree Rs 5 Store'; Rs 2,469.00 | PASS |
| TST-Q16-4 | Hindi and Gujarati names in PDFs | 15 glyphs; Devanagari Noto embedded (font list on the card); kssa 1 glyph in both scripts; Devanagari Noto, Gujarati Noto and Helvetica | PASS |
| TST-S21-12 | Trial Balance exported as PDF, Excel and CSV | Every account matches the screen in all three; One Total row each: Rs 1,23,860 / Rs 1,23,860 | PASS |

### Batch A refunds and notes (11)

| Card | What was tested | What the app gave | Result |
|---|---|---|---|
| TST-A2-1 | Customer statement: invoice, receipt, note, refund | Rs 1,000 / Rs 0 / -Rs 300 / Rs 0; Closing Rs 0; Receivables nil, Customer Credits nil | PASS |
| TST-A2-2 | Cancel that refund | Dr SBI 300 / Cr Customer Credits 300, dated the cancel day (5 Jan); Closes -Rs 300; the 12 Dec refund row is gone | PASS |
| TST-A2-3 | Use the note's 300 on a later invoice, then undo | +Rs 300 and -Rs 300 on 20 Dec; closes Rs 700; Receivables Dr Rs 700; Both rows gone; closes Rs 700; Receivables Dr Rs 1,000; Customer Credits Cr … | PASS |
| TST-A2-4 | Supplier side: bill paid, return, refund received, cancel | Rs 2,000 / Rs 0 / -Rs 500 / Rs 0; -Rs 500; return outstanding Rs 500 again | PASS |
| TST-A2-5 | Cancel a refund on an opening credit, and a receipt | Both refused, for the customer refund and the supplier receipt; Recorded again; list shows the first as cancelled 20 May ('Entered in error') and … | PASS |
| TST-A2-6 | Cash basis after cancelling a refund or undoing a use | Cash basis Sales: Dec Rs 700 stays; Jan +Rs 300; Dec Sales Rs 1,000 (as if no refund) | PASS |
| TST-A2-7 | Cash sale: Return and refund now | Cash Dr Rs 700; Sales Cr Rs 700; Customer Credits nil; Exactly those two entries, both dated the sale day | PASS |
| TST-A2-8 | Note on a cash sale, refunded later; HDFC sale | Note: Cr Customer Credits Rs 300; refund next month: Dr Customer Credits 300 / Cr Cash 300; HDFC Rs 1,000 before and after the note; Rs 700 after … | PASS |
| TST-A2-9 | Cash basis on a cash-sale note | Cash and accrual Dec Rs 700; Cash Dec Rs 1,000, Jan -Rs 300; accrual Dec Rs 700 | PASS |
| TST-A2-10 | Paid-at-once bill: return and refund (supplier side) | Dr Supplier Credits 500 on the return; statement -Rs 500 then +Rs 500, closing Rs 0; no bill row; Closing -Rs 500; Supplier Credits Dr Rs 500 | PASS |
| TST-A2-11 | October event 17 after the slice 2 change | Exactly those rows, all 22 Oct; closing Rs 5,000; Accrual net Rs 13,850; cash net Rs 11,750; cash flow: customers in Rs 42,860 / out Rs 6,000; … | PASS |

### Dates, locks and audit (11)

| Card | What was tested | What the app gave | Result |
|---|---|---|---|
| TST-G-1 | Past-month confirm table | Today 15 Mar. Invoice dated 10 Feb, no confirm: refused (400) "This invoice is dated 10 February 2026, in a month that has already passed... … | PASS |
| TST-G-2 | Past month means calendar month, not age | Today 1 Dec 2026, invoice dated 30 Nov, no confirm: refused "This invoice is dated 30 November 2026, in a month that has already passed"; nothing … | PASS |
| TST-G-3 | Transfers and vouchers ask too | Cash to HDFC Rs 1,000 dated 10 Feb, today 15 Mar: refused "This internal transfer is dated 10 February 2026, in a month that has already passed", … | PASS |
| TST-N2-1 | Set "today", back and forward | Refused (400): "Moving today back from 2026-03-15 to 2026-03-01 changes which entries count as back-dated. Give a reason for the change." Today … | PASS |
| TST-N2-2 | Import commit confirm; restore clears today | Import commit of a Feb row and a Mar row, no confirm: refused (400) "1 row is dated in a month already reported... Nothing was imported. Confirm … | PASS |
| TST-N4 | Cancel reasons, fair get/edit, all-payments list, overlap confirm | purchase_bill.cancelled carries reason "Entered twice"; expense.cancelled carries reason "Wrong amount". Reversals dated 15 Mar: bill Dr Payables … | PASS |
| TST-FY-1 | Lock a financial year | Today 20 Jan 2026, FY 2025-26 locked. Finalise invoice dated 10 Jan: refused "The financial year 2025-04-01 to 2026-03-31 is locked, so nothing … | PASS |
| TST-FY-2 | Lock the year on the October world | After locking FY 2025-26, the Rs 500 cash expense dated 31 Oct 2025: the draft was accepted, finalise refused (400) "The financial year 2025-04-01 … | PASS |
| TST-R6-1 | Audit verify says ok, or names the first broken event | GET /audit/verify on a clean log: {ok: true, checked: 4}.; Reason of event 3 changed to "forged" on the in-memory copy: {ok: false, firstBrokenId: … | PASS |
| TST-R6-2 | Posted entries and audit rows cannot be edited | Amount change: "journal_lines is immutable: correct with a reversal, never an edit". Account change: same. Delete line: "journal_lines is … | PASS |
| TST-R6-3 | Audit events carry the user and reason; attachment and restore are logged | Signed in as the admin: attachment.uploaded (event 4) and attachment.deleted (event 5), actor = the admin's id, with filename, entity and checksum … | PASS |

### Money in (10)

| Card | What was tested | What the app gave | Result |
|---|---|---|---|
| TST-MA-1 | Payment into HDFC by NEFT | Payment of Rs 23,600 returned money account BANK_HDFC, mode NEFT, reference UTR123; the payment list shows the same three; Second Rs 23,600 … | PASS |
| TST-MA-2 | Editing a draft keeps its money account | Draft saved with HDFC / NEFT / UTR1. After editing the price to Rs 6,000 and sending no account: money account still BANK_HDFC, mode NEFT, … | PASS (see P13) |
| TST-MA-3 | Repeated payments in one import file | File with two identical Rs 1,000 rows on one invoice (dated 10 Nov 2025): created 2, skipped 0, failed 0. Two live payments of Rs 1,000; two … | PASS |
| TST-S21-2 | Invoice paid into HDFC, refund leaves from SBI | Refund of Rs 400 with no account was refused (400): "Pick the account the refund was paid from." 0 entries posted. Naming SBI was accepted; … | PASS |
| TST-REF-1 | Customer refund through SBI | SBI ledger nil before, Cr Rs 400 after the refund; Cash Dr Rs 1,000 before and after | PASS |
| TST-REF-2 | Refund with no account; before the opening date | Refused (400): "Pick the account the refund was paid from." 0 entries posted; Refused (400): "Pick the account the refund was received into." 0 … | PASS |
| TST-REF-3 | Supplier refund received into SBI | SBI ledger nil before, Dr Rs 200 after; Cash Cr Rs 400 (the original payment of the bill) before and after the refund | PASS |
| TST-SD2 | Customer pays 980 on 1,000 and you choose Discount | After the Rs 980 receipt with remainder DISCOUNT the invoice is not on the receivables list (owes nothing); Receivables ledger nil; Closing … | PASS |
| TST-DISC-2 | Receipt of 980 left as still owed | Receipt of Rs 980 accepted, discount recorded Rs 0, invoice owes Rs 20; Second invoice, receipt of Rs 980 with the field left out: discount Rs 0, … | PASS |
| TST-DISC-3 | Discount cannot over-settle | Rs 990 + Rs 20 discount: refused (400) "Payment plus settlement discount cannot exceed the invoice outstanding balance of 100000 paise." 0 … | PASS |

### October end-to-end (9)

| Card | What was tested | What the app gave | Result |
|---|---|---|---|
| TST-OCT-1 | The world and the opening position | Trial Balance at 1 Oct: HDFC Rs 50,000 + Cash Rs 20,000 = Rs 70,000. Opening entries: HDFC 50,000 and Cash 20,000 against Opening Balance Equity … | FAIL — F1 (extra finding) |
| TST-OCT-2 | Trial Balance at 31 Oct | HDFC Rs 71,966; Cash Rs 8,550; Receivables Rs 5,000; Inventory Rs 15,550; Input CGST Rs 522; Input SGST Rs 522 | PASS |
| TST-OCT-3 | Profit and Loss, accrual | Sales Rs 35,600 (debits 1,000 returns against credits 36,600); cost of goods Rs 18,450 (18,950 less 500 returned stock); rent Rs 2,000; printing … | PASS |
| TST-OCT-4 | Profit and Loss, cash basis | Sales Rs 30,600; cost of goods Rs 15,550; rent Rs 2,000; printing Rs 1,000; bank charges Rs 300; total expenses Rs 18,850; net profit Rs 11,750; … | PASS |
| TST-OCT-5 | Balance Sheet at 31 Oct | Total assets Rs 1,02,110 (HDFC 71,966; Cash 8,550; Receivables 5,000; Inventory 15,550; Input CGST 522; Input SGST 522; Supplier Credits 0); Total … | PASS |
| TST-OCT-6 | Subledgers agree and sales by fair and item | Pune Book Fair: invoiced Rs 13,000, credit notes Rs 1,000, net Rs 12,000, 3 invoices, 1 credit note. Fair-sales report agrees (net Rs 12,000, 3 … | PASS |
| TST-OCT-7 | Customer statements | OPENING Rs 5,900 (1 Oct, running 5,900); INVOICE Rs 23,600 (2 Oct, 29,500); PAYMENT -Rs 23,600 (8 Oct, 5,900); OPENING_RECEIPT -Rs 5,900 (28 Oct, … | PASS |
| TST-OCT-8 | Registers, bank queue and reconciliation | 50,000 > 62,000 > 85,600 > 67,600 > 66,420 > 72,320 > 71,966 (7 rows, closing Rs 71,966 = Trial Balance); Cash register closing Rs 8,550 (11 rows … | PASS |
| TST-OCT-9 | Steps 8 and 9: attachment, CSV, backup, lock, audit chain | Attached (201); list shows one file, PB-001.pdf, application/pdf, 77 bytes; Header Account,Debit,Credit; 17 account rows (HDFC 71966.00, Cash … | PASS |

### Masters and barcode (8)

| Card | What was tested | What the app gave | Result |
|---|---|---|---|
| TST-R14-1 | Deactivate a customer only when nothing is open | Refused (400): Customer 'Acme Books' cannot be made inactive yet. Open item: 1 draft or quotation names it. Clear it first, then try again.; … | PASS |
| TST-R14-2 | Inactive means frozen; reactivate is always allowed | Refused (400): Customer 'Acme Books' is inactive. Reactivate it first to save an invoice or quotation that names it.; Refused (400): Customer … | PASS |
| TST-R14-3 | Fairs go inactive only after their end date | Refused (400): Fair 'No end fair' cannot be made inactive yet. Open item: it has no end date: set an end date first.; Refused (400): Fair 'Future … | PASS |
| TST-R14-4 | Imports always bring records in Active | CREATED, "Imported as Active. Make it inactive by hand if needed."; list shows Atlas active; CREATED with the same note; Atlas active; stock … | PASS |
| TST-BC-1 | Barcode is tidied when saved | 9780306406157; 9780804429573 | PASS |
| TST-BC-2 | Scan lookup returns what a line needs | Atlas, unit each, barcode 9780306406157; 45000 / 30000 / 50000 paise = 450.00 / 300.00 / 500.00 | PASS |
| TST-BC-3 | Two items, one barcode: warn and allow | Second item ACCEPTED, no refusal; Zed Atlas (active), Aaa Old Atlas (inactive), in that order | PASS |
| TST-BC-4 | Barcode column in import and export | Atlas CREATED; list shows barcode 9780306406157; Atlas UPDATED (price Rs 99.00); barcode still 9780306406157 | PASS |

### Sales and GST (7)

| Card | What was tested | What the app gave | Result |
|---|---|---|---|
| TST-I-1 | One invoice mixing 5% and 18% GST | Sales 5% Rs 300 with GST Rs 7.50 + Rs 7.50 = Rs 15; Sales 18% Rs 779.29 with GST Rs 70.13 + Rs 70.14 = Rs 140.27; Receivable posted Rs 1,235; … | PASS |
| TST-I-2 | Tax rounds per rate group, not per line | Two lines of Rs 10.10 at 5%: Sales Rs 20.20; GST Rs 0.50 CGST + Rs 0.51 SGST = Rs 1.01 on one 5% group; invoice Rs 21.21 rounded to Rs 21 (Dr … | PASS |
| TST-I-3 | Credit notes and the invoice round-off | CN-001: Pen Rs 86.29 + GST Rs 15.53 (Rs 7.76 CGST + Rs 7.77 SGST) = Rs 101.82, round-off Rs 0; journal has no Round off line; Receivables list … | PASS |
| TST-I-4 | Supplier round-off on a bill and its return | Bill of Rs 100 with typed round-off +0.30: payable Rs 100.30; journal Dr Expense Rs 100, Dr Round off Rs 0.30, Cr Payables Rs 100.30; Return 1 … | FAIL — F4 (minor) |
| TST-I-5 | Round to the nearest rupee, and the exceptions | Total Rs 1,235 on the receivables list; journal Cr Round off Rs 0.44; Invoice of Rs 500.40: Dr Receivables Rs 500, Cr Sales Rs 500.40, Dr Round … | PASS |
| TST-I-6 | Header discount and freight before GST | Lines A Rs 1,000 at 5% and B Rs 1,000 at 18%, discount Rs 200, freight Rs 100: Sales 5% Rs 950, Sales 18% Rs 950; GST 5% Rs 47.50 (CGST 23.75 + … | PASS |
| TST-C12 | Numbering fixes from your review | Both refused with 400: "Only draft invoices and quotations can be edited." Nothing posted; Draft was INV-003/25-26 on 20 Mar (two earlier invoices … | PASS |

### Banking (5)

| Card | What was tested | What the app gave | Result |
|---|---|---|---|
| TST-R12-1 | HDFC reconciliation to 84,066 | HDFC register closes at Rs 72,320 before the charges (50,000 + 12,000 + 23,600 - 18,000 - 1,180 + 5,900); Statement Rs 84,066; cleared balance Rs … | FAIL — F5 (minor) |
| TST-R12-2 | HDFC register running balance | HDFC register October: Rs 50,000 (1 Oct opening), Rs 62,000 (3 Oct transfer), Rs 85,600 (8 Oct INV-001 receipt), Rs 67,600 (15 Oct supplier … | PASS |
| TST-R12-3 | Import the HDFC statement CSV | Preview and commit both report 4 lines, money in Rs 35,600, money out Rs 1,534, no balance breaks, no failures; Statement lines stored after the … | PASS |
| TST-R12-4 | Match a receipt, a transfer and add the bank charges | Matching the 8 Oct NEFT posted exactly one entry (8 Oct): Dr HDFC Current Rs 23,600 / Cr Receivables Rs 23,600; line status MATCHED; Receivables … | PASS |
| TST-R12-5 | Money on a bank line cannot be cancelled from its own screen | Cancel refused (400): 'This payment is matched to the bank statement line of 2025-10-30 ("CLG CHQ ASHA"). Undo that line in the bank review queue … | PASS |

### Purchases and money out (4)

| Card | What was tested | What the app gave | Result |
|---|---|---|---|
| TST-SD | Pay a 1,000 bill with 980: discount or still owed | Bill of Rs 1,000: paid Rs 1,000 of Rs 1,000 (payment Rs 980 + settlement discount Rs 20); it is gone from the payables list. The bill's status … | PASS |
| TST-H-1 | Bill discount spread into stock cost | Stock layers after the bill: 6 at Rs 78.57 (Rs 471.42) and 1 at Rs 78.58 (Rs 78.58), 7 units, Rs 550; Bill entry Dr Inventory Rs 550 / Cr Payables … | PASS |
| TST-C6-1 | Stock adjustment and write-down, oldest stock first | After the write-down: 3 units, value Rs 360; layer 3 at Rs 120 = Rs 360; Inventory ledger Dr Rs 360; Stock Adjustment ledger Dr Rs 640 (Cr Rs 600 … | PASS |
| TST-C6-2 | Reversing a stock lot, and the zero-cost write-down lock | Accepted (201). Reversal row -3 at Rs 50; entry Dr Stock Adjustment Rs 150 / Cr Inventory Rs 150; stock 0, Inventory nil; Sold: refused 400 '4 of … | PASS |

---

## Not run (36) — and why

**Need the new screens (15)** — run once the frontend phase named on the card is built:
TST-PB-1, PB-2, PB-3, PB-4, PB-5, PB-6, PB-REF · TST-C1, C2, C3, C4, C6 · TST-OCT-10 · TST-AF-1, AF-2.
(The figures behind C1, C2 and PB-4 are already covered by API cards A2-1, A2-4 and OCT-2…5, all PASS.)

**Need a fix that is not built yet (21)** — run after that fix lands:
- Batch A slice 3 (discount and notes the QuickBooks way): TST-A3-1, A3-2, A3-3, C7, C8, C9, C10, C11.
- Batch A slice 4 (bank line to refund): TST-A4-1, C5.
- After the B–F fixes: TST-AF-3 … AF-13 (supplier credit on an expense, Supplier Balance Detail, overpayments ×2,
  advances and GST, reason to reopen a year, PDF "?" warning, ISBN-10 check digit, in-house barcodes, start-up audit
  verify, fingerprint on backups).

---

## How this was checked

- **Runs:** `book-buddha/acceptance/<area>.run.ts` drives each card through the real HTTP routes (repository only where
  no route exists, said on the card — e.g. restore). Re-run of all 10 areas together: **10 files, 89 tests passed**,
  no 5xx anywhere. Command, from `book-buddha/`:
  `npx vitest run --root . --config acceptance/vitest.acceptance.config.ts --testTimeout=180000`
- **Raw answers:** `book-buddha/acceptance/results/<area>.json` (every step, journal line, table, file the app gave).
  **Side-by-side with the sheet:** `book-buddha/acceptance/compare/<area>.json`.
- **My independent check** (not the workers' word): a script over all results re-adds every journal, every running
  balance and every Dr/Cr table; I re-footed the October TB, Balance Sheet, P&L, subledgers and reconciliation by hand,
  worked every "your own figure" card before reading the app, and confirmed F1, F4 and P5 in the source code.
- **QuickBooks references** are my accounting judgement of standard QBO behaviour (plus the QBO walk-through in
  `context/design/frontend-report/30-reference-apps-QBO-AppFolio.md` for reconciliation), not a live QBO run.
- The normal test gate is untouched (acceptance runs sit outside it). Nothing in `book-buddha/src` was changed.
