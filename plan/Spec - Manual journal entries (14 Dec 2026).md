# Spec — Manual journal entries (14 Dec 2026)

Status: DRAFT for Dhruv's review (S56 brainstorm). Nothing built. Decisions: S56 (his words quoted where his).

## 1. Intent
The accountant (Dhruv, the administrator) posts a journal entry directly — depreciation, accruals, provisions,
reclassifications, year-end and correcting entries — so the books can be fully closed and corrected without a
document. His rule: "a journal shall be allowed to work the same way it works on QBO, respecting the scope of this app".

## 2. Goals / non-goals / anti-goals
- Goals: a Journal entry document (draft → posted → cancelled), JV number, edit after posting, reverse, recurring
  templates; Receivables/Payables lines carry a customer/supplier and behave as their open items (QBO way); Inventory
  allowed value-only; every report still ties.
- Non-goals (V1): import of journal entries from CSV/Excel ("import later"); GST treatment (GST parked, S44-1);
  multi-business entries (one business per entry).
- Anti-goals: a ledger row is ever changed or deleted; a sub-ledger (customer, supplier, stock, magazine
  reconciliation) stops tying to its control account; anything posts without the user pressing Post.

## 3. The document
- Header: business, date, number `JV-001/25-26` (numbered at first save, S17-8), memo, project (optional), attachments.
- Lines (≥ 2): account, debit OR credit (integer paise, one side per line), description, name (customer or supplier;
  required on a Receivables / Payables line, optional elsewhere for reporting), project (optional).
- Posts only when Σ debit = Σ credit > 0. Inactive accounts/masters refused (R14).
- States: DRAFT (saved, no ledger effect) → POSTED → CANCELLED (reason required, full reversal). **Never deleted.**
- Guards as every document: FY lock; back-dated month confirm; on/before opening confirm (S21-3); audit sentence
  for every action; hash chain untouched.

## 4. Accounts allowed (his ruling: QBO way)
| Account | Allowed | Behaviour |
|---|---|---|
| Any income / expense / equity / other asset or liability | yes | plain line |
| Cash, Bank | yes | appears in the bank register; can be matched in review/reconcile |
| Receivables | yes, customer required | open item of that customer (see §5) |
| Payables | yes, supplier required | open item of that supplier (see §5) |
| Inventory | yes, **value only** (his pick b) | quantities unchanged; stock valuation shows one "Not linked to stock" row per business so Σ = Inventory ledger; FIFO cost of later sales ignores it (QBO behaviour) |
| Unearned Revenue | yes | already shows in the magazine report's "Not linked to a subscription" row |
| GST accounts | yes, plain line | GST parked for V1 |
| Customer credits (system) | no | a credit to Receivables with a customer does this job |
- My call: at most ONE Receivables-or-Payables line per entry (keeps open-item logic simple; QBO-like).

## 5. Customer / supplier open items
- A Receivables DEBIT for customer X = an amount X owes: on X's statement, balance, ageing (due = entry date), Home
  overdue; a payment from X can be allocated to it (as to an invoice).
- A Receivables CREDIT for X = money in X's favour: appears in X's Credits and is usable against invoices through the
  existing credit-use flow (with undo), and refundable as credits are today.
- Payables mirrors this for suppliers (supplier payment pays it; a debit is a supplier credit usable on bills).

## 6. Edit, reverse, cancel (his ruling: "Edit allowed but never deleting allowed, reversal allowed too")
- **Edit a posted entry:** the user edits and saves; underneath the app posts a reversal of the previous version
  (dated the previous version's date) and the new lines (dated the new date) under the SAME JV number. The audit log
  records before/after. FY lock and confirms apply to both dates.
- Edit limit (my call): a Receivables/Payables line already paid or used cannot drop below what is used, nor change
  its name, until that use is undone.
- **Reverse:** posts a new linked entry, the mirror of the original, on a date the user picks (accrual reversal).
- **Cancel:** reason required; full reversal on the cancel day; the entry stays visible as CANCELLED.

## 7. Recurring journal entries (his pick: "Need 1 only")
- Templates like recurring invoices: lines, frequency/interval, start, optional end. On each due date the app makes a
  **DRAFT** journal entry (never posts by itself — same rule as recurring invoices); the user checks and posts.
- Upcoming list and Home "needs attention" as recurring invoices do.

## 8. Cash basis
- Entry with no Receivables/Payables line: its income/expense lines count on the entry date (MONEY_VOUCHER pattern).
- Entry with a Receivables/Payables line: its income/expense lines count when (and in proportion as) that open item is
  paid/used — as an invoice/bill does (QBO behaviour).

## 9. Reports and screens touched
Trial balance, P&L, Balance sheet, GL/Transaction detail (Type "Journal entry" opens it), customer/supplier
statements, balance summary/detail, ageing, Home tiles, stock valuation ("Not linked to stock"), cash basis, audit
timeline, exports (PDF/Excel/CSV). New: Journal entry editor (debit/credit grid), list, view (with history of
versions), recurring templates; "+ New → Journal entry". Administrator only (ties to the roles item).

## 10. Approaches considered
- **A. New Journal entry document (chosen by Dhruv):** own tables, states, numbering, open items via existing
  payment/credit flows. Largest, the only one meeting draft + edit + recurring + QBO open items.
- B. Extend Receipt/Payment vouchers with a "journal" kind: vouchers are built around one money account and cash-basis
  "money moved"; open items don't fit. Rejected.
- C. Raw ledger lines, no document: no draft, edit, recurring or open items. Rejected.

## 11. Left to the builder
Table design (migration v53+), source_type `JOURNAL`, how payments/credit-use reference a journal open item, version
storage for edits, recurring template reuse. Check the QBO test-drive journal entry screen before the UI slice
(standing practice) and note it in `context/design/qbo-review/`.
