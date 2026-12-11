# Frontend — Phase 8 (Projects): build plan (10 Dec 2026)

Builds on `plan/UI plan B - Upcoming phases, QBO research and blueprints (8 Dec 2026).md` §1 (P8-01..06), the
architecture review of 5 Dec (Finding 3), the gap list of 9 Dec (Phase 8 rows), and the QBO study of today:
`context/design/qbo-review/08-projects.md` (26 screenshots). Branch `Prototype`. Same method as Phase 7: Sonnet workers
on folders that never overlap; ONE writer in `repository.ts` / `server.ts`; every slice checked by the orchestrator in
the browser at 1280 and 1024; one local commit per checked slice; push only on his yes. Where a design call is
unclear, QBO decides (S42-1). Rulings S46-1 (Fairs → Projects) and S45-1 (model and screens follow QBO Projects).
**STATUS: Q2–Q7 AGREED (S46-2). Q1 = FULL RENAME NOW (S46-3). Rename questions R-Q1..R-Q5 below wait for him.**

## Full rename (S46-3) — measured 10 Dec on a fresh in-memory database
- **Size:** about 2,800 mentions in 147 files (src 44 code + 52 test files; web 33 + 18).
- **Database:** table `fairs`; column `fair_id` on 10 tables (invoices, recurring_invoice_templates, journal_entries,
  purchase_bills, expenses, stock_movements, internal_transfers, vouchers, bank_statement_lines, bank_rules); attachment
  type `FAIR`; account code `INTER_FAIR_CLEARING` (stored on posted ledger lines), name "Inter-fair Clearing". No
  index, trigger or view names it. SQLite 3.53.4 renames tables and columns in place, links included.
- **Cannot change:** (1) **old audit entries** — each is sealed into the hash chain, so "fair.updated" rows and their
  before/after text stay as written; new entries say project. (2) **old migration code** (v1–v47) — it is history
  replayed on every new database; it still creates `fairs`, and the new migration renames it.
- **Migration v48 = the rename** (`ALTER TABLE fairs RENAME TO projects`, the 10 columns → `project_id`, attachments
  rebuilt with `PROJECT` and old rows moved over). Status + notes move to **v49**.
- **Then code:** `/fairs` → `/projects`, `fairId` → `projectId`, every name, message, export header, report name
  (`sales-by-project`, `project-sales`), tests and web client; spec wording (PRD, app-flow, Design Doc, CLAUDE.md
  "organised fair-wise") in a docs pass. Data such as the project named "Pune Book Fair" stays — it really is a fair.

### Rename questions (my recommendation first)
- **R-Q1 Audit history:** old entries keep "fair" (rewriting them breaks the tamper seal). Rec: **accept**.
- **R-Q2 ACCEPTANCE tests** (never edited, S17-1): 8 tests labelled ACCEPTANCE use the old names (October e2e, R12
  set one and two, reconciliation, bill discount, opening balances, opening sub-ledger, stock journal), plus the
  `book-buddha/acceptance/` runners and their stored results. Allow a **names-only** edit (`/fairs` → `/projects`,
  `fairId` → `projectId`, `fair` → `project`), every figure untouched, the diff shown to you before commit.
  Alternative: keep old names working as hidden aliases, which leaves "fair" in the code. Rec: **names-only edit**.
- **R-Q3 Clearing account code** `INTER_FAIR_CLEARING` → `INTER_PROJECT_CLEARING`, name "Inter-project Clearing".
  Measured: posted ledger lines point to the code by a plain link, so v48 adds the new account, moves the lines' label,
  removes the old one — amounts untouched, trial balance identical. Rec: **rename the code too**.
- **R-Q4 Migration numbers:** v48 rename, v49 status + notes. Rec: **yes**.
- **R-Q5 Old files:** an old backup upgrades itself when restored; import still accepts an old "Fair" column header.
  Rec: **yes**.
- **R-Q6 Who writes the backend.** Checked 10 Dec: `Desktop\Book Buddha` is an OLDER copy (branch
  `autonomous/book-buddha-finish`, last commit S35 on 5 Dec, migrations to v42); this folder is at v47, so work there
  never reaches this code. Rec: **8.R1 + 8.R2 run here, in this session, as one change** (Sonnet workers on src and
  web, I check). After that, for 8.0b, **this session starts ONE linked backend session in this folder** and owns it
  (brief, checks, reports to him); talk goes by the app's session messages, the crosstalk board (`tools/cross_talk`,
  room to be named) for any session not started from here. No other session writes `book-buddha/src` meanwhile. The
  reserved v43–v46 work (slice 3) is written against the old names and must be renamed when it lands.
- **R-Q7 S35 rulings** (backend folder's decisions.md, "Projects VERY IMPORTANT parked"): may I read them before 8.R1?

### Rename slices (before 8.1)
| Slice | What | Files (writer) | Done when |
|---|---|---|---|
| 8.R1 | v48 migration + backend rename (routes, fields, names, messages, exports, report names, tests, `acceptance/` runners) | `src/**`, `acceptance/**` (ONE writer) | `grep -ri fair` finds only old migrations, audit-history notes, data names; backend gate green with the SAME test count; a populated v47 file database upgraded and reopened: trial balance identical, `foreign_key_check` empty, audit verify ok |
| 8.R2 | Web rename (api client, screens, tests, `web/e2e/seed-dev.ts`) — absorbs slice 8.0 | `web/src/**`, `web/e2e/**` (Sonnet) | `grep -ri fair web` finds only data names; web gates green; browser 1280/1024: invoice with a project saves |

8.R1 + 8.R2 are gated and browser-checked **together** (after R1 alone the web still calls `/fairs`), from a clean tree
with the start commit noted, commits rename-only. Existing names checked: `project` is used only by
`project-dimension-schema.ts` (v6), so no clash. Measured 10 Dec: the renamed scratch database reopens with nothing
regrown and an empty `foreign_key_check`. Slices 8.1–8.6 read with the new names (`/projects`, `projectId`, `PROJECT`).
| 8.R3 | Docs pass: PRD, app-flow, Design Doc, architecture, database, CLAUDE.md wording | context + spec (Haiku) | no "fair" meaning the feature left in those files |

## Facts checked in this folder (10 Dec, read from the code)
- **A project already exists, under the old name.** Table `fairs` (company, host customer, name, start, end, active,
  created). Routes `GET/POST /fairs`, `GET/PATCH /fairs/:id`, `POST /fairs/:id/active`. Edit refuses an inactive
  project, an end before the start, and a customer from another company. Going inactive is allowed only after the end
  date and refuses open drafts / active recurring templates (`master-status.ts`); inactive = hidden and frozen.
- **Documents carry the project at header level:** invoices (+ buyer name/contact), recurring templates, bills,
  expenses, stock movements, journal entries, bank lines, bank rules, vouchers/transfers. An invoice on a project must be
  billed to the project's customer (server refusal) — the same as QBO.
- **Project money already comes from the server:** `GET /reports/profit-and-loss?fairId=` (income and expense rows by
  account, `totalIncomePaise`, `totalExpensesPaise`, `netProfitPaise`, Cash/Accrual) and `GET /invoices/summary?fairId=`
  (`overdue`, `notDueYet`, `drafts`, `paidLast30Days` — each amount + count). Both run today on the October data.
- **Transactions tab needs a backend ask.** `GET /reports/transactions?fairId=` exists, but its rows are journal
  entries (date, description, source type/id, total) with no document number, party or status, and an invoice's
  cost-of-books entry shows as a second row. QBO's tab lists documents. `GET /invoices`, `/purchase-bills`,
  `/expenses` have NO project filter (gap list item 7, "small").
- **Files:** `FAIR` is already an attachment type (`src/attachments/attachments.ts`) — a Files tab needs no migration.
- **Missing:** status (QBO's four), notes, one-call income / costs / profit per project for the list, the project
  filter on the three document lists. No "incentive" code: app-flow §8.5 says the incentive is an ordinary expense
  tagged to the project.
- **"Fair" a person can read today:** 13 screen labels (HOT) across the sidebar, invoice list, editors and views; about
  15 server sentences ("Invoice customer must be the fair host customer.", "A fair cannot end before it starts.",
  "(No fair)", export headers); the seeded account **"Inter-fair Clearing"** is stored in every database (code
  `INTER_FAIR_CLEARING`). Tests that pin these words: `migration-v15-seeding`, `reports-sales`, `reports-transactions`,
  `s22-opening-credit-apply`, `s23-supplier-credit-apply` (none is the October ACCEPTANCE test).
- Latest migration v47; v43–v46 reserved (S45-5). The backend session's brief of 10 Dec (audit log, stock by business)
  may also need a migration and works in `repository.ts` — **the number and the writer for 8.0b are agreed before it
  starts.**
- **Not read yet:** the S35 rulings in the backend folder's decisions.md (here only "Projects VERY IMPORTANT parked",
  decisions.md:161). Ask him whether they change anything below.

## What we take from QBO (08-projects.md §6)
1. **Projects is its own place**: list → project page with tabs Overview · Transactions · Reports · Details · Files.
2. **The list is money-first**: each row shows Income vs costs (two small bars with figures) and Profit margin; the
   Status filter starts on *In progress*; a row's ⋮ menu changes status in one click.
3. **Overview = the project's P&L in one glance**: cards Income vs costs · Profit margin · Not due yet · Overdue
   (server figures, two cards instead of QBO's "Open" so nothing is added in the browser); then the strip
   **Income − Costs = Profit**; then Income by account and Costs by account; an empty group starts the right document.
4. **"Add to project ▾"** opens Invoice / Receive payment / Expense / Bill with the project and its customer filled in.
5. **Status is a chip in the header**, changed in place; four values Not started · In progress · Completed · Canceled.
6. **Project profitability = the ordinary P&L with the project filter**, with a "Back to project" link.

**Where we differ from QBO (fixed parts and rulings):** the project is chosen in its own **Project** field, not hidden
inside the Customer box (QBO's sub-customer trick); the tag stays per **document**, not per line (a mixed bill is split
by hand); **no delete** of a project with documents — QBO silently posts "adjusting transactions"; we never do
(cancel-with-reversal, audit) — Canceled instead; no hourly time, budgets, progress %, estimates, purchase or sales
orders, project address; every figure (profit, margin %, not due, overdue) from the server, never the browser.

## Questions for Dhruv (my recommendation first)
- **P8-Q1 How deep is the rename (S46-1)?** (a) **Everything you can SEE says "Project"**: screens, server messages,
  export headers, report titles, PDFs, and the stored account name → "Inter-project Clearing" (a small migration; the
  five tests above get their expected words updated). Inside the code `fairs` / `fairId` / `/fairs` stay; a later
  backend clean-up renames them; import keeps accepting old "Fair" column headers. (b) Screens only — server messages
  and exports still say "fair". (c) Full rename incl. database and API now — about 10 tables and 93 files at once.
  Rec was (a). **He chose (c), full rename now (S46-3)** — see "Full rename" above.
- **P8-Q2 Status.** Migration (number agreed with the backend session; **v48** proposed) adds `status` (Not started /
  In progress / Completed / Canceled, default In progress) and `notes`. Mapping: existing inactive → Completed; the old
  `active` switch is retired for projects. Completed and Canceled projects leave the pickers on new documents, stay in
  reports, and can be reopened; marking one Completed or Canceled still refuses open drafts and active recurring
  templates (today's check). The "only after the end date" rule goes, so open-ended projects work. No delete. Rec: **yes**.
- **P8-Q3 Backend asks (8.0b).** `GET /projects/summary` (income, costs, profit, margin per project in one call, for
  the list) and a project filter on `GET /invoices`, `/purchase-bills`, `/expenses` (for the Transactions tab). Rec:
  **both**.
- **P8-Q4 Project page.** Header (name, status chip, customer link, dates, Edit, "Add to project ▾" = Invoice ·
  Receive payment · Expense · Bill) and tabs **Overview · Transactions · Details · Files**. Instead of a Reports tab
  (report screens wait for Phase 9 and the AppFolio study, S45-2), the Overview has "Open profitability" showing the
  project's P&L as a simple statement (Cash/Accrual) — replaced by the Phase 9 report viewer later. Rec: **yes**.
- **P8-Q5 Sidebar.** "Projects" becomes its own sidebar item (QBO has its own group); "Stock & fairs" becomes "Stock".
  Rec: **yes**.
- **P8-Q6 Out of Phase 8.** Incentive = no special screen: "Add to project → Expense" (app-flow §8.5). Subscriptions
  S22.6–9 deferred (as UI plan B). Project ID, hourly time, budgets skipped. Rec: **yes**.
- **P8-Q7 Your hand figures.** The Pune Book Fair figures below are the SERVER's (October data), not your workings.
  Please confirm them by hand (or give yours) before 8.3 is accepted.

## Slices (after his answers; numbering as Phase 7)
| Slice | What | Files (writer) | Done when |
|---|---|---|---|
| 8.0b | Backend (after 8.R1): v49 status + notes; `PATCH /projects/:id` takes status/notes with the Q2 rules; `GET /projects/summary`; `projectId` on the three document lists | `src/**` (one writer) | backend gate green; new tests for status rules, summary and filters; October ACCEPTANCE unchanged |
| 8.1 | Projects list `/projects`: Status (default In progress), Customer, End date, search; columns Project · Customer · Income vs costs · Profit margin · Start · End · Status · ⋮ (Edit, Mark as …); empty state with one "New project" button | `web/src/screens/projects/list/*` | Pune Book Fair row shows the figures below; a status change from ⋮ updates the row |
| 8.2 | New / edit project side panel: Name*, Customer*, Start, End, Status, Notes; Save; leaving with changes asks once | `web/src/screens/projects/form/*` | end before start refused in plain words; edit keeps dates |
| 8.3 | Project page header + Overview (cards, Income − Costs = Profit strip, rows by account, start cards when empty, "Open profitability" statement) | `web/src/screens/projects/view/*` | every figure equals `/reports/profit-and-loss?fairId=` and `/invoices/summary?fairId=` |
| 8.4 | Transactions tab (invoices, credit notes, bills, expenses of the project; Type + Date filters; row opens its document) + "Add to project ▾" pre-fill (`?projectId=` on invoice, expense, bill, receive payment) | `web/src/screens/projects/view/*`, editors' query read only | new invoice from the project has project + customer filled and locked; INV-002/003/004, CN-001, EXP-001 listed |
| 8.5 | Details tab + Files tab (`FAIR` attachments) | `web/src/screens/projects/view/*` | a file uploads, lists and opens |
| 8.6 | Wiring: sidebar item, routes, query keys, invalidation after posting | `web/src/app/*` | sidebar → project → back without reload; gates green |

## Acceptance figures — Pune Book Fair, host Sunrise School, 20–22 Oct 2025
Read from the server on 10 Dec (scratch copy of the October e2e, nothing in the repo changed). **Not his workings
yet (P8-Q7).**
| Basis | Income | Costs | Profit | Margin |
|---|---|---|---|---|
| Accrual | 12,000 (INV-002 6,000 − CN-001 1,000 + INV-003 2,000 + INV-004 5,000) | 8,650 (cost of books 6,650 + stall rent 2,000) | **3,350** | 27.9 % (server to give it) |
| Cash | 7,000 (INV-004 unpaid drops out) | 5,750 (cost of books 3,750 + rent 2,000) | **1,250** | — |
Invoice cards (as at 31 Oct 2025): Not due yet **5,000** (1 invoice, INV-004) · Overdue **0** · Paid last 30 days
8,360 (2). GST 360 on the rent is input credit, not cost.
Gates after every slice: `npx tsc --noEmit -p .` · `-p web` · `npx vitest run --root . --dir src` · `npx vitest run
--root . web/src` · `npx vite build`; counts read, red ACCEPTANCE = stop.
