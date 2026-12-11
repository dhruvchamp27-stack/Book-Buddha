# Plan — Bank review: one picker for customer, supplier or account (11 Dec 2026, S49)

**Status: DRAFT, waiting for Dhruv's yes. No code before that.** His answers: `context/decisions.md` S49-4.

## What he asked
"Replace this [Category] with vendor/customer name or accounts." Answers: pay **oldest first**; money **more than they
owe is refused for now** (QBO-style credit/advance later); **remove the Payee column**.

## The row after the change
```
 ☐ | Date     | Bank text              | Customer, supplier or account ▾     | Money out | Money in | [Post]
   | 08/10/25 | NEFT CR-ASHA SCHOOL    | Raman Books (customer)              |           | 23,600.00|
   |          |                        | Pays INV-001 (13,600), INV-004 (10,000)                     |
```
- One searchable picker, grouped: **Customers** (money in) or **Suppliers** (money out) first, then the account groups
  as today. Payee column removed; for an account pick, an optional payee name stays in the row's side panel.
- **Customer on money in / supplier on money out:** the server proposes the split, oldest open invoice (bill) first,
  same business as the bank line; the row shows "Pays INV-001 (13,600), INV-004 (10,000)". Post = the existing match
  posting (receipt against those invoices). Less than the oldest invoice = a part payment of it (already supported).
- **More than they owe:** row says "More than Raman Books owes (₹13,600). Pick an account instead." and Post stays off.
- **Account picked:** exactly as today (posts to that account).
- Rules can pre-fill a customer/supplier as well as an account.

## Work
1. **Server (small):** `GET /bank-feed/lines/:id/party-split?kind=CUSTOMER|SUPPLIER&id=…` returns the oldest-first
   allocation `[{ kind, id, number, amountPaise }]` or a refusal with the amount owed. Read-only; posting reuses
   `POST /bank-feed/lines/:id/match`. Why on the server: HOT rule, the browser never works out money.
2. **Screens:** new picker in `ReviewTable.tsx` (+ side panel), `row-draft.ts` gains a party choice, batch "Post
   selected" uses the same split. Payee column and its width maths removed.
3. **Tests:** split oldest-first, part payment, refused over-payment, other business's invoices left out; row and
   batch post the same request.

## Done when
On the October HDFC data: NEFT 23,600 picked as the customer → pays the open invoices oldest first and the register
still ends 71,966; an over-payment is refused with the owed amount; gates green; seen at 1280 and 1024.

## Why "refuse for now" rather than exactly QBO
In QBO, extra money from a customer becomes an unapplied credit on their account, used on a later invoice. Book Buddha
has no customer advance/credit-on-account yet (only opening credits), so that needs its own accounting slice with
your figures: Dr Bank / Cr Customer advance (a liability), then applied to a later invoice.

## Questions
1. OK to add the small read-only server route in point 1 (or should the parallel backend session own it)?
2. Should the picker show only customers on money in and only suppliers on money out (recommended), or both
   always (a refund to a customer is money out)?
