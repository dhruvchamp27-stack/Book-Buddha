# Frontend — Phase 6 (Buy and pay): build plan (8 Dec 2026)

Builds on `plan/UI plan B - Upcoming phases, QBO research and blueprints (8 Dec 2026).md` §1 (P6-01..11) and §4.
Branch `Prototype`. Same method as Phases 4–5 (S41, S42): shared pieces reused, Sonnet workers on files that never
overlap, every result checked by the orchestrator in the browser at 1280 and 1024 before Dhruv sees it, one local
commit per checked slice (S42-2c), push only on his yes. Slice 3 is ON HOLD (his call, 8 Dec), so Phase 6 is fenced
from it exactly as 5.1 was. Where a design call is unclear, QBO decides (S42-1).

## Facts checked in this folder (8 Dec)
- Routes exist: `/purchase-bills` (create, list by business/supplier/status, get, finalize, cancel), `/expenses`
  (same), `/purchase-returns` (create on a bill, get, balance, finalize, cancel, refunds, return-and-refund),
  `/supplier-payments` (create, list, cancel), `/payments?kind=supplier`, `/reports/supplier-statement`,
  `/reports/payables(-ageing)`, opening supplier credits (use, undo, receipts, reverse), `/attachments`, `/bills/scan`.
- `GET /purchase-bills` and `/:id` already carry subtotal, discount, extra charge, taxable, tax, round off, total and
  **paid** (payments + opening-credit uses). Lists and the bill view need no new route.
- **Not there:** a totals preview for a bill or an expense being typed (money never computed in the browser), a
  draft-edit route, a draft cancel or delete (only FINALIZED can be cancelled), `GET /suppliers/:id`, one
  supplier-wide credits list, debit-note credit use (slice 3 Task 5).
- Numbering (S17-4c): a supplier's bill keeps the **supplier's own number**, typed from the paper (`number` is
  required in the body). Returns get the app number from the server (today PR-, DN- after slice 3): never hardcoded.

## Questions for Dhruv — ANSWERED 8 Dec (S43-2): plan OK · Q1 yes · Q2 **two boxes** · Q3 Save and post only
- **P6-Q1** Add four read-only routes in `book-buddha/src/api/document-read-routes.ts`, no migration (same as S42-2a):
  `POST /purchase-bills/preview`, `POST /expenses/preview`, `GET /suppliers/:id`, `GET /suppliers/:id/credits`.
  Rec: **yes**. Without them the bill editor shows "figures appear after saving".
- **P6-Q2** Bill number field: one box "Supplier's bill no." stored in `number`; the second optional
  `supplierInvoiceNumber` stays hidden. Rec: **yes**.
- **P6-Q3** Drafts are a dead end today (no edit, no cancel, no delete). Rec: the editor's only button is
  **"Save and post"** (one PostingConfirm when needed); drafts come only from a bill scan (later slice), and a draft's
  view offers "Post". No "Save draft" on bills/expenses until a draft-edit route exists.

## Slices (order and parallel)

| Slice | What | Files (owner) | Waits on | Done when |
|---|---|---|---|---|
| 6.0 Read routes | The four P6-Q1 routes + tests; preview = same arithmetic as `getPurchaseBill` / `purchaseEntry`, no save | `src/api/document-read-routes.ts` + its test (backend worker) | P6-Q1 | preview of PB-002 body = 2,500 + 450 = 2,950; tsc 0; backend suite green |
| 6.1 Bills list | `/bills`: tabs All · Draft · Unpaid · Overdue · Paid · Cancelled (counts); supplier + search filter; row action by state (Post / Pay / View) | `web/src/screens/bills/list/*` | — | PB-001 18,000 paid 18,000 → Paid; PB-002 2,950 Paid |
| 6.2 Bill editor | `/bills/new`: supplier, supplier's bill no., bill date, due date, fair, lines (item, qty, rate, GST %), bill discount, extra charge, round off, On credit / Paid now (account, mode, ref); TotalsPanel from 6.0; Save and post | `web/src/screens/bills/editor/*` (reuses PartyPicker, LineItemsGrid, TotalsPanel via **additive** props only; invoice tests unchanged = proof) | 6.0, P6-Q2/Q3 | PB-001 and PB-002 entered and posted; past-month date shows ONE dialog; double click posts once |
| 6.3 Bill view | `/bills/:id`: document + rail (status, total, paid, balance, Pay, New return, Cancel, Print); tabs Payments · Returns · Attachments · History; Post a draft; Cancel with reason (server refusal shown in place) | `web/src/screens/bills/view/*` | — | cancel PB-002 unpaid-in-credit case → TB unchanged; cancel with a return → server message |
| 6.4 Expenses | `/expenses` list + one-screen form (payee/supplier optional, date, category, description, amount, GST, paid from or On credit, fair, receipt file) + view/cancel | `web/src/screens/expenses/*` | 6.0 for the GST figure | EXP-001 2,000 + 360 = 2,360 cash, on the fair |
| 6.5 Pay supplier | Side panel from bill view, bill row, expense view: amount (prefilled balance), date, paid from, mode, reference. **No discount field** (slice 3). Supplier payments list (`/payments` gains a Customers / Suppliers switch) + cancel with reversal | `web/src/screens/supplier-payments/*`, payments list switch | — | PB-001 paid 18,000 by HDFC cheque CHQ 000451; cancel → 18,000 owed again |
| 6.6 Supplier returns | "New return" from a bill: tick lines, return qty capped, reason, date; preview "reduces what you owe by ₹X"; view with balance; Refund panel (account always picked, S21-2) + cancel refund; "Return and refund now" on paid-at-once bills | `web/src/screens/supplier-returns/*` | — | PR-001: 10 Novel A @ 150 = 1,500 on paid PB-001 → supplier credit 1,500; corner row 2 (bill 2,000 paid, return 500 → statement 500 Dr; refund → 0) |
| 6.7 Supplier credits | Supplier page "Credits" panel: opening supplier credits (Use on a bill + Undo, Refund, cancel refund) and return credits (Refund) from `GET /suppliers/:id/credits` | `web/src/screens/supplier-credits/*` | 6.0 | use opening credit on a bill → bill balance drops; undo → back |
| 6.8 Supplier statement | Statement panel (mirror of CustomerStatementPanel) from supplier page and bill view | `web/src/screens/supplier-payments/SupplierStatementPanel.tsx` | — | Om Publishers statement ties to Payables − Supplier Credits |
| 6.9 Wiring | Routes, sidebar entries (Bills, Expenses, Supplier payments), supplier panel buttons (New bill, Pay, Statement, Credits) | `web/src/app/router.tsx`, `Sidebar.tsx`, supplier panel (ONE owner, last) | 6.1–6.8 | every link leads somewhere real |

**Parallel:** 6.0 (backend) ‖ 6.1 ‖ 6.4-list → 6.2 ‖ 6.3 → 6.5 ‖ 6.6 → 6.7 ‖ 6.8 → 6.9. Router/sidebar
touched only in 6.9 (workers export pages; the orchestrator wires).

## Held (not in this plan)
- **6.x slice-3 parts** (wait for his call on slice 3): debit-note credit used on a later bill/expense + undo, a
  debit note on an expense or with no bill, discount as a debit note, "Debit note / DN-" label, overpayment to credit.
- **Bill scan → draft (P6-05)**: routes exist (R15); a later slice after the response shape is read.
- Payables ageing view (P6-11) → Phase 9 report viewer.

## Every slice follows
Contract first (read the route and its zod body) → layout (BP + QBO) → states → words (`design:ux-copy`) → build →
tests (component, integration against the real API, browser 1280/1024, keyboard-only) → orchestrator browser check
with screenshots → his acceptance against his hand figures (red = stop) → local commit announced by explicit paths.
Standards: UI-BUILD-GUIDE §17, Impeccable + Unslop signs, WCAG 2.2 AA, S19-1 (₹ Indian grouping, brackets,
DD/MM/YY, 36px rows, desktop only). Money only from the backend. Gates from `book-buddha/`: tsc ×2, vitest, vite build.
