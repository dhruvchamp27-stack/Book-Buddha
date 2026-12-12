# Frontend — Phase 11 (Home and first run): build plan (12 Dec 2026)

Master plan row 11: Dashboard (D6) · first-run wizard polished end to end · whole-app review (navigation, consistency).
**Proven by:** a brand-new install goes from first run to the first invoice with no help, and every home figure equals
its report to the paisa. Same method as Phases 7–10: one backend writer in `src/**`, Sonnet workers on screen folders
that never overlap, every slice checked by me in the browser at 1280 and 1024, one local commit per checked slice (S48-2).
QBO notes used: `context/design/qbo-review/workings-02-shell-and-dashboard.md` (QBO "Business at a glance").
**STATUS: APPROVED (S51-9, "Yes to all seven") — P11-Q1..Q7 as recommended.**

## What exists today (read from the code, 12 Dec)
- **No home screen.** `/` sends you to `/invoices` (`web/src/app/router.tsx:101`); sidebar "Home" points to a
  "coming soon" page (`app/Sidebar.tsx:48`). The master plan screen list calls S11.6 "BUILT": that is wrong.
- **First run exists:** `screens/setup/SetupWizard.tsx`, 5 steps (Your company · Your businesses · Financial year ·
  Chart of accounts · Cash and bank). It ends in the app with nothing telling a new person what to do next.
- **Server pieces, no dashboard route** (all follow the business switcher via `businessId`):

| Figure | Route today | October value | Gap |
|---|---|---|---|
| Owed to you | `/reports/receivables/totals` (same open items as Receivables + ageing) | 5,000 (1 invoice) | none |
| Overdue / not due / drafts / paid 30 days | `/invoices/summary` | 0 / 5,000 / 0 / 31,960 | invoices only: opening balances not in it |
| You owe | `/reports/payables/totals` | 0 | overdue split only in payables ageing |
| Cash and bank | `/bank-accounts` (one balance per bank account) | HDFC 71,966 | **no total; Cash (8,550) not in the list.** The browser may not add money |
| Bank lines to review | `/bank-feed/lines`, `/match-summary` | per account only | **no count across accounts** |
| Profit | `/reports/profit-and-loss` | Oct accrual net 13,850 | none |
| Low stock | `/reports/low-stock` | none | none |

## Questions for Dhruv (my recommendation first)
- **P11-Q1 What the home shows (D6).** Four tiles: **Owed to you · Overdue · You owe · Cash and bank**; under them a
  **Needs attention** list and a **Profit** card. No chart for now (QBO's charts clip at 1024; a cash chart can join in
  Phase 13 if you want it). Each tile opens its report. Rec: **yes**.
- **P11-Q2 Needs attention rows.** Overdue invoices (count, oldest days late) · bills overdue or due in 7 days · bank
  lines waiting for review (per account) · draft invoices · recurring invoices due in 7 days · items running low. A row
  shows only when its count is above 0; each opens the filtered list. Rec: **these six**.
- **P11-Q3 Profit card.** Net profit with income and expenses under it, for **This month** by default (picker: This
  month · Last month · This financial year), accrual basis, dates from the app's "today" (not the PC clock). Rec: **yes**.
- **P11-Q4 Home is where you land** after sign-in and after first run (today: Invoices). Rec: **yes**.
- **P11-Q5 A brand-new company** (nothing posted yet) shows three first steps instead of empty tiles: **Add a
  customer · Create your first invoice · Set up your bank account** — each ticks itself off when done. Rec: **yes**.
- **P11-Q6 Figures exact, like the reports** (₹80,516.00), not rounded on the tiles, so no tile ever "doesn't match"
  a report. Rec: **exact**.
- **P11-Q7 Dead sidebar entries** (Challans, Purchase orders: no screen yet). Rec: **keep them greyed with "Coming
  later"** rather than hide them, so the menu does not change shape when they arrive.

## Slices
| # | What | Who | Done when |
|---|---|---|---|
| 11.0 | **Server `GET /dashboard?businessId=`**: one read-only route with separate sections — receivables (owed, overdue, count, oldest), payables (owe, overdue, due in 7 days), cash (total + each Cash/bank account, total = Cash Flow closing), profit (period, income, expenses, net from the P&L function), attention counts, `today`, `isFresh`. Each section built in its own try, so one failure shows `{ok:false}` for that card only. Uses the same repository functions as the reports | backend worker, `src/**` | tests: every figure equals its report route on October **and** on the second-state DB; writes nothing (audit count unchanged) |
| 11.1 | **Home screen** `/home`: tiles, Needs attention, Profit card; skeleton and Retry per card; links into reports and filtered lists; sidebar Home; landing after sign-in | web worker, `screens/home/**` + router/sidebar lines | tests; I check at 1280/1024 that tiles equal the reports |
| 11.2 | **First run, end to end:** I walk a blank scratch DB (own ports) from first run to the first invoice; small snags fixed, bigger ones listed for you first; brand-new company home (Q5) | me + web worker, `screens/setup/**`, `screens/home/**` | a new install reaches the first invoice with no help; walk notes in Testing.md |
| 11.3 | **Whole-app navigation review:** every sidebar entry, "coming soon" stub, Back link and page title checked once; small fixes made, larger ones listed. Sizes, keyboard and accessibility stay in Phase 13 | me | list of findings in Testing.md, small fixes committed |

**Second test state.** October has nothing overdue, nothing owed to suppliers and no low stock, so it proves little
here. A copy of the October DB gets a few extra entries (an overdue invoice, an unpaid bill due soon, a bank line for
review, an item below its reorder level) through a seed script; I work the expected figures and you check them.

**Not disturbing your walk.** Your walk uses this checkout's web server (:5175) and the October API (:3002). Server work
(11.0) only changes `src/**` and its tests, so it can start now without touching those. Screen work (11.1–11.3) starts
after your walk, or on separate ports with a copy of the DB.

**Proof (October):** Owed to you 5,000 · Overdue 0 · You owe 0 · Cash and bank 80,516 = HDFC 71,966 + Cash 8,550 ·
October profit 13,850 (accrual). Plus the second-state figures once you have checked them.
