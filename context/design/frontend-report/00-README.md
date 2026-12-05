# Book Buddha — Frontend Report (screen by screen, in words)

> **What this is:** the whole frontend written out as if we were building it, in words only, with no
> code and no mockup. It covers 118 screens in 12 groups, plus the design foundations and a
> component catalogue. **Status: DRAFT for Dhruv's review, 23 Nov 2026.** Nothing here is approved yet.
> **What happens next:** you review it screen by screen. Each screen you approve gets its own
> specification. Then come the mockup, the testing, the final mockup review, and only then the code
> (see §7).

## 1. How to read it

| If you want to… | Open |
|---|---|
| See the order we would build in | §3 below |
| Check the look and feel rules (colours, type, spacing, motion, money and date display) | `01-foundations.md` |
| Check one component: how it behaves, how we will demo it, what to test | `02-components.md` |
| Review one screen | its group file (§4). Every screen has the same 9 parts |
| Check that nothing was missed | `90-coverage-A.md`, `91-coverage-B.md` |
| See what you need to decide | §5 below, then part 9 of each screen |

**The 9 parts of every screen:**

| Part | Title | What it tells you |
|---|---|---|
| 1 | Where it sits | Where it is in the menu, how you get in and out |
| 2 | Backend reality | What the server already does, and what the current prototype screen shows |
| 3 | Layout | The regions from top to bottom, and the component in each |
| 4 | Build steps | The order we would build it in, with what you can see when each step is done |
| 5 | Fields / columns | Each field, its control, and its rules in plain English |
| 6 | Interactions | Each click or key, what happens, and what you see |
| 7 | States | Empty, loading, error, locked year, cancelled, back-dated |
| 8 | Testing checklist | What to inspect, what to press, what should happen, edge cases, visual faults |
| 9 | Open questions | Your decisions, with options where there are any |

**Tags.** Each design row (parts 1–7) says where it comes from, so nothing unapproved is passed off as
decided. Out of 2,573 design rows, 50 (about 2%) carry only a citation and no tag word; read them as
SPEC. Test rows (part 8) and question rows (part 9) are not tagged.

| Tag | Meaning |
|---|---|
| `SPEC` | Decided in the spec or by one of your rulings (cited, e.g. `app-flow §5.2`, `S17-4`). A row that gives a citation but no tag word should be read as SPEC |
| `BUILT` | The backend already does this (the route is cited and was checked in the code) |
| `PROTO` | The current prototype screen (`book-buddha/web/src/App.tsx`) already shows this |
| `PROPOSAL` | Our design suggestion, which needs your approval |
| `OPEN` | Not decided. It is a question for you |

## 2. What was checked before this reached you

| Check | Result |
|---|---|
| Every route the report cites exists in the code | ✅ Checked by script against the route registrations. The only non-matches were shorthand (`…/:id/reverse`), the `/exports/:dataset` pattern, and rows that say a route is *missing* (e.g. "no PATCH /fairs") |
| Every API route appears in the report | ✅ All 188 method-and-path pairs in `src/api/` are cited somewhere |
| Every app-flow section is mapped to a screen | ✅ All 70 sections (§1.1–§12.x) appear in `90`/`91` |
| Every screen has all 9 parts | ✅ 118 of 118 |
| Backend gaps in §6 | ✅ Each one checked in the code (file named in the row) |
| 21st.dev | 🟡 One pass over its search listings: 2 candidates per need, see the end of `02-components.md`. Individual components are not opened or chosen yet; that happens at install time |
| Not done | No live demo. Components can only be shown once Tailwind and shadcn are installed, and that needs your approval (§7). The app was not run |

**Described in two places.** Some screens appear in both halves. The *master* is where the full design
lives; the other place points to it.

| Topic | Master | Also in | Note |
|---|---|---|---|
| Attachments | S21.10 (all 7 record types) | S14.8 (invoice and credit note view) | Both correct; S14.8 covers sales documents only |
| FY lock | S24.3 | S25.3 | |
| Numbering | S24.2 | S10.6 (first-run view) | |
| Opening balances | S10.7 (typed) | S25.5 (bulk import) | |
| Exports | S25.6 | S23.15 (reports) | |
| Challans | S14.6 | S22.8 (subscription delivery) | Neither is built |
| "Today" setting | S24.4 | S11.3 (the badge) | |
| Payables / supplier statement | S20.15 / S20.4 | S23.9 / S23.10 | Alias screens, counted in the 118 |

## 3. Build order (the order to review in)

| # | What | File | Why at this point |
|---|---|---|---|
| 1 | Foundations: stack, tokens, spacing, motion, money and date display, accessibility | `01-foundations.md` | Every screen depends on them |
| 2 | Component catalogue (about 100 components) | `02-components.md` | Build and test once, reuse everywhere |
| 3 | App shell, navigation, switcher, today badge, back-dating dialog, global states, dashboard | `11-shell-and-dashboard.md` | The frame around every screen |
| 4 | Sales documents (the invoice list is the proposed pilot screen, WORKFLOW §7) | `14-sales-documents.md` | Tests tables, money, status chips and states all at once |
| 5 | Money in | `15-money-in.md` | Follows on from invoices |
| 6 | Customers | `12-customers.md` | |
| 7 | Items and stock | `13-items-and-stock.md` | |
| 8 | Suppliers and purchases | `20-suppliers-and-purchases.md` | |
| 9 | Banking | `21-banking.md` | |
| 10 | Reports | `23-reports.md` | |
| 11 | Fairs and subscriptions | `22-fairs-and-subscriptions.md` | Subscriptions are not built in the backend |
| 12 | Settings | `24-settings.md` | |
| 13 | Admin and safety | `25-admin-and-safety.md` | |
| 14 | First-run setup and login | `10-setup-and-login.md` | Built last: you see it once, and it needs everything else in place |

This order is a PROPOSAL. Changing it is your call.

## 4. Index of groups

| File | Group | Screens | Open Qs | Backend in short |
|---|---|---|---|---|
| `10-setup-and-login.md` | First-run setup and login | 12 | 15 | Mostly built. No Google sign-in route; forgot-password uses a recovery code |
| `11-shell-and-dashboard.md` | Shell, nav, today, global states, dashboard | 6 | 11 | Dashboard content is OPEN; no route for "today" |
| `12-customers.md` | Customers | 6 | 13 | Merge not built; the Inactive rules (R14) are not built |
| `13-items-and-stock.md` | Items and stock | 6 | 9 | Built |
| `14-sales-documents.md` | Invoices, quotations, credit notes, challans, recurring, attachments | 8 | 18 | Challans, editing after issue, and GST per line (I) are not built |
| `15-money-in.md` | Receive, allocate, credit, refund, write-off, cancel | 7 | 10 | Allocation across invoices, write-off and an all-payments list are not built |
| `20-suppliers-and-purchases.md` | Suppliers, POs, bills, returns, expenses, payables, pay supplier | 16 | 37 | Built except POs; bills have no draft-edit route |
| `21-banking.md` | Accounts, register, statement import, review, rules, reconciliation, transfers, vouchers | 10 | 15 | Built (R12) |
| `22-fairs-and-subscriptions.md` | Fairs and subscriptions | 9 | 18 | Fair editing is not built; subscriptions are not built at all |
| `23-reports.md` | Reports home, viewer, every report, exports, builder | 16 | 22 | Built; the report builder and .xlsx/PDF (Q16) are not |
| `24-settings.md` | Settings | 11 | 20 | Little settings backend beyond years, accounts and lists |
| `25-admin-and-safety.md` | Audit, error log, FY lock, import, export, backup, restore, integrity, history items, archive | 11 | 21 | Audit list is thin; error log, restore and auto-backup are not reachable |
| **Total** | | **118** | **209** | |

## 5. Decide these first (they block many screens)

| # | Decision | Affects | Where it's discussed |
|---|---|---|---|
| D1 | **Visual direction, colour values, typefaces.** ✅ Method ruled (S19-1): chosen by eye from 2–3 sample looks of the invoice list. The values are still to pick | Everything | `01` (f) O-F8 |
| D2 | ✅ **Light only in v1**; dark values are defined (S19-1) | Every token | `01` (f) O-F3 |
| D3 | ✅ **Desktop only**, tested at 1280 and 1024 wide; no phone layouts (S19-1) | Layouts, test lists | `01` (f) O-F7 |
| D4 | ✅ **"Cube Motion": the proposed spacing rules apply** (S19-1). Send the link if you find it and we'll check them against it | Spacing, padding, motion | `01` (f) O-F4 |
| D5 | ✅ **Sonner**, confirmed at install (S19-1) | Every success and error message | `01` (f) O-F1 |
| D6 | **Dashboard content**: which figures, shortcuts and alerts | S11.6 | `11` |
| D7 | **"Issued" or "Finalised"**: one word everywhere | Every document screen | `14` O14.1 |
| D8 | **Password before company?** The server needs a signed-in session before a company can be created, but the spec puts the password last | First run | `10` O10.1 |
| D9 | **Forgot password: recovery code (ruling S6-3) or Google (app-flow §2.5)?** | S10.12 | `10` O10.15 |
| D10 | **Screens for features the backend lacks** (POs, challans, subscriptions, custom fields, email, error log): show a "coming soon" card, hide them, or build the backend first? | About 15 screens | the group files |

## 6. Backend gaps this report found (for the backend track; not fixed here)

| # | Gap | Effect | Found in |
|---|---|---|---|
| B1 | **`POST /internal-transfers` and `POST /vouchers` drop the back-dating confirm.** The posting code checks for it, but the route's input list doesn't include it, so it is thrown away | A transfer or voucher dated in a past month can never be saved through the app. **Verified in `money-movement-routes.ts`.** This is a G defect and is not yet on the REV list | `21-banking.md`, B-matrix #2 |
| B2 | No route reads or sets the app's "today", and nothing stores it | The screens can't tell when to show the back-dating dialog, and the today badge can't work | S11.3, S24.4 |
| B3 | `GET /audit-events` returns only the action, record id and time (`repository.listAuditEvents`). The audit-chain check (`verifyAuditChain`) has no route | The audit log can't show who did what or why, or prove it hasn't been tampered with | S25.1, S25.9 |
| B4 | Bills and expenses have no draft-edit route, and their cancel routes take no reason (`server.ts` purchase-bills and expenses cancel) | Every save is final; a cancellation has no reason recorded | S20.7, S20.12 |
| B5 | `/fairs` has only list and create, with no get-by-id or edit. There is no `GET /payments` list and no way to allocate one payment over several invoices | Fair detail, the payments list and allocation can't be built yet | S22.2, S15.2, S15.3 |
| B6 | Automatic backup and the error log can't be reached from any route in `src/api/` | No automatic backups; no error log screen | S25.2, S25.7 |
| B7 | The expense route needs a typed `number` (`expenseInput` in `server.ts`). S17-4 says the app numbers every document it creates; for expenses that rests only on Claude's reading, not a ruling | Is an expense number the supplier's reference (typed) or app-given? | S20.11 Q1 |

## 7. The process from here (your instruction, kept for later)

**Design → Review → Refine → Test → Approve → Document → next screen.**

| Stage | What happens | Gate |
|---|---|---|
| 1. Report (**this**) | The whole frontend in words, all in one place | You read it |
| 2. Screen-by-screen review | We take one screen at a time from §3, talk it through and settle its part 9 questions | Your "finalised" for each screen |
| 3. Incremental spec | Each finalised screen's spec is written into the spec file, containing only what you approved | Written after each approval |
| 4. Components and motion demo | Once you approve installing Tailwind, shadcn and 21st.dev parts, every component is demonstrated live and checked with its checklist from `02` | Install approval |
| 5. Final mockup review | The whole mockup reviewed as one app: navigation, consistency, all interactions together | Every issue fixed or deferred with your approval |
| 6. Code | Only after stages 1–5 are complete | Your go-ahead |

**Branch note:** `context/design/STATUS.md` says this design track belongs on the `Prototype` branch. These
files were written while the repo is on `autonomous/book-buddha-finish` and are **left uncommitted** until
you decide where they go.
