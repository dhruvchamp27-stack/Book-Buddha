# Frontend — Phase 9 (Reports): build plan (12 Dec 2026)

Why now: he lifted the hold (S50-1, "Use QBO, draft plan - ignore appfolio for now!"). Master plan row 9: Reports home
and viewer · all reports incl. Cash Flow, cash-basis P&L, statements, Customer and Supplier Balance Detail · exports
.csv/.xlsx/PDF (with the "?" warning). **Proven by (October 2025):** accrual net profit 13,850 · cash-basis P&L income 30,600 /
cost of goods sold 15,550 / net 11,750 (all expenses 18,850) · cash flow 70,000 → 80,516 (HDFC 71,966 + Cash 8,550), tie ok · Balance Sheet 1,02,110 = 360 + 1,01,750.
Same method as Phases 7, 8 and 10: one backend writer in `src/**`, Sonnet workers on screen folders that never overlap,
every slice checked by me in the browser at 1280 and 1024, one local commit per checked slice (S48-2). QBO decides
design calls (S42-1). The QBO notes used are `context/design/qbo-review/07-reports-and-exports.md` and `context/design/QBO report customize - observed 18 Nov 2026.md`.
The QBO sample company is behind a captcha today, so the A/R ageing and Balance Sheet layouts follow QBO's usual pattern
and get checked against the sample company if he unlocks it.
**STATUS: APPROVED (S50-2, "Yes to all seven") — P9-Q1..Q7 as recommended.**

## What the server has today (read from the code, 12 Dec)
| Group | Routes (`GET /reports/…`) | Filters | Export today | Gap |
|---|---|---|---|---|
| Financial statements | `profit-and-loss` (basis CASH/ACCRUAL), `balance-sheet`, `trial-balance`, `cash-flow` | business, project (not BS), from/to or as-at | P&L, BS, TB: csv/xlsx/pdf · cash flow: **none** | P&L has only income/expenses (COGS sits inside expenses: no Gross profit line) |
| Ledger | `general-ledger`, `transactions`, `transaction-detail` | business, project, customer, item, from/to | none | `transaction-detail` already gives, per account, opening · each entry with running balance · closing (accrual). **No `account` filter** (returns every account) |
| Who owes you | `customer-balance-detail`, `collections`, `receivables`, `receivables-ageing`, `customer-statement` | customer, business, project, as-at | balance detail, collections, statement: all 4 | ageing, open items: no export. Statement SCREENS already exist (`customers/:id/statement`, `suppliers/:id/statement`, Phases 5–6) |
| What you owe | `payables`, `payables-ageing`, `supplier-statement` | supplier, as-at | **none** | **no Supplier Balance Detail** (route or export) |
| Sales | `sales-by-customer`, `-by-item`, `-by-project`, `-by-business`, `project-sales`, `credit-notes`, `sales-returns`, `upcoming-recurring-invoices` (`sales-by-tax` hidden: GST parked, S44-1) | business, project, customer, item, from/to | none | export only |
| Stock | `inventory-valuation`, `-detail`, `stock-ageing`, `low-stock`, `stock-movements`, `item-profitability` | item, project, dates, as-at | detail, ageing, profitability: all 4 | rest: no export |
| Bank | `/reconciliations/:id/report`, `/bank-accounts/:code/register` | — | — | already built (Phase 7): the hub only links to them |
Rows carry account **codes**; the viewer shows names from `GET /accounts` (display only, no sums in the browser).
Export: `GET /exports/:dataset?format=csv|json|xlsx|pdf` (19 datasets, PDF for 9) + `GET /exports/:dataset/pdf-check`
(the "?" warning: `{ok, count, samples}`). Web already has `downloadExport`/`checkPdf` (`screens/settings/export/api.ts`),
`formatRupees`, `MoneyText`, `DateInput`, `Sheet`, and the P&L types/hook in `screens/projects/api.ts`. Sidebar
"Reports" points to `/soon/reports` (`app/Sidebar.tsx:88`).

## Questions for Dhruv (my recommendation first)
- **P9-Q1 Layout (QBO).** `/reports` hub: a search box, then cards Favourites · Business overview · Who owes you · What
  you owe · Sales · Stock · Projects · Bank · For my accountant, each row with a star (favourites kept on this PC).
  Clicking a report opens the viewer full width with "← Back to reports". Rec: **yes**.
- **P9-Q2 Viewer controls (QBO bar, trimmed).** Period presets (This month, Last month, This quarter, This financial
  year, Last financial year, Custom) or one "As at" date for Balance Sheet / Trial Balance / ageing · Business · Project
  · Cash | Accrual (P&L only: the server has no cash-basis Balance Sheet) · Show non-zero only. The report itself sits on a
  centred sheet: business name, report name, period; groups open and close; "Total for …" rows; ₹ shown on totals only;
  footer "Accrual basis · prepared 12 Dec 2026, 4:05 pm". Toolbar: Expand all / Collapse all · Print · Export (Excel,
  CSV, PDF; PDF runs the "?" check first and names the characters it will lose). Rec: **yes**.
- **P9-Q3 Supplier Balance Detail (new, server).** The exact mirror of Customer Balance Detail (same shape: one group
  per supplier, each open bill / debit note / unused supplier credit as a line, a group total, a grand total that ties
  to Payables), with an export dataset and PDF. Rec: **yes** (it is named in the master plan).
- **P9-Q4 Drill-down (small server add).** Click any account figure → the transactions behind it: opening balance,
  each entry with running balance, closing balance = the figure clicked; click an entry → opens the document. The
  server already works this out (`transaction-detail`); it only needs an `account` filter. Accrual figures only for now:
  on the cash-basis P&L the figures are not clickable (a cash-basis ledger would be a new server report). Rec: **yes**.
- **P9-Q5 Gross profit on the P&L (server, added fields only).** The server adds cost-of-sales rows, a cost-of-sales
  total and gross profit; the existing `income`, `expenses`, `totalExpensesPaise` and `netProfitPaise` stay exactly as
  they are, so the Phase 8 project tab, `/projects/summary` and the P&L export/PDF do not change. The screen shows
  Income → Cost of sales → **Gross profit** → Other expenses → Net profit. On cash basis, cost of sales follows the
  same cash rule the server already uses. Net profit does not move (13,850; cash 11,750). Rec: **yes**.
- **P9-Q6 Exports for every report in the viewer (server).** Add export datasets for cash flow, general ledger,
  supplier statement, supplier balance detail, both ageings, open items and the sales and stock reports. CSV + Excel for
  all; PDF for the statements, ledgers, ageings and balance details. Rec: **yes**. Settings → Export stays for bulk data.
- **P9-Q7 Left for later (not in Phase 9).** Compare columns (by month, previous period / year), the full Customize
  drawer (number format, renamed sections, header/footer styling), saved custom reports, email a report, management
  reports, GST reports (S44-1), AppFolio patterns. Rec: **agree**: these come after Phase 12 if he wants them.

## Slices (after his answers)
| Slice | What | Files (writer) | Done when |
|---|---|---|---|
| 9.0b | Backend: Q3 Supplier Balance Detail (route + dataset + PDF) · Q4 `account` filter on `transaction-detail` · Q5 cost-of-sales + gross-profit fields (added only) · Q6 new export datasets | `src/**` (one writer) | backend gate green, count only up; tests pin 13,850 and 30,600 / 15,550 / 11,750 unchanged, supplier detail = Payables, an account's closing = its TB figure, each new dataset exports |
| 9.0c | October scratch database for checking: reuse the October steps in `acceptance/oct.run.ts` + `harness.ts` (today they run on a throwaway in-memory DB) to write a FILE DB kept in the scratchpad | `book-buddha/web/e2e/seed-october.ts` (new; harness untouched) | the API on that DB returns accrual net 13,850 and Balance Sheet 1,02,110 |
| 9.1 | Reports hub page: search, cards, stars (stored on this PC), links to bank register / reconciliation reports | `web/src/screens/reports/hub/*` | type "bal" → Balance Sheet, both Balance Details; star survives a reload |
| 9.2 | Viewer shell (every report uses it): control bar (Q2), sheet header/footer, shared report table (groups, subtotals, expand/collapse, ₹ on totals, **clickable account figure that opens the drill-down**), loading / empty / error, Print, Export menu + "?" warning | `web/src/screens/reports/viewer/*` | P&L opens in the shell; Export PDF with a Gujarati name shows the warning; print preview fits A4 |
| 9.3 | Financial statements: P&L (cash/accrual, gross profit), Balance Sheet (retained earnings brought forward + this year; "Assets = Liabilities + Equity" check line), Trial Balance (debits = credits line), Cash Flow (3 sections, opening → closing, tie badge) | `screens/reports/statements/*` | the four October figures above, read on screen |
| 9.4 | Drill-down page (one account, opened by the 9.2 figure link) + General Ledger / transaction detail reports; entry → document | `screens/reports/ledger/*` | click October Sales on the P&L → ledger closes at the same figure; click an entry → that invoice |
| 9.5 | Who owes you / what you owe: customer + supplier balance detail, ageing (the server's one set of bands: 0–30, 31–60, 61–90, over 90 days), open items, collections; "Customer / Supplier statement" pick the party, then open the EXISTING statement screens (reused, not rebuilt) | `screens/reports/parties/*` | customer detail total = Receivables on the Balance Sheet; supplier detail total = Payables |
| 9.6 | Sales, stock and projects: sales by customer / item / project / business, credit notes, returns, transaction list, upcoming recurring, valuation (+ detail), stock ageing, low stock, movements, item profitability, project sales | `screens/reports/sales-stock/*` | sales by customer total = P&L Sales for October; valuation total = Inventory on the Balance Sheet |
| 9.7 | Wiring (the ONLY slice that touches `web/src/app/*`): routes `/reports` and `/reports/:key`, sidebar "Reports" goes live, query keys, TopBar search finds reports; the October walk with him | `web/src/app/*` (last) | his figures match; gates green |
Order: 9.0b and 9.0c in parallel → 9.1 and 9.2 in parallel → 9.3–9.6 in parallel (disjoint folders, all on the 9.2
shell) → 9.7. 9.3–9.6 can start on the existing routes while 9.0b lands; drill-down, gross profit and Supplier Balance Detail switch on when it does.

Gates after every slice: `npx tsc --noEmit -p .` · `-p web` · `npx vitest run --root . --dir src` · `npx vitest run
--root . web/src` · `npx vite build`; read the counts. A red ACCEPTANCE stops the slice. Money stays integer paise from the
server, and no figure is added up in the browser (totals, gross profit and running balances all come from the server).

## 9.8 Customize panel (S50-6: QBO's full Customize is in Phase 9; P9-Q7 changed). Re-checked in QBO on 12 Dec
QBO's options (notes: `context/design/qbo-review/07-reports-and-exports.md` §6) fall into two kinds:
| Kind | Options | Where it is worked out |
|---|---|---|
| **Display only** (no new figures) | Show rows/columns Active · All · Non-zero · number format (÷1000, no ₹ sign, negatives as -100 / (100) / 100-, show in red, whole rupees or up to 2 decimals) · edit section titles · header (company name, title, period; layout; alignment) · footer (date, time, basis; alignment) · empty cells as dash/blank · column colour · banded rows · gridlines | browser, formatting only: the figures stay the server's |
| **New figures** | Filters (account, account type, customer, supplier, item, project, business) · Display columns by (months, quarters, years, customer, project, business) · Compare to (previous period, previous year, YTD) with change and % columns (% of row, % of column, % of income) · calculated fields | **server** (money is never worked out in the browser) |
QBO's preset P&L variants (by Month, by Customer, Comparison, % of income, Quarterly, YTD comparison) become hub entries that
open the P&L with those Customize choices already set.

### Questions for Dhruv (my recommendation first)
- **C-Q1 Order.** 9.8a: the panel + every display-only option now (no server work) · 9.8b: server filters, display
  columns by, compare to and % columns, then the preset variants in the hub · 9.8c: Save As. Rec: **yes, in that order**.
- **C-Q2 Which reports.** Financial statements (P&L, Balance Sheet, Trial Balance, Cash Flow) get everything; list reports
  (ageing, balance detail, sales, stock) get filters, number format and the Visual tab. Rec: **yes**.
- **C-Q3 Calculated fields.** Needs a small formula engine on the server and careful tests; build after 9.8b, or leave it
  for after Phase 12. Rec: **after Phase 12**.
- **C-Q4 Save As (custom reports).** A customised report saved by name in this company's books (server, audited), listed
  in a "My custom reports" card on the hub. Rec: **yes (9.8c)**.
- **C-Q5 Company logo in the header.** No logo exists yet (logo and GSTIN wait with GST, S44-1). Rec: **leave the tick
  out until a logo can be added**.
- **C-Q6 ÷1000 and rounding.** These only change how the server's figures are shown. As in QBO, rounded rows may not add up
  to the rounded total exactly; the footer then says "Figures rounded". Rec: **yes**.

| Slice | What | Files (writer) | Done when |
|---|---|---|---|
| 9.8a | Customize side panel (Data / Visual tabs, Cancel / Apply, Clear all, a dot on the button when changed), every display-only option, kept per report on this PC | `screens/reports/viewer/customize/*` + shell hook | each option changes the sheet; reload keeps it; Print and PDF follow the visual options |
| 9.8b | Server: P&L / Balance Sheet / Trial Balance filters, columns by period / party / project / business, compare + % columns (all worked out by the server) · screens: control-bar "Display columns by" and "Compare to", a filter list in the panel, hub preset variants | `src/**` (one writer) then `screens/reports/viewer/*` | October by month: the October column = 13,850 net; previous-period column shows September; % columns match his hand figures |
| 9.8b+ | Server gap found before 9.8a (S50-8): the server-made PDF does not follow the display options. Server PDF renderer takes the Customize choices (number format, titles, header/footer, dash/blank) | `src/**` | the PDF matches the screen's choices |
| 9.8c | Save As: server table + routes (audited), "My custom reports" hub card, rename and delete | `src/**`, `screens/reports/hub/*` | a saved report reopens with the same choices after a restart |
