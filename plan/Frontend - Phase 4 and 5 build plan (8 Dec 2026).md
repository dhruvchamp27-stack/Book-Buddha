# Frontend — Phase 4 (Sell) and Phase 5 (Get paid): build plan (8 Dec 2026)

Builds on `plan/UI plan B - Upcoming phases, QBO research and blueprints (8 Dec 2026).md` (research, blueprints
BP-1 to BP-17, questions Q1–Q25). Branch `Prototype`. Frontend files only (`book-buddha/web/**`); backend asks go to a
backend session. Same method as S41: shared pieces first, then parallel Sonnet workers on files that never overlap,
every result checked by me in the browser at 1280 and 1024 before you see it. Phase 4 and 5 start on your word
(S41-4); the design calls in plan B are my calls (S41-4) — change any you dislike.

## Built screens are left alone
You said you will look at the built part before anything there changes. So: **slice 4.0 creates new files only**
(it does not touch `components/ui/button.tsx`, `input.tsx` etc. — new pieces are built to the standard; old screens move
to them only after your review A decisions). Slices that must touch a built file:
- **4.1** adds routes to `app/router.tsx` (new lines only, no change to existing routes).
- **4.7** rewires the built invoice list (row actions, tiles, amounts) — **held until you have reviewed A**.
- **5.1** adds a "Receive payment" button to the customer panel — **held until you have reviewed A**.

## What I need from you (short)
1. **One OK** for this plan (starts slice 4.0 at once; it needs no other answer).
2. **Plan B Q1** (add the totals route N-1) and **Q2** (where the list amounts work B-2/B-3 lives) — the invoice editor
   can be built without them but shows no figures until N-1 exists.
3. **Where backend asks go.** This folder's backend (`book-buddha/src`, branch Prototype) already has A2 slice 2 and the
   stage-1 fixes committed; HOT also mentions a separate backend folder. Tell me which one gets **N-1, B-3, B-19, N-7,
   N-4** (and later N-3, slice 3); I'll brief a backend session there.

## Phase 4 — slices in order

| Slice | What | Files (owner) | Waits on | Done when |
|---|---|---|---|---|
| 4.0 Shared pieces | PostingConfirm (two boxes, S28-1 B1) · StickyActionBar · LeaveGuard (react-router blocker + beforeunload) · StatusChip set (Draft, Issued, Partly paid, Paid, Cancelled + Overdue note) · DateInput (DD/MM/YY, T = today, M = month start) · Tabs + DropdownMenu wrappers (radix-ui, installed) · MoneyText (brackets for negatives) · `lib/api` error-envelope helper for CONFIRMATION_REQUIRED retry | new files in `components/ui/`, `lib/` (one worker) | nothing | tests for each; tsc 0 ×2; all web tests green |
| 4.1 Invoice editor | DocumentEditor shell (full page) + PartyPicker + FairPicker + LineItemsGrid + TotalsPanel ("figures appear when the totals service is ready" until N-1) + PaymentBlock (On credit / Paid now) + Save draft / Issue + fair mode | `screens/invoices/editor/*`, `router.tsx` | N-1 for figures; B-19 for default GST; N-7 for auto tax type (manual select until then) | INV-001..004 enter and issue on a fresh DB; past-month date shows ONE dialog; double click saves once; leave warning |
| 4.2 Invoice view | Full page, document left, right rail (status, balance, actions), tabs Payments / Credit notes / Attachments / History; Cancel with reversal (refusal text from server); print stylesheet | `screens/invoices/view/*` | N-1 (totals), N-4 (reason, optional) | cancel unpaid → TB unchanged; cancel with payment → refused with the server message; print preview clean |
| 4.3 Attachments | Drop zone + list on invoice view (and later notes); 10 MiB, type check, delete with confirm | `components/ui/attachment-drop.tsx`, view tab | — | upload, open, delete on the sample DB |
| 4.4 Quotations | List (Draft / Converted), editor = DocumentEditor in quote mode, Convert → invoice draft | `screens/quotations/*` | N-5 list filter (else filter in list call) | convert keeps lines; quotation not in invoice list |
| 4.5 Credit notes | List, editor from an invoice (sold / already returned / return qty), view; "Return and refund now" for paid-at-once sales | `screens/credit-notes/*` | N-1 | CN-001 on INV-002: refundable 1,000, outstanding 0; Sunrise statement shows (1,000) |
| 4.6 Recurring | Templates list, editor (schedule), "Run due now" with result list; runs make drafts (say so) | `screens/recurring/*` | N-6 (edit body) | template runs create drafts |
| 4.7 Invoice list wiring | Row actions go to real screens; tiles = tabs; amounts/balance | `screens/invoices/*` (list files) | B-2/B-3 for money | every row action leads somewhere real |

Parallel after 4.0: **4.1 alone first** (it sets the DocumentEditor all others reuse) → then **4.2+4.3 ‖ 4.4 ‖ 4.6**
→ **4.5** (reuses editor + view) → **4.7**.

## Phase 5 — slices

| Slice | What | Waits on | Done when |
|---|---|---|---|
| 5.1 Receive payment (one invoice) | Right-hand panel from invoice view, list row, customer page ("Which invoice?" step); amount, date, money account, mode, reference; part payment allowed; overpayment blocked with the server's message | — (no settlement-discount field: slice 3 removes it) | INV-004 receive + cancel matches e2e; cash 13,550 on 28 Oct |
| 5.2 Cancel a receipt | Cancel with reversal dialog from invoice Payments tab and payments list | — | INV-004 payment cancelled 31 Oct leaves 5,000 owed |
| 5.3 Payments list | List with filters, row → invoice | low ask (mode/reference in rows) | list matches October receipts |
| 5.4 Refunds + refund cancel | Refund panel (refund account always picked, S21-2) from a credit note; cancel refund | — | CN-001 refund 1,000 and its cancel |
| 5.5 Credits use / undo | Per-note "Apply to an invoice" + undo; "Apply credit now" from invoice editor | N-3 for one customer-wide list | corner row 1 |
| 5.6 Slice-3 parts | Discount as a note, party-level note, overpayment kept as credit | **Batch A slice 3** | corners rows 3–8, 11 |

## Every slice follows
Research (done) → requirements (plan B BP) → UI/UX plan (BP wireframe) → components → build → integration against
the real API → tests (component, integration, browser at 1280/1024, keyboard-only, axe) → my browser review with
screenshots → your acceptance against your hand figures (red = stop) → commit announced by explicit paths.
Standards: UI-BUILD-GUIDE §17 checklist, Impeccable audit + Unslop signs on each finished screen, ux-copy for words,
WCAG 2.2 AA, S19-1 (₹ Indian grouping, brackets, DD/MM/YY, 36px rows, desktop only).

## Not in this plan
Fixes from review A (built screens) — you review those first. Phases 6–11 (plan B §4). Allocation across invoices,
write-off, invoice PDF (N-2/B-7).
