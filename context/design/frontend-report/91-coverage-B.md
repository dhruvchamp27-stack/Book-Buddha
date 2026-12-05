# 91 — Coverage matrix, groups 20–25

Counts seen in code: `server.ts` holds **131** route registrations (not 112 as the common brief says); the 11 `*-routes.ts` files hold 57 more (attachment 5, backup 3, bank-account 9, bank-rules 6, cash-flow 2, export 1, import 4, money-movement 6, reconciliation 9, review-queue 9, statement-import 3). Two of them are loops that register two URLs each (`/imports/preview|commit`, `/bank-statements/preview|commit`), so 190 distinct method+URL pairs. Status words: built / partial / not built.

## (a) app-flow sections in groups 20–25's scope

| app-flow § | Title | Screen(s) | Note |
|---|---|---|---|
| §6.5 | Bills & expenses | S20.6–S20.13, S20.16 | "attach file" = S21.10; "recurring (period auto-written)" has no screen (recurring is for sales invoices only) |
| §6.6 | Purchase orders | S20.5 | not built |
| §7.1–7.5 | Payments & money (customer side) | no screen here — groups 10–15 (money in) | supplier side (money out) = S20.16, S20.10 |
| §8.1 | Fair list | S22.1 | |
| §8.2 | Create / edit fair | S22.2 | edit not built |
| §8.3 | Fair detail / P&L | S22.3 | |
| §8.4 | Fair invoicing | S22.4 | uses A's invoice routes |
| §8.5 | End of fair incentive | S22.5 | uses S20.12 and A's stock adjustment |
| §9.1 | Subscription flag | S22.6 | not built |
| §9.2 | Advance invoice | S22.7 | not built |
| §9.3 | Linked challan | S22.8 | not built |
| §9.4 | Price variance | no own screen — rule inside S22.8 | not built |
| §9.5 | Variance / settlement | S22.9 | not built |
| §10.1 | Reports home | S23.1 | |
| §10.2 | Report viewer | S23.2 | |
| §10.3 | Customize panel | S23.3 | |
| §10.4 | Simple report builder | S23.16 | not built |
| §11.1 | Settings home | S24.1 | |
| §11.2 | Numbering patterns | S24.2 | read-only explainer (S17-4, S17-9) |
| §11.3 | Financial year | S24.3 (+ S25.3 lock) | |
| §11.4 | Lists | S24.5, S24.6 | |
| §11.5 | Central custom fields | S24.7 | not built |
| §11.6 | Product defaults | S24.8 | not built |
| §11.7 | Email account | S24.9 | not built |
| §11.8 | Business identity | S24.10 | partial |
| §11.9 | Other | S24.11 | mostly not built |
| §12.1 | Audit log viewer | S25.1 | partial |
| §12.2 | Technical error log | S25.2 | not built |
| §12.3 | FY lock | S25.3 | |
| §12.4 | Import (two-phase) | S25.4, S25.5, S20.13 | |
| §12.5 | Export | S25.6, S23.15 | |
| §12.6 | Backup & restore | S25.7, S25.8 | restore: no route by design |
| §12.7 | Reliability states (global) | no screen — shared rules G1/G2 (every file), A-2, ST-2, R-1 | |
| Part C | Cancel-with-reversal | no screen — CancelWithReversalDialog component (S20.8, 20.10, 20.12, 20.16, 21.8, 21.9) | |
| Part D | Global states | no screen — each screen's §7 | |
| Part E | Flagged gaps | questions in each screen's §9 (#2, #3, #5, #7 touched) | |
| Architecture §13 reports 1–6 | Customer statement, balance detail, collections, stock ageing, valuation detail, item profitability | S23.13 | |

app-flow §1–§5 and §6.1–6.4 are groups 10–15's (setup/login, shell, customers, items, sales documents) — see "covered in groups 10–15".

## (b) Routes in groups 20–25's domains

### Suppliers, purchases, expenses, money out (server.ts)

| Route | Screen | Status |
|---|---|---|
| `POST /suppliers` | S20.2 | built |
| `GET /suppliers` | S20.1, S20.3 | built |
| `PATCH /suppliers/:id` | S20.2 | built |
| `POST /suppliers/:id/active` | S20.1, S25.11 | built (not enforced until R14-2) |
| `POST /expense-categories`, `GET /expense-categories` | S20.12, S24.5 | built (no edit) |
| `POST /purchase-bills` | S20.7 | built |
| `GET /purchase-bills` | S20.6, S20.3 | built |
| `GET /purchase-bills/:id` | S20.8 | built |
| `POST /purchase-bills/:id/finalize` | S20.8 | built |
| `POST /purchase-bills/:id/cancel` | S20.8 | built |
| `POST /purchase-returns` | S20.9 | built |
| `GET /purchase-returns`, `GET /purchase-returns/:returnId` | S20.9, S20.10 | built |
| `POST /purchase-returns/:returnId/finalize`, `/cancel` | S20.10 | built |
| `GET /purchase-returns/:returnId/balance` | S20.10 | built |
| `POST /purchase-returns/:returnId/refunds` | S20.10 | built |
| `POST /expenses`, `GET /expenses`, `GET /expenses/:id` | S20.11, S20.12 | built |
| `POST /expenses/:id/finalize`, `/cancel` | S20.12 | built |
| `POST /supplier-payments`, `GET /supplier-payments` | S20.16, S20.3, S20.8 | built |
| `POST /supplier-payments/:paymentId/cancel` | S20.16 | built |
| `POST /opening-supplier-balances`, `GET …` | S20.14 | built |
| `POST /opening-supplier-balances/:id/settlements`, `/reverse` | S20.14 | built |
| Purchase orders (any) | S20.5 | **not built** |

### Reports (server.ts unless noted)

| Route | Screen | Status |
|---|---|---|
| `GET /reports/trial-balance` | S23.4 | built (NET, S10-5) |
| `GET /reports/profit-and-loss` | S23.5, S22.3 | built |
| `GET /reports/balance-sheet` | S23.6 | built (no fairId) |
| `GET /reports/general-ledger` | S23.7 | built |
| `GET /journal-entries` | S23.7 (and S25.1 trace) | built |
| `GET /reports/receivables` | S23.8 | built (shared with A, Money in) |
| `GET /reports/receivables-ageing` | S23.8 | built (shared with A) |
| `GET /reports/payables`, `/reports/payables-ageing` | S20.15, S23.9 | built |
| `GET /reports/supplier-statement` | S20.4, S23.10 | built |
| `GET /reports/fair-sales`, `/reports/sales-by-fair` | S23.11, S22.1, S22.3 | built |
| `GET /reports/cash-flow` (cash-flow-routes.ts) | S23.12 | built |
| `GET /reports/customer-statement`, `customer-balance-detail`, `collections`, `stock-ageing`, `inventory-valuation-detail`, `item-profitability` | S23.13 | built |
| `GET /reports/sales-by-item`, `sales-by-customer`, `sales-by-business`, `sales-by-tax`, `credit-notes`, `sales-returns`, `transactions`, `transaction-detail`, `stock-movements`, `inventory-valuation`, `low-stock`, `upcoming-recurring-invoices` | S23.14 | built |
| `GET /exports/:dataset` (export-routes.ts) | S23.15, S25.6 | built (19 datasets) |
| `GET /audit-events` | S25.1 | partial (3 fields) |

### Fairs, financial years, chart of accounts, settings

| Route | Screen | Status |
|---|---|---|
| `GET /fairs`, `POST /fairs` | S22.1, S22.2 | built (no edit, no get-by-id) |
| `GET /financial-years`, `POST /financial-years` | S24.3 | built |
| `POST /financial-years/:id/lock` | S24.3, S25.3 | built |
| `GET /accounts`, `POST /accounts`, `PATCH /accounts/:code`, `POST /accounts/:code/active` | S24.6 | built |
| `PUT /chart-accounts/:code/cash-flow-section` (cash-flow-routes.ts) | S24.6, S23.12 | built |
| `GET /payment-modes`, `POST /payment-modes`, `PATCH /payment-modes/:code` (bank-account-routes.ts) | S24.5 | built |
| `POST /companies`, `POST /businesses` (identity edits) | S24.10 | create built; edit not built (routes themselves = groups 10–15, setup) |

### Banking (all in `*-routes.ts`)

| Route | Screen | Status |
|---|---|---|
| `GET/POST /bank-accounts`, `PATCH /bank-accounts/:code`, `POST /bank-accounts/:code/deactivate`, `/reactivate` | S21.1 | built |
| `GET /bank-accounts/:code/register` | S21.2 | built |
| `POST /bank-statements/inspect`, `/preview`, `/commit`, `GET /bank-statements/imports` | S21.3 | built |
| `GET /bank-feed/lines`, `PATCH /bank-feed/lines/:id`, `GET …/matches`, `POST …/add`, `/uncategorise`, `/transfer`, `/match`, `/exclude`, `/undo` | S21.4 | built (REV: past-month preview returns 400) |
| `GET/POST /bank-rules`, `PATCH`, `DELETE /bank-rules/:id`, `POST /bank-rules/reorder`, `/test` | S21.5 | built |
| `GET/POST /reconciliations`, `GET /reconciliations/:id`, `POST …/ticks`, `PATCH …/:id`, `POST …/finish`, `/undo`, `/discard` | S21.6 | built |
| `GET /reconciliations/:id/report` | S21.7 | built |
| `GET/POST /internal-transfers`, `POST /internal-transfers/:id/cancel` | S21.8 | built (HTTP body cannot carry `confirmBackdatedMonth`) |
| `GET/POST /vouchers`, `POST /vouchers/:id/cancel` | S21.9 | built (same gap) |
| `POST /attachments`, `GET /attachments`, `GET /attachments/:id`, `GET /attachments/:id/content`, `DELETE /attachments/:id` | S21.10 (panel used by S20.3, 20.7, 20.8, 20.12, 22.3) | built |

### Admin and safety

| Route | Screen | Status |
|---|---|---|
| `GET /imports/kinds`, `POST /imports/inspect`, `/preview`, `/commit` | S25.4, S25.5, S20.13 | built |
| `GET /imports/last?companyId=` | S25.4 | built |
| `POST /backups`, `GET /backups` | S25.7 | built |
| `POST /backups/:id/verify` | S25.7, S25.9 | built |
| Restore | S25.8 | **no route, by design** |
| Audit chain verify | S25.1, S25.9 | **no route** (function exists) |
| Error log | S25.2 | **not built** |
| `POST /customers/:id/active`, `/items/:id/active`, `/suppliers/:id/active`, `/accounts/:code/active` | S25.11 | built; enforcement not built |
| Fair `active` | S25.11 | not built |

## covered in groups 10–15 (route families seen that belong to groups 10–15's domains)

| Family | Routes (server.ts) | Where B touches them |
|---|---|---|
| Login and setup | `GET /health`, `GET /auth/status`, `POST /auth/setup`, `/auth/login`, `/auth/logout`, `GET /auth/session`, `POST /auth/change-password`, `/auth/recover`, `/auth/recovery-code`, `GET/POST /companies`, `GET/POST /businesses` | S24.10 reads company and business |
| Customers | `GET/POST /customers`, `GET /customers/duplicates`, `PATCH /customers/:id`, `POST /customers/:id/active`, `DELETE /customers/:id` | S22.2 host picker; S22.6 flag; S25.11 |
| Items and stock | `GET/POST /items`, `PATCH /items/:id`, `POST /items/:id/active`, `POST /inventory/movements`, `GET /inventory/movements`, `POST /inventory/write-downs`, `POST /inventory/movements/:id/reverse`, `POST /inventory/journal-backfill`, `GET /inventory/stock` | S20.7 item picker; S22.5 stock adjustment |
| Sales documents | `POST/GET/PUT /invoices`, `GET /invoices/:invoiceId`, `…/finalize`, `…/cancel`, `POST/GET /invoices/:invoiceId/payments`, `POST /quotations`, `POST /quotations/:quotationId/convert`, all `/credit-notes…` routes (create, list, get, finalize, balance, refunds, applications, cancel), `/recurring-invoices…` (create, list, get, patch, deactivate, generate) | S22.4 fair invoice uses `POST /invoices` and `finalize` |
| Money in | `POST /payments/:paymentId/cancel`, `POST/GET /invoices/:invoiceId/payments`, credit-note refunds and applications | – |
| Opening balances (customer and general) | `POST/GET /opening-balances`, `POST /opening-balances/:id/reverse`, `POST/GET /opening-customer-balances`, `…/receipts`, `…/reverse` | S25.5 imports them |
| Dashboard / shell | no routes of their own | – |

## Backend features with no screen anywhere in app-flow (and the screen I gave them)

| Feature | Screen given | Why |
|---|---|---|
| Banking: accounts, register, statement import, review queue, bank rules, reconciliation, transfers, vouchers (R12) | S21.1–S21.9 | app-flow has no banking section (only "bank-transaction rules" in §11.9) |
| Attachments on records | S21.10 | app-flow §6.5 only says "attach file" |
| Purchase returns and supplier refunds (R8) | S20.9, S20.10 | app-flow §7.4 covers the sales side only |
| Supplier statement, payables view and ageing | S20.4, S20.15, S23.9, S23.10 | §10.1 names A/P aging only |
| Opening supplier balances and settlements | S20.14 | spec lists opening balances in set-up |
| Bill discount rules (S17-7, S17-10, S18-1) | S20.7 | no app-flow entry |
| Expense categories | S20.12, S24.5 | §6.5 says categories = chart of accounts |
| Cash-flow statement and per-account section (R13) | S23.12, S24.6 | §10.1 lists Cash Flow only by name |
| §13 reports 1–6, other built reports | S23.13, S23.14 | |
| Backups: create, list, verify (R11) | S25.7 | §12.6 mentions backup and restore only |
| Integrity checks | S25.9 | not in app-flow |
| Pre-opening history items (F) | S25.10 | no app-flow entry |
| Archive masters R14 (Active / Inactive) | S25.11 | from FD §F and S18-2 |
| Settable "today" and back-dating confirm (G, Q12) | S24.4, BackdateConfirm in every posting screen | no app-flow entry |
| Imports `GET /imports/last` per-company summary | S25.4 | added in P2 |
| Payment modes | S24.5 | §11.4 lists "payment methods" |

## Backend findings (for the backend track)

| # | Finding | Where |
|---|---|---|
| 1 | `server.ts` has 131 route registrations, not 112 | this file, top |
| 2 | Internal transfers and vouchers check `confirmBackdatedMonth` in the posting code but their HTTP body schemas (`transferBody`, `voucherBody` in money-movement-routes.ts) do not list it, so a past-month transfer or voucher cannot be confirmed over HTTP. Not in HOT's REV list | S21.8, S21.9, S24.4 |
| 3 | No route returns the app's "today", so screens cannot tell when BackdateConfirm is needed; there is also no setting stored | S20.7 Q1, S24.4 |
| 4 | `GET /audit-events` returns only action, entity id and time (no actor, reason or before/after, no filters); `verifyAuditChain` has no route | S25.1, S25.9 |
| 5 | Purchase bills and expenses have no draft-edit route and their cancel routes take no reason | S20.7, S20.8, S20.12 |
| 6 | `GET /purchase-returns` filters by bill only; `GET /expenses` and bills lack a fair filter; `GET /fairs` has no get-by-id or edit | S20.3, S22.3, S22.2 |
| 7 | Expense `number` is required and typed, while S17-4 only has Claude's reading for expenses | S20.11 Q1 |
| 8 | Restore, automatic backup (`runAutomaticBackup`) and error log are not reachable from any route | S25.7–S25.8, S25.2 |
| 9 | `fair-sales` and `sales-by-fair` both exist; difference not verified | S23.11 |
