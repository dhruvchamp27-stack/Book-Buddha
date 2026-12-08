# R5 - Phase 4 (Sell) and Phase 5 (Get paid): requirements and backend readiness

Researched 8 Dec 2026, read-only. Tags: **V** = VERIFIED (file:line read this session), **I** = INFERRED.
Paths: `S` = `book-buddha/src/api/server.ts`, `R` = `book-buddha/src/database/repository.ts`, `W` = `book-buddha/web/src/screens/invoices/`.
Routes were read in the working tree of THIS folder (branch Prototype). Note CBM's index line numbers for `repository.ts` are stale; all lines below come from the file itself.

## 0. Headline facts (read these first)

1. **No totals anywhere on the API.** `GET /invoices` rows (R:2526, type R:965) carry no `totalPaise`, `paidPaise`, `balanceDuePaise`, `listStatus`. `GET /invoices/:id` (R:3684) returns `roundOffPaise` only; no subtotal, tax, grand total. No preview route exists. Money rule (browser never computes) therefore cannot be met by the editor, invoice view or credit-note editor today. This is B-3 (list) plus a NEW ask N-1 (document totals). **V**
2. **GST per line (Q24), round-off (Q23), discounts, extra charge, fair to host customer, numbering, back-dating confirm, before-opening confirm, settlement discount, return-and-refund-now, refund cancel, credit-use undo, attachments: all BUILT** in this folder's backend. The older frontend-report files 14 and 15 still say "not built" for per-line tax, round-off, payments list; they are out of date. **V**
3. **Not built (no route):** one receipt across several invoices (S15.2, G3/D10), write-off (S15.6), overpayment-excess-as-credit (BF-5, waits on slice 3), party-level credit notes without an invoice (slice 3), a list of a customer's open credits, quotation list route, invoice/credit-note PDF, numbering read route (B-6), company address/logo (B-7), default GST on item (B-19), invoice summary (B-3). **V**
4. **Batch A slice 3 (party-level notes, discounts as notes, BF-5 overpayment) is a DRAFT plan awaiting Dhruv's OK; slice 4 (bank line to refund) is a DRAFT.** Slice 3 will REMOVE `settlementDiscountPaise` and `remainder` from `POST /invoices/:id/payments` (plan call 10: 400 "A discount is now a credit note"). Building a settlement-discount field on the receive-payment dialog now means building something about to be removed. **V** (plan files), status from HOT.md / Progress.md.
5. Error contract (all screens): body `{error, code, issues?, details?}`; `code` in VALIDATION, NOT_FOUND, AUTH, CONFIRMATION_REQUIRED, BAD_REQUEST, INTERNAL; the two confirms arrive as 400 `CONFIRMATION_REQUIRED` with `details.needs` = `["BACKDATED_MONTH"]` or `["BEFORE_OPENING"]` (+`openingDate`). Retry the same call with `confirmBackdatedMonth: true` / `confirmBeforeOpening: true`. `api/error-envelope.ts:12-18`, `R:3797`, `database/ist-date.ts:67-70`. **V**
   - Bulk-posting variants return `needs` with a `count` (R:2355, 2361): not on Phase 4/5 screens.

---

## A. Per screen: requirements, workflow, rules, acceptance figures

### A1. Invoice list (S14.1, PILOT BUILT)
**What exists:** `W` = 11 files (InvoiceListPage, InvoiceTable, StatusTabs, MoneyTiles, RowMenu, ComesNextDialog, ListStates, StatusChip, api.ts, fixtures.ts). Calls only `GET /invoices?businessId=`, `GET /invoices/summary` (404 today, tiles show "-"), `GET /customers`, `GET /fairs`, `GET /settings/today` (`W/api.ts:159-201`). Filtering by customer, fair, date, search and tabs is done in the browser. Quotations are filtered out of the list (`W/api.ts:121`). **V**
**Stubbed row actions** (`W/RowMenu.tsx:15-55`): Print, Download PDF, Download Excel, Send by email, Duplicate, See payments, Cancel invoice, Preview print are "Coming soon"; View, Continue editing, Receive payment open "This screen comes next". No Edit on an issued invoice, no Delete draft (fixed rules). **V**
**Workflow (user):** 1 open Invoices; 2 see four tiles (overdue, not due yet, drafts, paid last 30 days); 3 pick a tab (All, Drafts, Unpaid, Overdue, Paid, Cancelled); 4 filter by customer/fair/date/search; 5 open a row, or use its menu.
**Rules:** status words Draft / Issued / Partly paid / Paid / Cancelled; "overdue" = open and due date before the app's today (`/settings/today`, never the PC clock). Amount and Balance due come only from the backend (B-3).
**Acceptance:** list shows INV-001..INV-004 of October with the app's numbers `INV-00n/25-26`; INV-004 cancelled-payment state; Balance due INV-004 = 5,000 after event 22. **V** (e2e 514, 556)

### A2. Invoice editor (S14.2: new / edit draft)
**Workflow:**
1. New invoice (from list, customer detail, quotation Convert, fair invoicing). Number appears at FIRST SAVE (S17-8), read-only, format `INV-001/25-26` per business per FY (S17-9). No box to type a number anywhere (S17-4); the API refuses a client `number` (`refuseNumber`, S:1384). **V**
2. Pick customer (inactive hidden; using one is refused "Reactivate it first").
3. Dates: invoice date defaults to the app's today (omit `invoiceDate` and the server fills it, `withToday` S:768-778); due date optional, not before invoice date (S:208-213, 774-776). Dated in an earlier calendar month than today = back-dating confirm (Q12) at finalize.
4. Optional project (fair): the invoice's customer MUST be the fair's host customer ("Invoice customer must be the fair host customer", R:6450-6452); buyer name/contact go on the invoice only (S17-2, no sub-customer list). So picking a fair should lock the customer to the host (fair route returns `hostCustomerId`). **V**
5. Lines: item (optional; custom text line allowed), description (required), whole quantity >= 1, unit price >= 0, per-line GST rate in basis points (`taxRateBasisPoints`, null/absent = document rate) (S:42-48, R:2728-2733). Tax type NONE / CGST_SGST / IGST on the document; a non-zero line rate with type NONE is refused (R:2733). Rate default from the item = B-19 (not built).
6. Document discount in paise (not above subtotal, S:219-225), extra charge in paise (one amount; spec wants named rows, O14.6).
7. Payment: "Paid now" (`paymentAccount: CASH` + `moneyAccount`/`paymentMode`/`paymentReference`) or "On credit" (`RECEIVABLES`).
8. Save as draft (`POST /invoices`, then `PUT /invoices/:id` on change) or Issue (`POST /invoices/:id/finalize`). Issue can answer CONFIRMATION_REQUIRED (back-dated month; on or before opening date) and refuses short stock and a locked FY.
9. Leave-warning every time an autosaved draft is left unfinished (number already used, S17-8); double-click safe (client may send its own `id` so a retry cannot duplicate, S:189 `id: id.optional()`).
**Business rules:** S17-4 no manual numbers; S17-8 number at first save, abandoned drafts keep their number; S17-9 format; D11/S16-7 invoice number unique per business, cancelled keeps number (R:2625-2631); Q23 total rounded to nearest rupee, 50 paise and over up, shown as a "Round off" line, stored at finalize and never recomputed; never rounds to Rs 0 (`engine.ts:143-147`, R:3801-3810); Q24 per-line GST; C3 discount reduces line value before GST, freight taxable (S28-1 (5); `computeTaxBreakdown`); S21-3 everything posts whatever its date, a date on or before the opening date needs `confirmBeforeOpening`; S28-1 B1 both confirms together = ONE dialog with two checkboxes (backend keeps two flags). **V**
**Acceptance (October, e2e `october.e2e.test.ts`):**
| Doc | Inputs | Hand figure |
|---|---|---|
| INV-001 (2 Oct, credit, Raman) | 118 x Rs 200, no GST | 23,600 (later matched to the 23,600 NEFT) (e2e:179-183, 244) |
| INV-002 (21 Oct, CASH, fair walk-in, host Sunrise) | 30 x Rs 200, no GST | 6,000 (e2e:306-311) |
| INV-003 (21 Oct, CASH, fair walk-in) | 50 x Rs 40, CGST+SGST 18% | 2,000 + 360 GST = 2,360 (derived from inputs; e2e:313-319 and 469 "2,000" net) |
| INV-004 (22 Oct, credit, fair) | 20 x Rs 250 | 5,000 (e2e:343-349, 514) |
| Round-off | pre-round 1,234.50 | Round off +0.50, total 1,235 (report file 14, test 11) |
| Cash after the four and the Raman cheque | | 13,550 on 28 Oct before the payment is cancelled (e2e:360) |
Totals shown on screen must equal the books; this needs ask N-1.

### A3. Invoice view (S14.3: issue, pay, cancel, attachments)
**Workflow:** open an invoice; see lines, totals, status chip, payments tab, credit notes tab, attachments tab, history. Buttons: Receive payment, New credit note ("Return goods"), Cancel invoice, Print/PDF, Duplicate. Draft -> opens editor. Issued -> no Edit (edit-after-issue with prior version kept is NOT built, `updateDraft` refuses finalised; O14.9; guard message offers cancel and recreate).
**Cancel with reversal:** `POST /invoices/:id/cancel`, no body, no reason field (S:1690-1695). Refused when payments or applied credits stand ("An invoice with recorded payments or applied credits cannot be cancelled.", R:3850-3855) and when finalised credit notes stand (R:3856+). Cancel payments / notes first. Reversal is dated today so it works in a locked year. Number is kept and never reused; no restore. **V**
**Rules:** S17-12/S21-3: before-opening documents post (user confirms); cancelled = read-only with reversal link; double-click safe.
**Acceptance:** cancel an unpaid invoice -> Trial Balance as before; cancel after part payment -> refused with the message above; cancel payment then invoice works (report 14 tests 2-5). October: INV-004's 25 Oct payment cancelled by reversal dated 31 Oct (e2e:367-369) leaves Receivables 5,000 for Sunrise. **V**

### A4. Fair invoices (editor mode)
Same editor; project field set; customer = host; `buyerName`/`buyerContact` captured (S:196-197). Fair P&L and fair reports read the fair dimension. Acceptance: INV-002..004 are fair invoices to host Sunrise; "sales outside the fair: INV-001 = 23,600" (e2e:531). **V**

### A5. Documents: attachments (S14.8, R9)
`GET/POST /attachments`, `GET /attachments/:id`, `GET /attachments/:id/content`, `DELETE /attachments/:id` (`api/attachment-routes.ts:84-159`). Upload is JSON base64 `{entityType, entityId, fileName, mimeType, contentBase64}`, 10 MiB default, refuses wrong types (S:162-). Entity types INVOICE, CREDIT_NOTE, PURCHASE_BILL, EXPENSE, CUSTOMER, SUPPLIER, FAIR; quotations use INVOICE. DELETE is a hard delete (open O14.18: allow on issued/cancelled?). **V**

### A6. PDF / print
No invoice or credit-note PDF route. `GET /exports/:dataset?format=pdf` is reports only (`export-routes.ts:20,88`; `pdf-report.ts:20-30`: trial balance, P&L, balance sheet, customer statement, customer balance detail, collections, stock ageing, inventory valuation detail, item profitability). Company address/logo missing (B-7). Row menu already shows Print / Download PDF as "Coming soon". **V**

### A7. Quotations (S14.4)
**Workflow:** New quotation (same editor, `POST /quotations`, number `QUO-001/25-26`, posts nothing, short stock allowed); edit with `PUT /invoices/:id` (stays quotation); Convert (`POST /quotations/:id/convert`, no body; creates a NEW draft invoice dated today with the app's next INV number, copies lines, links both ways via `sourceQuotationId` / `convertedInvoiceIds`; second convert refused). Quotation list = `GET /invoices` filtered to `status === "QUOTATION"` in the browser (no list route). Sent/Approved/Rejected/Expired, valid-until: not built (O14.11). Quotations are a separate number series, not counted in invoice numbering (R:2620-2631, 2626 `status <> 'QUOTATION'`). **V**
**Acceptance:** create -> QUO number, Trial Balance unchanged; convert -> new INV, lines equal; convert twice refused. Corner: convert 10 Mar quotation due 25 Mar on 2 Apr -> dated 2 Apr, due 17 Apr, `INV-001/26-27` (Testing.md S25 row, S25-1). **V**

### A8. Credit notes (S14.5) incl. paid-at-once and "Return and refund now"
**Workflow (credit invoice):** from invoice view "Return goods" -> pick lines up to returnable quantity (line may name `invoiceLineId`, integer id) -> reason (required) -> note date (optional; earlier month = confirm) -> Save draft (`POST /credit-notes`, number `CN-001/25-26` at first save) -> Finalise (`POST /credit-notes/:id/finalize`, confirms `confirmBackdatedMonth`, `confirmBeforeOpening`). Credit goes first against what the customer still owes on that invoice, remainder to Customer Credits (A2/R8). The note itself never moves cash (S25-2 (2), hard fixed).
**Paid-at-once sale (CASH invoice):** ONE action "Return and refund now" (`POST /credit-notes/return-and-refund`, body = invoiceId, reason, **noteDate required**, lines, refund account via `moneyAccount`/`paymentAccount` **always picked, never suggested** (S21-2), `paymentMode`, `paymentReference`, both confirms). Makes the note and its refund together, same date, all or nothing; response `{...result, balance}` (S:1440-1466). Only offered on paid-at-once documents (S26-7 (3)).
**Later steps:** `GET /credit-notes/:id/balance` -> `{refundablePaise, dischargedPaise, outstandingPaise}` (R:3048-3062); refund (`POST .../refunds`, `refundedOn` required, `amountPaise`, account), cancel a refund (`POST /credit-note-refunds/:id/cancel`, optional reason), use on another invoice of the same customer (`POST .../applications`, `appliedOn` required), undo a use (`POST /credit-note-applications/:id/undo`, `reversedOn` required), cancel the note (`POST .../cancel`, newest first; refused while refunds/uses stand). **V**
**Rules:** S26-1 statement option (a): note shows at FULL amount as a minus row (balance can go below zero, "closing = Receivables - Customer Credits"), refund its own row; S26-2 (5) cancel each separately; S26-5 optional GST note number (slice 3, not built); S17-12/S21-2(6) a note dated on/before opening against a posted doc refused "date it after the opening date"; credit note must be visually distinct from an invoice; line GST on a note line = invoice line's rate today; default "no GST change" and account lines arrive with slice 3 (not built). **V** for routes, **I** for UI.
**Acceptance:** CN-001 on INV-002, 5 x Rs 200 = 1,000 returned and refunded in cash on 22 Oct: `balance` = `{refundablePaise: 1,000, outstandingPaise: 0}` (e2e:336); Sunrise statement shows INV-004 5,000, CN-001 -1,000, refund +1,000 (e2e:553-558); Corner rows 1-5 of Testing.md "Frontend accounting corners". **V**

### A9. Recurring templates (S14.7)
**Workflow:** New recurring = invoice header and lines + schedule (`frequency` WEEKLY/MONTHLY/QUARTERLY/YEARLY, `intervalCount` >= 1, `startDate`, optional `nextRunDate`, optional `endDate`; half-yearly = MONTHLY x 6). List/detail/pause/stop/change next run. "Run due now" `POST /recurring-invoices/generate {asOfDate?}` returns `{asOfDate, invoices, failures[]}`; **generated invoices are DRAFTS** (R:6355; user issues them). No "skip when earlier child unpaid" interlock and no date tokens (spec 6.4; O14.16-17 open). Upcoming report `GET /reports/upcoming-recurring-invoices`. **V**
**Acceptance (report 14 tests):** monthly from today, run +1 month -> one invoice; re-run same date -> no duplicate; paused -> nothing; ended -> stops. No October hand figure. 

### A10. Receive payment, one invoice (S15.1)
**Workflow:** invoice view "Receive payment" -> amount prefilled with balance due, date (app's today), method (`GET /payment-modes`), received into (cash or any bank account, `GET /bank-accounts`), reference (<= 100 chars) -> Save (`POST /invoices/:id/payments`). Past month -> back-dating confirm; on/before opening -> before-opening confirm. Amount > outstanding is refused ("Payment cannot exceed the invoice outstanding balance of Rs ...", R:3951-3955); outstanding already accounts for credit notes and applied credit. Receipts keep paise. **V**
**Settlement discount (built, to be REMOVED by slice 3):** `settlementDiscountPaise` and `remainder: "DISCOUNT" | "STILL_OWED"` (S:330-334); `amount + discount` may not exceed outstanding (R:3959). Ruling S26-2: the QBO way = receipt 980 (20 stays owed) plus a credit note "Discount" 20 applied; two statement rows; cancel each separately. **Do not build the discount field on this dialog; wait for slice 3 (Q-4 below).** **V**
**Acceptance:** INV-004 5,000 paid in cash on 25 Oct (recorded in error); cash 28 Oct = 13,550; cancelled 31 Oct. Raman's 28 Oct cheque of 5,900 is an OPENING-balance receipt (`POST /opening-customer-balances/:id/receipts`, S:1102), not an invoice payment. Pay 100.50 -> kept exactly. **V**

### A11. Allocate one payment across invoices (S15.2)
**MISSING (G3 D10, hidden in v1 per S37-3).** Only one-invoice payments. A UI loop of single `POST /invoices/:id/payments` calls is possible but gives no common receipt and is not atomic ("all or nothing" is a spec rule, PB-3). Customer "Receive payment" from the customer page must therefore pick an invoice first, or the screen is hidden. **V**

### A12. Overpayment becomes credit
**NOT BUILT** (BF-5, S28-1 (4)): today an over-amount is refused (R:3951). Rule when built: allow, SHOW the excess and ask before keeping it (typo guard); excess is a liability (Customer Credits), never income; goods advance = GST deferred, taxable-service advance = GST due on receipt, so the screen must tell a service advance from an ordinary credit (BF-5 plan, rate asked at the confirm). Waits on slice 3 Task 5b/7b. **V**

### A13. Customer credits: use on a later invoice, undo, "Apply credit now"
**Today:** credit sources are (a) credit notes (balance route, applications routes) and (b) opening customer credits (`/opening-customer-credits...`, S:1139-1190). Use = `POST /credit-notes/:id/applications {invoiceId, amountPaise, appliedOn}` (same customer; cross-fair handled in the backend) or `POST /opening-customer-credits/:id/applications`. Undo = `POST /credit-note-applications/:id/undo {reversedOn}` / `POST /opening-credit-applications/:id/undo`. B3-F1 keep the minus line; **B3-F2: after an undo the screen offers "Apply credit now"** (frontend only; routes exist, B-F plan row 69). Lists of uses: `GET /credit-notes/:id/applications`, `GET /opening-credit-applications?businessId=`. **V**
**Gap:** no route lists "all open credits of customer X" (notes with balance + opening credits + later overpayment credits). `GET /credit-notes` filters only `invoiceId` and `status` (S:1468). Customer-level figures exist in reports (`/reports/customer-balance-detail`: `openingCreditsPaise`, `creditNoteCreditsPaise`; `/reports/customer-statement`: `unappliedCreditPaise`). **V** -> ask N-3.
**Acceptance (Testing.md corners):** credit 1,000, apply 600 -> left 400, invoice down 600; apply 500 more than left -> refused; refund 400 -> left 0; another customer's invoice refused; cancel note after use -> refused; customer page combined credit right. Balance Sheet: Customer Credits 300 gross beside Receivables 1,000; applying nets to Receivables 700 (S26-3). 

### A14. Refunds and refund cancel (S15.4/S15.5)
Credit-note refund: `POST /credit-notes/:id/refunds`; list `GET /credit-notes/:id/refunds`; cancel `POST /credit-note-refunds/:id/cancel {reason?}` -> `{reversalEntry}`; note credit becomes open again (D4). Opening-credit refund + cancel at `/opening-customer-credits/:id/refunds`, `/opening-customer-credit-refunds/:id/cancel`. Refund account always picked (S21-2, backend refuses neither sent). A refund of an invoice payment does not exist; the choices are "Customer returned goods" -> credit note; "Payment was a mistake" -> cancel payment; "Give money back for a credit" -> refund (guided dialog, O15.8). Bank-line refund = slice 4 (not built). **V**

### A15. Cancel a receipt (S15.7)
`POST /payments/:paymentId/cancel {reason?}` -> `{reversalEntry}`; marks cancelled, posts a reversal dated TODAY (works in a locked FY), invoice back to outstanding; refused if already cancelled, if the customer is inactive, or if the payment sits on a bank line (`assertNotOnBankLine`, R:4091-4096). Cancelled payment = no statement row. Edit of date/method/reference after save: not built (O15.10). Opening-balance receipts are never cancellable here (`source: OPENING_BALANCE` in `GET /payments`). **V**
**Acceptance:** cancel -> invoice back to outstanding, Trial Balance as before, audit shows original and reversal, no delete control; October event 22. 

### A16. Payments list (S15.3, built backend)
`GET /payments?companyId=&kind=customer|supplier` -> rows `{id, kind, source: DOCUMENT|OPENING_BALANCE, documentId, documentNumber, partyId, partyName, amountPaise, moneyAccount, paidAt, cancelled, cancelledAt, cancellationReason}` (S:2012-2018, R:846-853). companyId required. No payment-mode or reference in the row. **V**

### A17. Customer statement / balance detail (S12.4, Phase 9 but linked from Phase 5)
`GET /reports/customer-statement?customerId=&businessId?&fairId?` (customerId required; strict; NO date range) -> `{customerId, customerName, rows[], documents[], closingBalancePaise, unappliedCreditPaise, excludedOpeningBalancesPaise}` (S:598-606, 2036; `reports-customers.ts:77-95`). `GET /reports/customer-balance-detail?businessId?&customerId?&fairId?&asAtDate?` -> `{asAtDate, groups[], totalPaise, openingCreditsPaise, creditNoteCreditsPaise, excludedOpeningBalancesPaise}` (S:589-596, 2038; `reports-customers.ts:328-343`). Also `/reports/receivables` (per-invoice `outstandingPaise`, `ageDays`), `/reports/receivables-ageing`, `/reports/collections`. PDF/xlsx/csv through `GET /exports/customer-statement` and `customer-balance-detail`. Closing balance = Receivables - Customer Credits (S26-1), may be negative. **V**
**Acceptance:** Sunrise rows INV-004 5,000 / CN-001 -1,000 / refund +1,000 / closing 5,000 (e2e:553-558, S26-11 pending his OK); statement ties to Receivables report.

---

## B. Backend readiness table (routes verified; "S:" = server.ts line)

| Screen | Needed operation | Route (file:line) | Request / response notes | Gap / ask |
|---|---|---|---|---|
| Invoice list | list | `GET /invoices?businessId=` S:1588 | rows w/o amounts: id, number, businessId, customerId, status, fairId, dates, tax, roundOffPaise (R:965-983) | **B-3** totalPaise/paidPaise/creditedPaise/balanceDuePaise/listStatus/daysOverdue; no filters/paging beyond businessId |
| Invoice list | four tiles | `GET /invoices/summary` MISSING | pilot calls it, 404 | **B-3 / plan B2** |
| Invoice list | row search/filter | none (browser) | filter by customer/fair/date in browser | acceptable until large; I |
| Editor | create draft | `POST /invoices` S:1383 | body per S:188-225; 201 returns `{...invoice, number, roundOffPaise, moneyAccount, paymentMode, paymentReference}`; client may send `id` | none |
| Editor | update draft | `PUT /invoices/:invoiceId` S:1593 | same body; returns full invoice; refuses finalised/cancelled (plain 400, S25-1) | none |
| Editor/View | load | `GET /invoices/:invoiceId` S:1629 (R:3684) | lines (with integer `id`, `taxRateBasisPoints`), roundOffPaise (draft: computed; issued: stored), `sourceQuotationId`, `convertedInvoiceIds`, `beforeOpening` | **NEW N-1** no subtotal / tax breakdown / grand total / paid / balance |
| Editor | live totals while typing | MISSING | engine has `invoiceTotalsFor`/`computeTaxBreakdown` but no route | **NEW N-1** `POST /invoices/preview` (same body, no save) returning subtotal, discount, extra, per-rate tax lines, preRoundTotal, roundOff, total |
| Editor | default rate on item | MISSING field | items have no GST rate | **B-19** |
| Editor | issue | `POST /invoices/:invoiceId/finalize` S:1642 | body `{confirmBeforeOpening?, confirmBackdatedMonth?}`; returns `{journalEntry}`; 400 CONFIRMATION_REQUIRED / short stock / FY lock | none |
| View | cancel invoice | `POST /invoices/:invoiceId/cancel` S:1690 | no body; `{reversalEntry}` | **NEW N-4** optional `reason` (O14.10) |
| View | edit after issue | MISSING | updateDraft refuses | not v1 (O14.9) |
| Editor | numbering | none to call: server numbers at `POST` | number returned in 201; format INV-001/25-26 | **B-6** read route (display only) |
| Editor | next number preview | MISSING | spec says "next number shown on open" | I: skip; show "assigned when saved" |
| Editor | settable today / back-date | `GET /settings/today` S:2005; `PUT` S:2006 | `{today, source}` | none |
| Editor | back-date / before-opening confirm | via error `CONFIRMATION_REQUIRED` | `details.needs`; resend with flags | optional pre-check (opening date): `GET /opening-balances?businessId` S:1063 (I) |
| Editor | fair picker | `GET /fairs?companyId=&activeOnly=` S:921; `GET /fairs/:id` S:927 | fair has `hostCustomerId` | none |
| Editor | customers / items | `GET /customers` S:941; `GET /items` S:964 | | B-8 `GET /customers/:id` (medium) |
| Attachments | list/upload/open/delete | `/attachments` x5 (attachment-routes.ts:84,94,117,129,152) | base64 JSON upload, 10 MiB | none; hard delete (O14.18) |
| PDF / print | invoice, credit note PDF | MISSING | only report PDFs | **NEW N-2** `GET /invoices/:id/pdf`, `/credit-notes/:id/pdf` (needs B-7 address/logo) |
| Quotations | create | `POST /quotations` S:1554 | same body, status QUOTATION, QUO number | none |
| Quotations | list | none (reuse `GET /invoices`, filter status) | | **NEW N-5** `?status=` filter or `GET /quotations` (low) |
| Quotations | edit | `PUT /invoices/:id` S:1593 | | none |
| Quotations | convert | `POST /quotations/:quotationId/convert` S:1634 | no body; returns new Invoice (draft) | none |
| Quotations | Sent/Approved/Expired/valid-until | MISSING | | later (O14.11) |
| Credit notes | create draft | `POST /credit-notes` S:1417 | `{invoiceId, reason, noteDate?, lines[{itemId?, description, quantity, unitPricePaise, taxRateBasisPoints?, invoiceLineId?}]}`; 201 `{...note, number}` | party-level (no invoice) = slice 3 |
| Credit notes | list / one | `GET /credit-notes?invoiceId=&status=` S:1468; `GET /credit-notes/:id` S:1479 | | **NEW N-3** `customerId` filter; **I** totals in note detail unverified |
| Credit notes | finalize | `POST /credit-notes/:id/finalize` S:1484 | both confirms; `{journalEntry}` | none |
| Credit notes | balance | `GET /credit-notes/:id/balance` S:1495 | `{refundablePaise, dischargedPaise, outstandingPaise}` | none |
| Credit notes | return and refund now | `POST /credit-notes/return-and-refund` S:1440 | noteDate required; refund account picked; 201 `{creditNoteId, refundId?, ..., balance}` | none |
| Credit notes | cancel | `POST /credit-notes/:id/cancel` S:1551 | no body; newest first | optional reason (N-4) |
| Refunds | record / list / cancel | `POST /credit-notes/:id/refunds` S:1499, `GET` S:1513, `POST /credit-note-refunds/:id/cancel` S:1518 | refundedOn required; cancel `{reason?}` | none |
| Credit use | apply / list / undo | `POST /credit-notes/:id/applications` S:1535, `GET` S:1524, `POST /credit-note-applications/:id/undo` S:1529 | appliedOn / reversedOn required | none |
| Opening credits | create/list/reverse/refund/cancel/use/undo | S:1139,1144,1168,1150,1158,1163,1174,1181,1187 | opening credit has `outstandingPaise` | B-17 on balances |
| Customer credits | all open credits of a customer | MISSING | | **NEW N-3** `GET /customers/:id/credits` (or `GET /credits?customerId=`) listing notes, opening credits, later excess with kind, left, source doc |
| Receive payment | record on one invoice | `POST /invoices/:invoiceId/payments` S:1649 | `{amountPaise, paidOn?, moneyAccount?, paymentMode?, paymentReference?, settlementDiscountPaise?, remainder?, confirm*?}`; 201 returns payment + money fields | discount fields vanish in slice 3 |
| Receive payment | list for invoice | `GET /invoices/:invoiceId/payments` S:1665 (R:4171) | incl. cancelled, `settlementDiscountPaise`, money fields, `beforeOpening` | none |
| Receive payment | all payments | `GET /payments?companyId=&kind=` S:2012 | | add paymentMode/reference/invoice status (low) |
| Receive payment | method / account lists | `GET /payment-modes` (bank-account-routes.ts:123), `GET /bank-accounts` (:82) | | none |
| Allocation | one receipt, many invoices | MISSING | | **B-9 / G3 D10** hidden in v1 |
| Overpayment | excess to credit | MISSING (refused R:3951) | | **BF-5** (slice 3 Task 5b/7b) |
| Write-off | bad debt | MISSING | | **B-9 / G3** hidden |
| Cancel receipt | | `POST /payments/:paymentId/cancel` S:1674 | `{reason?}` -> `{reversalEntry}` | none |
| Statement | customer statement | `GET /reports/customer-statement` S:2036 | see A17 | date range missing (S12.4 note) |
| Balance detail | | `GET /reports/customer-balance-detail` S:2038 | see A17 | per-customer owed on list = B-10 |
| Open invoices per customer | for apply/allocate pickers | `GET /reports/receivables?customerId=&businessId=` S:2079 | per-invoice `outstandingPaise`, `ageDays` | none |
| Recurring | create | `POST /recurring-invoices` S:1697 | per S:466-486 | none |
| Recurring | list / one / update / stop / run | S:1729, 1745, 1748, 1756, 1740; `GET /reports/upcoming-recurring-invoices` S:2081 | PATCH only `{active?, nextRunDate?}`; no edit of lines | **NEW N-6** edit template body (low); interlock + date tokens (O14.17) |
| Settings | numbering read | MISSING | | **B-6** |
| Settings | company address/logo | MISSING | | **B-7** |

**Counts:** Verified routes these screens call: 63 (10 invoice/payment, 2 quotation, 13 credit-note, 7 recurring, 5 attachment, 10 opening-credit/opening-receipt, 7 reports, plus supporting customers/items/fairs/today/payment-modes/bank-accounts). **Missing / gaps: 14** (summary, list amounts, document totals/preview, PDF x2, quotation list, customer credit list, allocation, overpayment, write-off, numbering read, address/logo, B-19, template edit).

---

## C. Dependencies and blockers

| # | Item | Blocks | Status |
|---|---|---|---|
| C1 | **B-2: which backend does this folder run?** Routes above exist in this folder's `book-buddha/src` at migration v42 (slices 1+2 built, uncommitted per HOT.md). B-3 amounts and `/invoices/summary` are "on `mvp`", not here. | list money, summary | open (Dhruv) |
| C2 | **N-1 document totals / preview.** Without it the editor, invoice view and note editor cannot show Subtotal, GST lines, Round off, Total without browser arithmetic. | editor, view, credit note editor, receive payment "balance" | NEW, highest |
| C3 | **B-3** list amounts + `listStatus` + summary | S14.1 tiles/columns, "Balance due" | stacked |
| C4 | **B-19** item default GST rate (S40-2) | editor line fill only; manual per-line rate works today | stacked, "before Phase 4" |
| C5 | **Batch A slice 3** (party notes, discount as note, FIX-3b removal, debit notes, supplier credit use, BF-5 overpayment) | settlement discount UX, party-level credit note, overpayment-as-credit, customer-credit list, Phase 5 start per master plan | DRAFT, waits for his OK + Q1/Q2 |
| C6 | **Slice 4** (bank line to refund) | bank-line refund (Phase 7); not Phase 5 | DRAFT |
| C7 | PDF/print routes + **B-7** address/logo | Print, Download PDF, Send by email | NEW N-2 |
| C8 | Master plan Phase 5 gate says "Batch A slices 3-4 finished" | Corners rows 1, 3-8, 11 incl. discount-note, party note | master plan Part 2; HOT says "Do NOT start Phase 4 until he says" |
| C9 | S28-1 B1-F1 two-checkbox confirm dialog (frontend component, shell Phase 1) | every posting screen | frontend |
| C10 | S26-11 / S26-10 flags (Sunrise statement rows after slice 2; cash-basis guard) awaiting OK | statement acceptance figures | open |
| C11 | Frontend report files 14/15 outdated (per-line tax, round-off, payments list shown "not built") | planning errors | re-read from code (this doc) |
| C12 | Edit after issue (O14.9) and attachments delete rule | invoice view | decision |

## D. Open questions for the owner (each with a recommended answer)

1. **Document totals source (N-1).** Add `POST /invoices/preview` + total fields on `GET /invoices/:id`? **Recommend yes**; it is the only way to keep "money only from the backend" and is small (engine already has `invoiceTotalsFor`).
2. **Backend source (B-2).** Merge the `mvp` list-amount work into this folder before Phase 4? **Recommend yes, first**; the pilot already shows "-" everywhere.
3. **Start Phase 4 before slice 3 is approved?** **Recommend yes for Phase 4** (invoice, quotation, credit note on an invoice, recurring, attachments do not depend on slice 3); **hold Phase 5 discount, party-level note, overpayment, customer-credit list** until slice 3 lands (HOT: he says when to start Phase 4).
4. **Settlement discount on Receive payment.** Slice 3 removes it. **Recommend: do not build it now**; add "Add a discount note" (credit note then apply) after slice 3. Short pay = ordinary part payment.
5. **Allocation across invoices (S15.2).** Hide in v1 (G3) or build a loop of single payments in one confirm? **Recommend hide**; the customer page "Receive payment" asks "Which invoice?".
6. **Overpayment typed on the dialog.** Until BF-5, block with the server message "cannot exceed ... outstanding"; no keep-as-credit prompt. **Recommend yes** (S28-1 (4) says ask first; not buildable).
7. **Invoice cancel reason (O14.10) and note cancel reason.** Add optional `reason` to the two routes? **Recommend yes**, tiny.
8. **Autosave (O14.4).** Create the draft (taking the number) on first valid change, or only on explicit "Save draft"? **Recommend explicit "Save draft" plus warning on leave** (each autosave burns a number, S17-8); autosave after first save.
9. **Extra charge named rows (O14.6).** **Recommend keep one amount** with an optional label later.
10. **Quotation statuses (O14.11) / valid-until.** **Recommend defer**; list shows Draft and Converted only.
11. **Recurring runs create drafts, no unpaid-child skip (O14.16/17).** Accept drafts and show "Run due now" results; build interlock later? **Recommend accept for v1** and say so on screen.
12. **Attachments delete on issued/cancelled docs (O14.18).** **Recommend allow with audit** (backend already audits uploads/deletes per Testing.md S17-B row); confirm dialog.
13. **Edit an issued invoice (O14.9).** **Recommend guard message: cancel and recreate**, as the report proposes.
14. **Print/PDF in Phase 4?** **Recommend a browser print stylesheet** of the view page (no new route) now; real PDF with B-7 later.
15. **Payment "Notes" field (O15.2) and edit-after-save of date/method (O15.10).** **Recommend omit; reverse and re-enter.**
16. **Customer credit list (N-3).** Single "Customer credits" panel on customer detail fed by one new route. **Recommend yes**, needed for "Apply credit now" and Corner row 1.

*Not asked (already ruled):* numbering format S17-9, no manual numbers S17-4, number at first save S17-8, refund account always picked S21-2, everything posts S21-3, one note + optional GST note number S26-5, two-checkbox confirm S28-1 B1.
