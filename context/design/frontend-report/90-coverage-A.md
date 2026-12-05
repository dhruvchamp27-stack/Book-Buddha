# 90 — Coverage matrix, groups 10–15

Route source: `book-buddha/src/api/server.ts` (131 registrations counted by grep) plus the `*-routes.ts` files. Status words: built, partial, not built.

## (a) app-flow sections to screens

| app-flow § | Screen | Note |
|---|---|---|
| Part A first-run journey | S10.1–S10.9 | order conflict with API (O10.1) |
| §1.1 Welcome / Google sign-in | S10.1 | not built; OPEN |
| §1.2 Create company | S10.2 | built |
| §1.3 Create business(es) | S10.3 | built |
| §1.4 Chart of accounts | S10.4 | partial (no template list) |
| §1.5 Financial year | S10.5 | built |
| §1.6 Numbering patterns | S10.6 | partial (fixed format only) |
| §1.7 Opening balances | S10.7 | built |
| §1.8 Set app password | S10.8 | built (plus recovery code, S6-3) |
| §1.9 Setup complete | S10.9 | client only |
| §2.1 App-password login | S10.10 | built |
| §2.2 Dashboard / Home | S11.6 | OPEN content, options given |
| §2.3 Navigation + business switcher | S11.1, S11.2 | |
| §2.4 Session expiry | S10.11 | partial |
| §2.5 Forgot password | S10.12 | built via recovery code, conflicts with spec text |
| Settable "today" (Q12, S17-13) | S11.3, S11.4 | not user-reachable yet |
| Part D global states | S11.5 | |
| §3.1 Customer directory | S12.1 | |
| §3.2 Create / edit customer | S12.2 | |
| §3.3 Customer detail | S12.3 | |
| §3.4 Account statement | S12.4 | |
| §3.5 Merge tool | S12.5 | not built |
| §3.6 Delete / deactivate | S12.6 | partial (R14 not built) |
| §4.1 Item list | S13.1 | |
| §4.2 Create / edit item | S13.2 | |
| §4.3 Stock-in / adjustment | S13.3 | |
| §4.4 Low-stock alerts | S13.4 | |
| §4 "behind the scenes" (FIFO, reserve, negative blocked) | no screen — engine behaviour; surfaces as messages in S14.2, S13.5 | |
| Stock write-down (S10-4), stock tie-out (R4c) — not in app-flow | S13.5, S13.6 | added from rulings and prototype |
| §5.1 Invoice list | S14.1 | |
| §5.2 Create / edit invoice | S14.2 | |
| §5.3 Draft and autosave | S14.2 (DraftIndicator) | |
| §5.4 Receive payment on invoice | S15.1 (opened from S14.3) | |
| §5.5 Cancel / edit finalised invoice | S14.3 | edit not built |
| §6.1 Quotations | S14.4 | |
| §6.2 Credit notes | S14.5 (apply/refund in S15.4) | |
| §6.3 Challans | S14.6 | not built |
| §6.4 Recurring invoices | S14.7 | |
| §6.5 Bills and expenses | no screen in A — covered in groups 20–25 | |
| §6.6 Purchase orders | no screen in A — covered in groups 20–25 (no PO route seen in server.ts) | |
| R9 attachments on documents | S14.8 | |
| §7.1 Payments list | S15.3 | |
| §7.2 Receive / allocation | S15.1, S15.2 | allocation not built |
| §7.3 Customer credit | S15.4 (+ S12.3 figure) | advances not built |
| §7.4 Refund / return / write-off | S15.5, S15.6 | write-off not built |
| §7.5 Payment immutability | S15.7 | edit not built |
| Part C secondary flows | forgot password S10.12, session S10.11, merge S12.5, cancel S14.3/S15.7 | |
| Part E gaps 1–4 | O11.9 (dashboard), O12.8 (summary panel), O14.12 (custom fields), O12.4 (Save and add another) | |
| §8 Fairs, §9 Subscriptions, §10 Reports, §11 Settings, §12 Admin | covered in groups 20–25 | |

## (b) Routes to screens (my domains)

| Route | Screen(s) | Status |
|---|---|---|
| `GET /health` | S11.1 (startup check) | built |
| `GET /auth/status` | S10.1, S10.10 | built |
| `POST /auth/setup` | S10.8 | built |
| `POST /auth/login` | S10.10 | built |
| `POST /auth/logout` | S11.1 | built |
| `GET /auth/session` | S10.11, S11.1 | built |
| `POST /auth/change-password` | Settings (B); used by S10.8 note | built |
| `POST /auth/recover` | S10.12 | built |
| `POST /auth/recovery-code` | Settings (B) / S10.8 | built |
| `GET /companies`, `POST /companies` | S10.2, S11.2 | built |
| `GET /businesses`, `POST /businesses` | S10.3, S11.2 | built |
| `GET /financial-years`, `POST /financial-years` | S10.5 | built |
| `POST /financial-years/:id/lock` | no screen in A — Admin FY lock (B); S11.5 shows its effect | built |
| `POST /opening-balances`, `GET`, `POST /:id/reverse` | S10.7 | built |
| `POST/GET /opening-customer-balances`, `/:id/receipts`, `/:id/reverse` | S10.7, S15.1 | built |
| `POST/GET /opening-supplier-balances`, `/:id/settlements`, `/:id/reverse` | S10.7 (supplier tab) | built |
| `GET /accounts`, `POST /accounts`, `PATCH /accounts/:code`, `POST /accounts/:code/active` | S10.4 | built |
| `GET /customers` | S12.1, S12.3, pickers | built |
| `GET /customers/duplicates` | S12.2, S12.5 | built |
| `POST /customers`, `PATCH /customers/:id` | S12.2 | built |
| `POST /customers/:id/active` | S12.6, S12.1 bulk | built (flag only) |
| `DELETE /customers/:id` | S12.6 | built |
| Customer merge | S12.5 | not built |
| `GET /items`, `POST /items`, `PATCH /items/:id`, `POST /items/:id/active` | S13.1, S13.2 | built |
| `GET /inventory/stock` | S13.1, S13.6 | built |
| `GET /inventory/movements`, `POST /inventory/movements` | S13.3, S13.5 | built |
| `POST /inventory/write-downs` | S13.5 | built |
| `POST /inventory/movements/:id/reverse` | S13.5 | built |
| `POST /inventory/journal-backfill` | S13.6 | built |
| `POST /invoices`, `PUT /invoices/:invoiceId`, `GET /invoices`, `GET /invoices/:invoiceId` | S14.1, S14.2, S14.3 | built |
| `POST /invoices/:invoiceId/finalize`, `/cancel` | S14.2, S14.3 | built |
| `GET/POST /invoices/:invoiceId/payments` | S15.1, S14.3 | built |
| `POST /payments/:paymentId/cancel` | S15.7 | built |
| `POST /quotations`, `POST /quotations/:quotationId/convert` | S14.4 | built (list is `GET /invoices`) |
| `POST/GET /credit-notes`, `GET /credit-notes/:id`, `/finalize`, `/cancel` | S14.5 | built |
| `GET /credit-notes/:id/balance`, `POST /:id/refunds`, `/:id/applications` | S15.4 | built |
| `POST/GET /recurring-invoices`, `GET/PATCH /:templateId`, `/:templateId/deactivate`, `/generate` | S14.7 | built |
| `/attachments` (GET, POST), `/attachments/:id` (GET, DELETE), `/attachments/:id/content` | S14.8, S12.3 | built |
| `GET /reports/receivables`, `/receivables-ageing`, `/customer-statement`, `/customer-balance-detail`, `/collections` | S12.3, S12.4, S14.1, S11.6 | built (reports owned by B; used here) |
| `GET /reports/low-stock`, `/inventory-valuation` | S13.4, S13.1, S13.6 | built |
| `GET /reports/credit-notes`, `/sales-returns` | S14.5 link | built |
| `GET /reports/upcoming-recurring-invoices` | S14.7, S11.6 | built |
| `GET /reports/trial-balance` | S13.6 (Inventory figure) | built |
| `GET /audit-events` | S12.3 History, S14.3 History | built (owned by B Admin audit log) |
| `GET /payment-modes` | S15.1 | built (bank-account-routes.ts) |
| `/imports/kinds`, `/imports/inspect`, `/imports/preview`, `/imports/commit`, `/imports/last` | S10.7 (opening kinds); other kinds B | built |
| Routes that do not exist but screens need | list-all-payments (S15.3), multi-invoice allocation (S15.2), write-off (S15.6), challans (S14.6), merge (S12.5), read/set "today" (S11.3), get customer by id (S12.3), quotation statuses (S14.4), edit finalised invoice (S14.3), payment edit (S15.7), chart templates (S10.4), numbering settings (S10.6) | not built |

## covered in groups 20–25 (seen, not mine)

| Route family | Why B |
|---|---|
| `/suppliers` (GET, POST, PATCH, `/:id/active`) | suppliers |
| `/expense-categories`, `/expenses` (+finalize, cancel) | expenses |
| `/purchase-bills` (+finalize, cancel), `/purchase-returns` (+finalize, cancel, balance, refunds) | purchases |
| `/supplier-payments` (+ `/:paymentId/cancel`), `/reports/payables`, `/payables-ageing`, `/supplier-statement` | purchases |
| `/fairs` (GET, POST), `/reports/sales-by-fair`, `/reports/fair-sales` | fairs |
| `/reports/*` not listed above (trial-balance, profit-and-loss, balance-sheet, general-ledger, sales-by-*, transactions, transaction-detail, stock-ageing, stock-movements, inventory-valuation-detail, item-profitability, cash-flow) and `/journal-entries` | reports |
| `/bank-accounts*`, `/payment-modes` (POST, PATCH), `/bank-rules*`, `/bank-feed/lines*`, `/reconciliations*`, `/bank-statements*`, `/internal-transfers*`, `/vouchers*` | banking |
| `/chart-accounts/:code/cash-flow-section`, `/reports/cash-flow` | cash flow reports |
| `/backups*` | backup |
| `/exports/:dataset` | export |
| `/imports/*` other kinds (invoices, bills, expenses, credit-notes, payments, supplier-payments, customers, suppliers, items) | import wizard (S10.7 only uses the opening kinds) |
| Subscriptions, settings (numbering, lists, custom fields, defaults, email, identity), roles | no routes seen; B domains |

Unmapped rows in my scope: none. Items with "not built" status are mapped to a screen that marks them OPEN.
