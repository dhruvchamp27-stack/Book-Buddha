# Group 15 — Money in

Source: app-flow §7.1–7.5, §5.4; rulings S4-1 and S4-5 (credit note refund and application), R8 (payment cancel), S17-12 (history items and opening receipts), Q12. "server.ts" = `book-buddha/src/api/server.ts`. Current prototype = `App.tsx` card "Receivables — Record customer payment" (amount only, `submitPayment`), "Sales returns" credit note card, report "Receivables — Outstanding invoices".

Big picture of what exists (all verified in server.ts):
- A payment belongs to ONE invoice: `POST /invoices/:invoiceId/payments`. One payment split across several invoices, "apply oldest first", customer advances/excess, and bad-debt write-off do not exist in the backend.
- Credit from returns exists as credit notes, which can be applied to a later invoice of the same customer or refunded in cash/bank.
- A payment can be cancelled (reversal, nothing deleted). Editing a payment's date, method or reference after saving is not available.

## Group intro

| Id | Screen | Purpose | Backend status |
|---|---|---|---|
| S15.1 | Receive payment (one invoice) | Record money received against an invoice | built |
| S15.2 | Allocate one payment across invoices | Split one receipt over several invoices; oldest first | not built |
| S15.3 | Payments list | Browse all payments | partial (per-invoice lists and a collections report; no list of all payments) |
| S15.4 | Customer credit: apply or refund | Use a credit note against an invoice or pay it back | built for credit notes; advances/excess not built |
| S15.5 | Refund and sales return | Give money back, record returned goods | partial (credit-note refund built; payment refund and standalone return not) |
| S15.6 | Bad-debt write-off | Close an unrecoverable balance, keep history | not built |
| S15.7 | Cancel payment (immutability) | Reverse a wrongly entered payment | built |

---

## S15.1 — Receive payment (one invoice)
> Records money received against one invoice; reached from the invoice or the customer.

### 1. Where it sits
| Item | Detail | Tag |
|---|---|---|
| Route | Dialog/Sheet over S14.3; also `/payments/new?invoice=` | PROPOSAL |
| Entry | Invoice view "Receive payment"; customer detail; Payments list "Receive payment" | SPEC §5.4, §7.1 |
| Exit | Back to invoice with updated status | SPEC §5.4 |

### 2. Backend reality
| Need | Route (file) | Status | Tag |
|---|---|---|---|
| Record | `POST /invoices/:invoiceId/payments` {amountPaise > 0, paidOn?, moneyAccount?, paymentMode?, paymentReference?, confirmBackdatedMonth?, confirmBeforeOpening?} (server.ts `paymentInput`) | built | BUILT |
| List for invoice | `GET /invoices/:invoiceId/payments` | built | BUILT |
| Method list | `GET /payment-modes` (bank-account-routes.ts; also `POST /payment-modes`, `PATCH /payment-modes/:code`) | built | BUILT |
| Money account (cash or any bank account) | `moneyAccount` | built | BUILT |
| Overpay refused | repository guard on receivable going negative | built (exact wording unverified) | BUILT |
| Payment after opening date on a history invoice refused | S17-12(1) | built | BUILT |
| Opening-balance receipt (customer's opening balance) | `POST /opening-customer-balances/:id/receipts` | built | BUILT |
Current prototype: card "Record customer payment" with one Amount (₹) box, "Record payment" button, count and total of payments so far; shown only for finalised receivable invoices (`submitPayment`).

### 3. Layout
| Region | Contents | Components | Tag |
|---|---|---|---|
| Header | "Receive payment", invoice number tag, customer, outstanding | Dialog, DocumentNumberTag, MoneyText | SPEC §5.4 |
| Form | Amount (prefilled with balance), Date, Method, Received into (Cash or bank), Reference, Notes | Form, MoneyInput, DateInput, Select | SPEC §5.4; BUILT |
| Footer | Save payment, Cancel | Button | SPEC §5.4 |

### 4. Build steps
| Step | What we build | Done when | Tag |
|---|---|---|---|
| 1 | Dialog with amount prefilled to outstanding | Shows balance | SPEC §7.2 |
| 2 | Date from TodayBadge, BackdateConfirm | Dialog on earlier month | Q12; BUILT |
| 3 | Method and account selectors | saved on payment | BUILT |
| 4 | Wire `POST`; refresh invoice | Outstanding falls, status Partly paid or Paid | BUILT |
| 5 | Over-amount message | refused plainly | SPEC §5.4 |

### 5. Fields
| Field | Component | Rules | Tag |
|---|---|---|---|
| Amount | MoneyInput | more than 0; not above outstanding; keeps paise (receipts keep paise) | BUILT; PRD §5.5 |
| Date | DateInput | defaults to the badge date; not before opening date on history invoice | BUILT |
| Method | Select | Cash, Bank, UPI, Cheque, Other (editable list) | SPEC §7.2; BUILT source (`GET /payment-modes`) |
| Received into | Select | cash or bank accounts | BUILT |
| Reference | Input | UTR or cheque number, up to 100 chars | BUILT |
| Notes | Textarea | | SPEC; not in route |

### 6. Interactions
| Action | What happens | Feedback | Tag |
|---|---|---|---|
| Save payment | Posts receipt | Toast "₹5,000 received; INV-… Partly paid" | BUILT |
| Amount above balance | Blocked | field error | SPEC §5.4 |
| Double-click | One payment | button disabled | PRD §6 |

### 7. States
| State | What shows | Tag |
|---|---|---|
| Invoice already paid | button hidden | PROPOSAL |
| Cancelled or draft invoice | not available | BUILT (guard assumed) |
| Locked year | LockedPeriodBanner | BUILT |

### 8. Testing checklist
| # | Check | Expected | Kind |
|---|---|---|---|
| 1 | Pay full balance | Status Paid, outstanding 0 | action |
| 2 | Pay half | Partly paid | action |
| 3 | Pay more than balance | Refused | error |
| 4 | Pay 0 or negative | Blocked | error |
| 5 | Amount with paise (₹100.50) | Kept exactly | edge |
| 6 | Earlier-month date | Back-date confirm | edge |
| 7 | Pay into a bank account | Bank balance (groups 20–25) rises | action |
| 8 | Receivables report | Falls by the payment | action |
| 9 | Check labels, alignment with invoice screen | Consistent | visual |

### 9. Open questions
| # | Question | Why | Options |
|---|---|---|---|
| O15.1 | Are the built-in payment modes (`GET /payment-modes`) the same as the spec's Cash/Bank/UPI/Cheque/Other list? Editing them is a Settings screen (groups 20–25) | Dropdown content | use as is / seed the five |
| O15.2 | Notes field on a payment? Spec mentions notes; route has none | form | add field |

---

## S15.2 — Allocate one payment across invoices
> One receipt from a customer split over several of their invoices, with "apply oldest first".

### 1. Where it sits
| Item | Detail | Tag |
|---|---|---|
| Route | `/payments/new` (customer first) | PROPOSAL |
| Entry | Payments list "Receive payment"; customer detail | SPEC §7.2 |

### 2. Backend reality
| Need | Route | Status | Tag |
|---|---|---|---|
| One payment, many invoices | none (payments are per invoice) | not built | OPEN |
| Workaround | several `POST /invoices/:id/payments` calls, one per invoice (separate payments, no common receipt) | possible | BUILT (per invoice) |
Current prototype: none.

### 3. Layout (design)
| Region | Contents | Components | Tag |
|---|---|---|---|
| Top | Customer, total amount received, date, method, reference | PartyPicker, MoneyInput | SPEC §7.2 |
| Grid | Customer's open invoices: No., Date, Due, Balance, tick, Amount applied | DataTable, Checkbox, MoneyInput | SPEC §7.2 |
| Buttons | Apply oldest first | Button | SPEC §7.2 |
| Footer | Applied, Left over (unapplied), Save payment | MoneyText | SPEC §7.2 |

### 4. Build steps
| Step | What we build | Done when | Tag |
|---|---|---|---|
| 1 | Decide backend: receipt header + allocations, or loop of single payments | ruling | OPEN (O15.3) |
| 2 | Grid with tick auto-filling exact balance | Tick fills balance | SPEC §7.2 |
| 3 | Apply oldest first | fills in date order | SPEC §7.2 |
| 4 | Left-over handling | per ruling | OPEN |
| 5 | Save as all-or-nothing | Either all apply or none | SPEC Part A |

### 5. Fields
| Field | Component | Rules | Tag |
|---|---|---|---|
| Customer | PartyPicker | same customer only | SPEC §7.2 |
| Amount received | MoneyInput | | SPEC |
| Applied per invoice | MoneyInput | not above balance; several partials allowed | SPEC §7.2 |

### 6. Interactions
| Action | What happens | Feedback | Tag |
|---|---|---|---|
| Tick invoice | Fills balance | row highlights | SPEC §7.2 |
| Apply oldest first | Distributes | totals update | SPEC §7.2 |
| Save | Records | Toast | SPEC |

### 7. States
| State | What shows | Tag |
|---|---|---|
| Customer with no open invoices | "Nothing owed" and option to keep as credit (if built) | OPEN |
| Left-over money | see O15.4 | OPEN |

### 8. Testing checklist
| # | Check | Expected | Kind |
|---|---|---|---|
| 1 | Receive ₹10,000 for invoices of 6,000 and 7,000, oldest first | First paid, second part paid 4,000 | action |
| 2 | Receive more than all open | Left-over handled per ruling | edge |
| 3 | Untick one | Totals recompute | action |
| 4 | Another customer's invoice | Not shown | edge |
| 5 | Save fails halfway | Nothing applied | error |

### 9. Open questions
| # | Question | Why | Options |
|---|---|---|---|
| O15.3 | Build allocation as one receipt record, or keep one payment per invoice and group in the UI? | Backend shape | new receipt model / UI loop |
| O15.4 | Money received above all open invoices: refuse, or keep as customer advance (spec §7.3 ledger)? | Advances not built | refuse / build advances |

---

## S15.3 — Payments list
> All payments received, newest first (sequence PMT-… in spec).

### 1. Where it sits
| Item | Detail | Tag |
|---|---|---|
| Nav | Sidebar → Money in → Payments | PROPOSAL |
| Route | `/payments` | PROPOSAL |
| Entry | Sidebar; Dashboard | SPEC §7.1 |

### 2. Backend reality
| Need | Route (file) | Status | Tag |
|---|---|---|---|
| All payments | none | not built | OPEN |
| Per invoice | `GET /invoices/:invoiceId/payments` | built | BUILT |
| Collections report | `GET /reports/collections` (open-items filters) | built (a report, not the payment list) | BUILT |
| Day book | `GET /reports/transactions` | built | BUILT |
| PMT numbering | payments have no app number in the routes seen | not built | OPEN |
| Export | export-routes.ts | covered in groups 20–25 | |
Current prototype: none (count and total on one invoice only).

### 3. Layout
| Region | Contents | Components | Tag |
|---|---|---|---|
| Header | "Payments", Receive payment (primary), Export | PageHeader | SPEC §7.1 |
| Filters | Date range, customer, method | FilterBar | PROPOSAL |
| Table | Date, Customer, Invoice, Amount, Method, Reference, Status | DataTable | PROPOSAL |

### 4. Build steps
| Step | What we build | Done when | Tag |
|---|---|---|---|
| 1 | Backend: list-all-payments route | route exists | OPEN |
| 2 | Table and filters | rows real | after 1 |
| 3 | Row click opens invoice | works | PROPOSAL |
| 4 | Interim: build from per-invoice calls | slow but works | PROPOSAL |

### 5. Columns
| Column | Component | Tag |
|---|---|---|
| Date, Customer, Invoice no., Amount, Method, Reference | table | PROPOSAL |
| Status (Received / Cancelled) | StatusChip | BUILT (`cancelled_at`) |

### 6. Interactions
| Action | What happens | Feedback | Tag |
|---|---|---|---|
| Receive payment | Opens S15.1/S15.2 | none | SPEC §7.1 |
| Cancel payment | S15.7 | | BUILT |

### 7. States
| State | What shows | Tag |
|---|---|---|
| Empty | "No payments yet" | SPEC §7.1 |
| Cancelled row | grey, struck amount | PROPOSAL |

### 8. Testing checklist
| # | Check | Expected | Kind |
|---|---|---|---|
| 1 | Empty | Empty message | visual |
| 2 | Record two payments | Both listed | action |
| 3 | Cancel one | Marked cancelled, not deleted | action |
| 4 | Filter by customer | Right rows | action |
| 5 | Total of list vs Collections report | Same | action |
| 6 | Opening-balance receipts shown? | Decide | edge |

### 9. Open questions
| # | Question | Why | Options |
|---|---|---|---|
| O15.5 | Add `GET /payments` now? Should opening-balance receipts appear in it? | List accuracy | yes, both |
| O15.6 | PMT-… numbering for customer receipts (spec) vs none in code (RV exists for vouchers) | S17-4 says app numbers documents | confirm |

---

## S15.4 — Customer credit: apply or refund
> Use a credit note's value against a later invoice of the same customer, or pay it back in cash or bank. One combined balance is shown (spec).

### 1. Where it sits
| Item | Detail | Tag |
|---|---|---|
| Route | Dialogs from S14.5 and S12.3 (credit balance) | PROPOSAL |
| Entry | Credit note "Apply to invoice" / "Refund"; customer detail "Apply credit" | SPEC §7.3 |

### 2. Backend reality
| Need | Route (file) | Status | Tag |
|---|---|---|---|
| Credit left on a note | `GET /credit-notes/:creditNoteId/balance` | built | BUILT |
| Apply to another invoice (same customer) | `POST /credit-notes/:creditNoteId/applications` {invoiceId, amountPaise, appliedOn (required), confirmBackdatedMonth?} | built | BUILT |
| Refund | `POST /credit-notes/:creditNoteId/refunds` {amountPaise, refundedOn (required), paymentAccount?/moneyAccount, paymentMode, reference, confirmBackdatedMonth?} | built | BUILT |
| Advances and excess ledger (second ledger) | none | not built | OPEN |
| One combined customer figure | needs sum across notes | partial | OPEN |
Current prototype: none (credit notes only finalise).

### 3. Layout
| Region | Contents | Components | Tag |
|---|---|---|---|
| Panel | Credit note, value, used, left | Card, MoneyText | BUILT |
| Apply dialog | Invoice (customer's open ones), amount, date | Dialog, Combobox | BUILT |
| Refund dialog | Amount, date, paid from (cash/bank), mode, reference | Dialog | BUILT |

### 4. Build steps
| Step | What we build | Done when | Tag |
|---|---|---|---|
| 1 | Balance panel | equals `/balance` | BUILT |
| 2 | Apply dialog | invoice outstanding falls | BUILT |
| 3 | Refund dialog | cash/bank falls | BUILT |
| 4 | Customer-level combined figure | after decision | OPEN |

### 5. Fields
| Field | Component | Rules | Tag |
|---|---|---|---|
| Amount | MoneyInput | not above credit left (and not above invoice balance when applying) | BUILT |
| Date | DateInput | required (no silent default) | BUILT (server comment) |
| Paid from, mode, reference | Select, Input | | BUILT |

### 6. Interactions
| Action | What happens | Feedback | Tag |
|---|---|---|---|
| Apply | Reduces invoice balance | Toast; invoice chip updates | BUILT |
| Refund | Cash out | Toast | BUILT |
| Cancel credit note after use | refused until undone newest first | message | BUILT |

### 7. States
| State | What shows | Tag |
|---|---|---|
| No credit | "No credit" | SPEC §7.3 |
| Fully used | chip | PROPOSAL |

### 8. Testing checklist
| # | Check | Expected | Kind |
|---|---|---|---|
| 1 | Credit ₹1,000; apply ₹600 to another invoice | Left ₹400; invoice down ₹600 | action |
| 2 | Apply ₹500 more than left | Refused | error |
| 3 | Refund ₹400 | Left 0; cash down | action |
| 4 | Apply to another customer's invoice | Not offered/refused | error |
| 5 | Date earlier month | Confirm | edge |
| 6 | Cancel the credit note after apply | Refused | edge |
| 7 | Customer page shows right combined credit | Yes | action |

### 9. Open questions
| # | Question | Why | Options |
|---|---|---|---|
| O15.7 | Build the advances/excess ledger (spec §7.3 two ledgers) now or after allocation? | Tied to O15.4 | together |

---

## S15.5 — Refund and sales return
> Giving money back for a paid invoice, and recording returned goods.

### 1. Where it sits
| Item | Detail | Tag |
|---|---|---|
| Entry | Invoice view menu "Return goods" (= credit note, S14.5); "Refund" (S15.4) | SPEC §7.4 |

### 2. Backend reality
| Need | Route | Status | Tag |
|---|---|---|---|
| Sales return | credit note creation and finalise (S14.5) | built | BUILT |
| Cash refund of the credit | `/credit-notes/:id/refunds` | built | BUILT |
| "Refund restores invoice balance, reopens debt" (a refund of a payment) | none; the route is `POST /payments/:paymentId/cancel` (reverses a payment) | different mechanism | OPEN |
| Reports | `GET /reports/sales-returns` | built | BUILT |
Current prototype: credit note card only.

### 3. Layout
Guided choice dialog "What happened?": (a) Customer returned goods → credit note flow; (b) Payment was a mistake → cancel payment (S15.7); (c) Give money back for a credit → refund (S15.4). Components: Dialog, RadioGroup. PROPOSAL (guide to avoid accounting words).

### 4. Build steps
| Step | What we build | Done when | Tag |
|---|---|---|---|
| 1 | Choice dialog routing to existing flows | each option opens the right screen | PROPOSAL |
| 2 | Plain explanation under each option | text reviewed by Dhruv | PROPOSAL |

### 5. Fields
none beyond the called flows.

### 6. Interactions
| Action | What happens | Feedback | Tag |
|---|---|---|---|
| Choose option | Opens that dialog | none | PROPOSAL |

### 7. States
| State | What shows | Tag |
|---|---|---|
| Invoice unpaid | only "return goods" offered | PROPOSAL |

### 8. Testing checklist
| # | Check | Expected | Kind |
|---|---|---|---|
| 1 | Paid invoice, returned goods | CN created, then refund possible | action |
| 2 | Unpaid invoice return | CN reduces owed | action |
| 3 | Wording has no debit/credit | plain | visual |
| 4 | Refund exceeding credit | refused | error |
| 5 | Each path audit-logged | yes | action |

### 9. Open questions
| # | Question | Why | Options |
|---|---|---|---|
| O15.8 | Is a separate "Refund" action on a payment wanted (spec §7.4) or is cancel-payment plus credit-note refund enough? | Spec wording vs routes | confirm |

---

## S15.6 — Bad-debt write-off
> Close a balance the customer will never pay, while keeping the history (spec §7.4).

### 1. Where it sits
| Item | Detail | Tag |
|---|---|---|
| Entry | Invoice view menu "Write off balance" | SPEC §7.4 |

### 2. Backend reality
| Need | Route | Status | Tag |
|---|---|---|---|
| Write-off, later recovery link | no route and no code (search for write-off/bad debt found nothing in `src`) | not built | OPEN |
Current prototype: none.

### 3. Layout (design)
| Region | Contents | Components | Tag |
|---|---|---|---|
| Dialog | Invoice, balance, reason, date, warning "This cannot be undone except by recording a recovery" | AlertDialog, Textarea | SPEC §7.4 |

### 4. Build steps
| Step | What we build | Done when | Tag |
|---|---|---|---|
| 1 | Mini-spec and backend slice (bad-debt expense account, reversal, recovery link) | tests | OPEN |
| 2 | Dialog | after backend | OPEN |

### 5. Fields
| Field | Component | Rules | Tag |
|---|---|---|---|
| Amount | MoneyInput | up to outstanding | SPEC §7.4 |
| Reason, date | Textarea, DateInput | required | PROPOSAL |

### 6. Interactions
| Action | What happens | Feedback | Tag |
|---|---|---|---|
| Write off | Balance to zero, expense recorded | Toast; chip "Written off" | SPEC §7.4 |
| Later recovery | link back | | SPEC §7.4 |

### 7. States
| State | What shows | Tag |
|---|---|---|
| Not built | hide the menu item | PROPOSAL |

### 8. Testing checklist
| # | Check | Expected | Kind |
|---|---|---|---|
| 1 | Write off ₹1,000 balance | Receivable 0; expense 1,000 | action |
| 2 | Write off more than balance | refused | error |
| 3 | Recover later | links to write-off | action |
| 4 | Profit and Loss shows it | yes | action |
| 5 | Statement shows it | yes | action |

### 9. Open questions
| # | Question | Why | Options |
|---|---|---|---|
| O15.9 | Build write-off in v1? Needs an account and GST treatment (CA items, Part E 8) | Not built | later slice |

---

## S15.7 — Cancel payment (immutability)
> Reverses a payment entered in error. Amount and customer are frozen once saved; fixes go through reversal.

### 1. Where it sits
| Item | Detail | Tag |
|---|---|---|
| Entry | Payments tab on invoice; Payments list row menu | SPEC §7.5 |

### 2. Backend reality
| Need | Route (file) | Status | Tag |
|---|---|---|---|
| Cancel | `POST /payments/:paymentId/cancel` {reason?} returns reversalEntry (original kept, invoice back to outstanding) (server.ts) | built | BUILT |
| Edit date, allocation, method, reference, notes | none | not built | SPEC §7.5; OPEN |
Current prototype: none.

### 3. Layout
| Region | Contents | Components | Tag |
|---|---|---|---|
| Dialog | Summary "Reverse ₹5,000 received on 10/11/26 for INV-003/26-27? The invoice goes back to unpaid.", reason, Confirm | CancelWithReversalDialog | BUILT; SPEC §7.5 |

### 4. Build steps
| Step | What we build | Done when | Tag |
|---|---|---|---|
| 1 | Dialog and call | Payment marked cancelled, invoice outstanding restored | BUILT |
| 2 | "Correct instead" helper: cancel then open new payment prefilled | opens S15.1 | PROPOSAL |
| 3 | Edit of non-money fields | after route | OPEN |

### 5. Fields
| Field | Component | Rules | Tag |
|---|---|---|---|
| Reason | Textarea | optional | BUILT |

### 6. Interactions
| Action | What happens | Feedback | Tag |
|---|---|---|---|
| Confirm | Reversal entry; row greyed | Toast | BUILT |
| Cancel already-cancelled | refused | Alert | BUILT (assumed) |

### 7. States
| State | What shows | Tag |
|---|---|---|
| Locked year | refused | BUILT |
| Cancelled | read-only, shows reversal | SPEC §7.5 |

### 8. Testing checklist
| # | Check | Expected | Kind |
|---|---|---|---|
| 1 | Cancel a payment | Invoice back to outstanding | action |
| 2 | Cancel twice | Refused | error |
| 3 | Cancel a payment that funded a bank reconciliation | Rule (groups 20–25) | edge |
| 4 | Cancel in locked year | Refused | error |
| 5 | Trial balance returns to before | yes | action |
| 6 | Audit shows original and reversal | yes | action |
| 7 | No "delete" anywhere | none | visual |

### 9. Open questions
| # | Question | Why | Options |
|---|---|---|---|
| O15.10 | Which fields may be edited after save without reversal (spec: date, allocation, method, reference, notes)? | Backend has no edit | build / reverse-only |

---

## Components used
| Component | Screens | Variant |
|---|---|---|
| Dialog / Sheet, Form, MoneyInput, DateInput, Select | S15.1–S15.7 | |
| PartyPicker, DataTable, Checkbox | S15.2, S15.3 | allocation grid |
| MoneyText, StatusChip, DocumentNumberTag | all | |
| BackdateConfirm, LockedPeriodBanner | S15.1, S15.4, S15.7 | |
| CancelWithReversalDialog | S15.7 | |
| AlertDialog | S15.6 | |
| RadioGroup | S15.5 | |
| EmptyState, ErrorState | S15.3 | |

## New components needed
| Component | Why | Tag |
|---|---|---|
| AllocationGrid (open invoices, tick, apply oldest first, left-over) | S15.2 | PROPOSAL |
| CreditBalanceCard | S12.3, S14.5, S15.4 | PROPOSAL |
