# Frontend — Master Build Plan (Book Buddha)

> **For agentic workers:** this is the MASTER plan: the standard recipe every screen follows, the order the
> screens are built in, the gates, and the test matrix. It holds no code tasks. When a slice starts, its own
> mini build-plan (task by task, `superpowers:writing-plans` format) is written from this file and approved
> first (CLAUDE.md: flow review → mini-spec → mini build-plan → build → test → accept). Execute a slice plan
> with `superpowers:subagent-driven-development`.

**Status:** DRAFT for Dhruv, 2 Dec 2026. Nothing installed, branched or built. Not committed.

**Goal:** Build every screen the backend supports, in an order where each screen can be built, tested and
accepted using data that earlier screens created through the UI. The plan ends with the whole October 2025
month entered through the screens and matching your hand-worked figures.

**Architecture:** A React 19 single-page app in `book-buddha/web/` that talks to the existing Fastify API on
the same PC. Three layers:
- **Typed API client** (`web/src/api/`): one module per resource, responses checked with zod.
- **Shared design system** (`web/src/components/ui` from shadcn, themed by our tokens, plus our own
  components: MoneyInput, PartyPicker, DataTable and the others).
- **Screens** (`web/src/screens/<group>/`).

The books engine stays the only place that computes money. Screens never total, tax or round anything
themselves; they show what the API returns.

**Tech stack:** React 19, Vite 7, TypeScript, Tailwind CSS + shadcn/ui + 21st.dev parts (ruled 15 Nov,
STATUS #2), Sonner for messages (S19-1), zod (already installed). Proposed and needing your OK: a router, a
data-fetching cache, React Testing Library, Playwright with axe (Gate G2).

**Spec:** `spec/Design Document - Book Buddha (9 Nov 2026).md` · `context/app-flow.md` · the screen-by-screen
report `context/design/frontend-report/` (118 screens, 9 parts each) · your rulings in `context/decisions.md`
(S19-1 foundations, S27-1 frontend first, S28-1 the B–F review).

**What this replaces (needs your OK):**
- the review order in the report's README §3 and WORKFLOW §8;
- the "review all 118 screens on paper → mockups of everything → code" process in README §7.

In its place, each slice is settled, built on real data, tested and accepted before the next begins. A
separate mockup step stays for one thing only: choosing the look (Phase 0).

---

## Global constraints (every slice, every screen)

- **Desktop only, light only** in v1. Tested at 1280 and 1024 wide (S19-1 D2, D3).
- **Money:** shown in rupees with Indian grouping (12,34,567.50) through one shared formatter. Amounts travel
  as integer paise and are never computed in the browser.
- **Dates:** shown as 15 Apr 2026, kept as ISO dates, India time (IST).
- **Wording:** plain English for a non-accountant. No debit/credit words on everyday screens (spec §58).
  Document word "Issued" or "Finalised" per D7.
- **The fixed parts never bend:** double entry is automatic; the audit log is tamper-evident; nothing posted
  is edited or deleted, only cancelled with a reversal. A screen offers no edit or delete on a posted entry.
- **Our tokens govern the look.** No default-shadcn look, no generic "AI dashboard" (DESIGN §12).
- **No new package without your OK**, each one named and sized first (hard rule 2, S17-5).
- **Skills on every screen (G6):** Impeccable, UI UX Pro Max and Unslop for layout, hierarchy, states and
  accessibility; `design:ux-copy` on every word the user reads; `dataviz` before any chart.
- **You alone decide (S28-2).** Every open point comes to you with a recommendation.

---

## Part 1 — The Screen Standard (the same 10 steps for every screen)

| # | Step | What is done | Done when (checkable) |
|---|---|---|---|
| 1 | **Refresh** | Re-read the screen's report section (9 parts) and its row in Appendix A. Correct the "backend reality" from the current code. | The slice mini-spec lists the exact routes the screen calls, each found in `src/api/`. |
| 2 | **Settle** | Put the screen's open questions (report part 9) to you briefly, with a recommendation each. Record your answers as rulings. | Every part-9 question for the screen has a ruling in `decisions.md`. |
| 3 | **Contract first** | Write the typed API client calls for the screen. Write a failing screen-integration test against the REAL API on a fresh test database. | The test fails because the screen does not exist yet, not because the API is wrong. |
| 4 | **Layout** | Build the screen only from shared components and tokens; no one-off colours or spacing. Run the Impeccable, UI UX Pro Max and Unslop passes. | The layout matches the report's part 3 regions, and the pass findings are fixed or written up for you. |
| 5 | **Behaviour and states** | Every click and key from part 6. Every state from part 7, plus the cross-cutting checklist below. | Each state can be reached in the browser and has a test. |
| 6 | **Words** | Labels, buttons, empty states, errors and confirms in plain English. Run the `design:ux-copy` pass. | No accounting jargon on everyday screens; every error tells you what to do next. |
| 7 | **Tests** | Component tests, screen-integration tests, a browser test for each flow, a keyboard-only run, an axe accessibility check, screenshots at 1280 and 1024. | All green, with the counts written into `Testing.md`. |
| 8 | **Self-check** | I open it in the browser pane, work its part-8 checklist and send you screenshots. | No open fault, or each one listed for you. |
| 9 | **Your acceptance** | You work the screen with your own figures (acceptance = your hand-worked figures). | Your "accepted" is recorded. A red acceptance STOPS the slice. |
| 10 | **Record and commit** | Update `Testing.md` and `Progress.md`, then commit by explicit paths (announced first). | Commit made; nothing pushed without your separate yes. |

**Cross-cutting checklist** (every screen that saves, posts or changes something):
1. **Past-month confirm** when the date is in an earlier calendar month (C1).
2. **Before-opening confirm.** When an entry is both before the opening date and in a past month, show ONE
   dialog with TWO checkboxes (S28-1 B1).
3. **Locked financial year:** refused with a plain message; cancelling still works because the reversal is
   dated today (C5).
4. **Cancelled documents:** read-only, with the reversal visible.
5. **Inactive master:** hidden from pickers; using one is refused with "Reactivate it first" (E1).
6. **Posted entries:** no edit or delete controls anywhere (R6).
7. **Server errors:** shown in plain words, never a raw message. Some bad inputs still answer 500 (O-2), so
   the screen must cope.
8. **Double-click safety:** a second click never saves twice (numbering, S17-4).
9. **Overpayment** (S28-1): show the extra amount and ask before keeping it as credit. On the customer side,
   tell a service advance apart from an ordinary credit (GST rule).

**Definition of done for a screen:**
- renders on real data;
- every state is built (default, hover, focus, disabled, loading, success, error, empty);
- keyboard and focus work, and WCAG 2.2 AA is checked;
- money and dates go through the shared formatters;
- the words are plain;
- it uses tokens only;
- no package was added without your OK;
- all its tests are green;
- you have accepted it.

---

## Part 2 — The build order

**The rule that sets the order:** a screen is built only when the screens before it can create every piece of
data it needs. This is the order a business enters its books: set up → people and items → sell → get paid →
buy → pay → bank → fairs → report → control. Each slice can then be tested end to end through the browser,
with no hand-made test data behind the screen. The plan ends by running October 2025 entirely through the UI.

Each phase is made of slices; each slice is one group of screens (Appendix A maps all 118 screens).

| Phase | Slice: screens | Needs first | Proven by (test that must pass) |
|---|---|---|---|
| **0 Foundations** | Gates G1–G7 settled · installs · tokens · shared formatters · API client base · test harness (all five test levels running on one sample) · **the look chosen by eye** from 2–3 sample looks of the invoice list on real data (S19-1 D1) | your OKs | You pick one look; harness smoke test green at every level |
| **1 Frame** | Sign-in and session · app shell, navigation, company/business switcher · "today" badge and setting · the global confirm dialogs (past month, before opening) · global empty, loading and error patterns | Phase 0 | Sign in, switch business, set today, trigger each confirm: browser tests green |
| **2 Set up the books** | Create company and business · opening date · chart of accounts · money accounts (cash, bank) · numbering · financial years | Phase 1 | A new business set up through the UI alone, with Trial Balance at nil |
| **3 People and items** | Customers · suppliers · items (barcode, scan lookup, ISBN warning, capitals rule) · opening balances (customers and suppliers in credit or owing) · opening stock · Active/Inactive | Phase 2 | The October opening position typed in through the UI; Trial Balance matches the October e2e opening |
| **4 Sell** | **Invoice list (the pilot screen)** · invoice editor (GST per line, round-off) · quotations → invoice · credit notes · recurring templates · attachments | Phase 3 | October invoices INV-001 to INV-004 entered; figures match the e2e test |
| **5 Get paid** | Receive payment · allocation · settlement discount · customer credits (use, undo, "Apply credit now") · refunds and refund cancel · "Return and refund now" · cancel a receipt · overpayment → credit | Phase 4 **and Batch A slices 3–4 finished** | Corners table rows 1, 3–8, 11 (Testing.md "Frontend accounting corners") |
| **6 Buy and pay** | Bills (with bill OCR proposal → draft) · expenses · purchase returns / debit notes · pay supplier · supplier credits (use, undo) · supplier overpayment → credit | Phase 5 | October bills PB-001/002 and expenses; corners rows 2, 9 |
| **7 Bank** | Account register · statement import · review and categorise (incl. "Customer / Supplier refund") · rules · reconciliation · internal transfers · vouchers | Phase 6 | R12 hand-worked figures (HDFC October reconciliation −354 → 0; register balances) |
| **8 Fairs** | Fair list, create/edit, detail and P&L, fair invoicing, incentive · subscriptions per D10 | Phase 4 | A fair's invoices go to its host customer; fair P&L ties |
| **9 Reports** | Reports home and viewer · all reports incl. Cash Flow, cash-basis P&L, statements, Customer and Supplier Balance Detail · exports .csv/.xlsx/PDF (with the "?" warning) | Phases 4–8 | October: accrual net 13,850; cash net 11,750; cash 70,000 → 80,516; Balance Sheet 1,02,110 = 360 + 1,01,750 |
| **10 Control** | Settings · audit log + verify (start-up and after-restore banner) · FY lock/reopen (reason required) · import · export · backup and restore · integrity check | Phase 9 | Lock FY → posting refused, cancel allowed; tamper a test DB → banner names the first broken event |
| **11 Home and first run** | Dashboard (D6) · first-run wizard polished end to end · whole-app review (navigation, consistency) | everything | A brand-new install goes from first run to the first invoice with no help |
| **13 Polish and frontend check** (S48-5) | Loaders (skeleton rows, busy button, thin top bar, start-up lotus) · logo set with a simplified small mark · motions (row posted + Undo, panel/tab glide, changed figure glows once, tick for big moments; reduced motion respected) · further polish researched after Phases 8 and 10 and added only as he approves · **barcode scan on invoices (S50-10):** a "Scan" box in the invoice editor — a scanner gun's code + Enter adds the item as a new line, or +1 qty if already there (server `/items/by-barcode`, unknown code → "Add as new item?") · **OCR upload for bills and expenses (S50-10):** upload a photo/PDF → the server's checked proposal (R15 `/bills/scan`, Gujarati second read) → review side by side with the image → save as draft with the file attached; new supplier needs a confirm · 9 frontend checks (sizes 1440–768, keyboard only, every state, slow/stopped server, reduced motion, clean console, axe scan, screenshot record, his checklist) | everything | His calm screen-by-screen walk, every check ticked |
| **14 Document layouts** (S50-9) | How every document looks when it is printed or exported to PDF or Excel, like QBO's "Custom form styles" (AppFolio as a second reference): invoices, quotations, credit notes, delivery challans, receipts, supplier bills/payments, debit notes, vouchers, statements · one layout editor with live preview: logo, colours, font, header and footer text, which fields and columns show (HSN, discount, item code…), terms and notes, signature · a default layout plus named layouts per document type, picked per business and per customer · the same layout drives Print, PDF and Excel · server renders every output (no money worked out in the browser) | Phases 4–7 (documents exist) and Phase 9 (server PDF options) | An October invoice, quote and statement exported in PDF and Excel match the chosen layout; switching layout changes all three |
| **12 Proof** | October 2025 entered **only through the screens**, one browser test, plus every user test point (TST) worked by you | everything | Every figure in Testing.md "Hand-worked figures" matches; your TST sign-off |

**Why the pilot (invoice list) is in Phase 4 and also Phase 0.** In Phase 0 the invoice list is drawn in 2–3
looks on the existing test data, only so you can choose by eye (your S19-1 method). It is built properly in
Phase 4, once customers and items can be made through the UI.

**Why the dashboard is last.** It summarises everything else, so it can only show real figures once
everything exists (D6 is still open).

**Backend work that runs alongside** (it is not frontend, but the frontend waits on it):
- Batch A slices 3–4 (party-level notes, discounts, overpayments): Phase 5 cannot start without them.
- The S28-1 small changes (ISBN warning, capitals, FY reopen reason, audit check at start-up, PDF "?" check,
  Supplier Balance Detail, B1 combined confirm): each one lands with the slice whose screen shows it.
- The D10 screens whose backend does not exist yet.

---

## Part 3 — Tests: what is checked, at which level, when

| Level | What | Tool | Runs | Gate |
|---|---|---|---|---|
| L1 Unit | Formatters (paise → Rs, Indian grouping, dates in IST), form rules | Vitest (installed) | every change | in `npx vitest run --root .` |
| L2 Component | Each shared component against its checklist in `02-components.md`: states, keyboard, focus | Vitest + React Testing Library + jsdom (**G2**) | every change | same command |
| L3 Screen ↔ real API | Screen mounted against the real Fastify API on a fresh test database: the figures on screen are the API's figures; every refusal shows the right message | Vitest + RTL + in-process `buildApi` | every change | same command |
| L4 Browser flows | Each slice's user flows in a real browser at 1280 and 1024, keyboard-only run, axe accessibility check | Playwright + axe (**G2**) | per slice, and before every commit of web code | new gate 4: `npx playwright test` |
| L5 Storyline | October 2025 through the UI from first run to reports, against the hand-worked figures | Playwright | Phase 12, then on every release | same |
| L6 Your acceptance | Each screen's part-8 checklist, the "Frontend accounting corners" table, the TST user test points (Testing.md Part B) | you, by hand | per slice; all of TST in Phase 12 | your sign-off |

**Gates after Phase 0:**
1. `npx tsc --noEmit -p .`
2. `npx vitest run --root .`
3. `npx vite build`
4. `npx playwright test` (new)

Read the counts every time. **Acceptance red = STOP.**

**Completeness checks:**
- **Every route** registered in `src/api/` is used by at least one screen (Appendix B). A route with no screen
  is a hole in the plan.
- **Every user test point** in Testing.md maps to a screen and a phase (Appendix C). A test point with no screen
  is a hole.
- **Every app-flow section** maps to a screen (already true in report files 90 and 91; re-checked at each
  slice's Refresh step).

---

## Part 4 — Gates (your calls before any code; each with my recommendation)

| Gate | Question | My recommendation |
|---|---|---|
| **G1 Branch** (FE-2) | CLAUDE.md and STATUS.md put UI work on `Prototype`, but the backend the screens need (sign-in, bills, refunds, notes, OCR, everything since S18) lives only on `autonomous/book-buddha-finish`. | Build the frontend on `autonomous/book-buddha-finish`, so screens use the real backend from day one, and update CLAUDE.md to say so. Bringing `Prototype` up to date would mean a large merge first. |
| **G2 Installs** | App: Tailwind CSS + Vite plugin, shadcn/ui (copy-in, plus Radix, cva, clsx, tailwind-merge, lucide-react), Sonner, react-day-picker, @tanstack/react-table, a router (react-router), a data cache (@tanstack/react-query), **cube-motion** (small zero-dependency motion library, MIT; light touches only: rows easing in, dialogs leaving, totals changing; respects reduced motion. Added S32-7; read its skill `skills/cube-motion` before `npx skills add danielwh2/cube-motion`). Tests: @testing-library/react + user-event + jsdom, @playwright/test + Chromium, @axe-core/playwright. | Approve as one batch in Phase 0. I'll give each package's name, version and size before installing; nothing goes in before your yes. |
| **G3 D10** | 16 of the 118 screens have no backend (2 Dec re-check): customer merge, challans, **payment allocation across invoices**, **write-off**, purchase orders, subscriptions and settlement (4 screens), report builder, 4 settings screens, error log, restore. Another 20 are partly backed. | **Hide them in v1**, and list each as backend work for you to schedule. "Complete" then means every built backend feature has a screen (Appendix B at 100%). |
| **G4 Open design points** | D1 colour and font values (by eye, Phase 0) · D6 dashboard content (Phase 11) · D7 "Issued" or "Finalised" · D8 password before company? · D9 forgot password: recovery code or Google? | Settle D7–D9 before Phase 1 (they shape sign-in and every document screen); D1 in Phase 0; D6 in Phase 11. |
| **G5 Design docs** | `PRODUCT.md`, `DESIGN.md` and `WORKFLOW.md` are unapproved drafts, and two WORKFLOW sections are out of date (STATUS.md). | This plan replaces WORKFLOW §7–9 and README §3/§7. DESIGN.md's tokens get settled in Phase 0 when you choose the look. |
| **G6 Skills** (named by you, 2 Dec) — ✅ **INSTALLED 2 Dec (S28-3)** as recommended | (1) UI UX Pro Max — github.com/nextlevelbuilder/ui-ux-pro-max-skill; a `ui-ux-pro-max` skill is already installed here, not yet confirmed to be this one. (2) Unslop — github.com/heydamir/unslop, not installed. (3) Impeccable — github.com/pbakaus/impeccable, not installed. | Read 2 Dec (see chat). UI UX Pro Max: update the installed copy to the repo's plugin (MIT, no hooks, needs Python 3, which is present). Unslop: plugin, `--scope local` (CC BY 4.0, no hooks; its scripts need Playwright + ffmpeg only when used). **Unslop is about visual design, not wording**, so the Words step uses `design:ux-copy` (installed). Impeccable: copy the skill folder only (Apache-2.0), with no hooks, no engine download and telemetry off; never run its `init`/`document` commands (they write PRODUCT.md / DESIGN.md). Layout step = Impeccable + UI UX Pro Max + Unslop. |
| **G7 Process** | Replace README §7's "everything on paper, then mockups, then code" with this plan's slice loop. | Yes: real screens on real data are the truest mockup, and you still accept each one. |

---

## Review focus (what tests could miss and would hurt you most)

1. **Money shown differently from the books:** a total or tax worked out in the browser instead of taken from
   the API. Guard: an L3 test on every money screen compares each figure to the API response, and screens are
   forbidden from doing arithmetic on money.
2. **A saved entry posted twice** (a double click, or a retry after a slow network). Guard: an L4 test
   double-clicks every save and checks the document count goes up by 1.
3. **A confirm dialog bypassed:** a back-dated or before-opening entry saved without the question. Guard: an
   L4 test per entry point with a past-month date.
4. **An inactive customer or item still selectable in a picker.** Guard: an L3 test on PartyPicker and
   ItemPicker with an inactive record.
5. **Hindi or Gujarati names breaking a layout or a PDF.** Guard: every L4 run uses one Hindi and one Gujarati
   party name.

---

## Appendix A — Every screen, its phase and backend status (from the 2 Dec inventory)

118 rows (one per screen in the inventory, section A). Phase per Part 2. Backend totals: BUILT 82, PARTIAL 20, MISSING 16. Sorted by phase, then id.

| Screen id | Name | Group | Phase | Backend | Note |
|---|---|---|---|---|---|
| S10.1 | Welcome / sign-in method | Setup/login | 1 | PARTIAL | No Google sign-in route (D9); setup takes email only |
| S10.8 | Set app password and recovery code | Setup/login | 1 | BUILT | - |
| S10.10 | App-password login | Setup/login | 1 | BUILT | - |
| S10.11 | Session expiry | Setup/login | 1 | BUILT | Idle-renew behaviour unverified |
| S10.12 | Forgot password | Setup/login | 1 | BUILT | Google path not built (D9) |
| S11.1 | App shell and sidebar | Shell | 1 | BUILT | - |
| S11.2 | Company / business switcher | Shell | 1 | BUILT | - |
| S11.3 | TodayBadge (settable today) | Shell | 1 | BUILT | - |
| S11.4 | Back-dating confirm dialog | Shell | 1 | BUILT | Client-only; needs the two-checkbox version (S28-1 B1-F1) |
| S11.5 | Global states kit | Shell | 1 | BUILT | - |
| S10.2 | Create company | Setup/login | 2 | BUILT | No address or logo field |
| S10.3 | Create businesses | Setup/login | 2 | PARTIAL | No rename or deactivate business route |
| S10.4 | Chart of accounts: preview and choose | Setup/login | 2 | PARTIAL | No ready-made chart templates route |
| S10.5 | Financial year | Setup/login | 2 | BUILT | - |
| S10.6 | Numbering patterns | Setup/login | 2 | PARTIAL | No route to read or change patterns |
| S10.9 | Setup complete | Setup/login | 2 | BUILT | - |
| S21.1 | Bank accounts | Banking | 2 | BUILT | - |
| S10.7 | Opening balances | Setup/login | 3 | BUILT | Opening credits have routes but no screen (see Screens to add) |
| S12.1 | Customer directory | Customers | 3 | BUILT | - |
| S12.2 | Create / edit customer | Customers | 3 | PARTIAL | No custom fields or defaults; numbering category create-only |
| S12.3 | Customer detail | Customers | 3 | PARTIAL | No GET /customers/:id; tabs composed in browser |
| S12.5 | Merge tool | Customers | 3 | MISSING | backend in Backend plan Part 2 (G3) |
| S12.6 | Deactivate / delete customer | Customers | 3 | BUILT | - |
| S13.1 | Item list | Items | 3 | BUILT | Barcode scan lookup built, not in design |
| S13.2 | Create / edit item | Items | 3 | PARTIAL | No image, custom fields or supplier price list |
| S13.3 | Stock in / adjustment | Items | 3 | BUILT | - |
| S13.4 | Low-stock alerts | Items | 3 | BUILT | Settings fallback not built |
| S13.5 | Stock write-down and reversal | Items | 3 | BUILT | - |
| S13.6 | Stock vs accounts check | Items | 3 | BUILT | - |
| S20.1 | Supplier list | Suppliers/purchases | 3 | BUILT | - |
| S20.2 | Supplier create / edit | Suppliers/purchases | 3 | BUILT | No supplier duplicate-check route |
| S20.3 | Supplier detail | Suppliers/purchases | 3 | PARTIAL | No GET /suppliers/:id |
| S20.14 | Opening supplier balances and settlements | Suppliers/purchases | 3 | BUILT | Opening supplier credits have routes but no screen |
| S25.11 | Archive masters (R14) | Admin/safety | 3 | BUILT | - |
| S14.1 | Invoice list | Sales docs | 4 | BUILT | Pilot screen |
| S14.2 | Invoice editor | Sales docs | 4 | BUILT | PO number, tags, custom fields not found |
| S14.3 | Invoice view: issue, pay, cancel | Sales docs | 4 | PARTIAL | Edit after issue not built (updateDraft refuses finalised) |
| S14.4 | Quotations | Sales docs | 4 | PARTIAL | No quotation list route; no Sent/Approved/Rejected |
| S14.5 | Credit notes | Sales docs | 4 | BUILT | Return-and-refund-now and refund cancel routes not in design |
| S14.6 | Challans (delivery notes) | Sales docs | 4 | MISSING | backend in Backend plan Part 2 (G3) |
| S14.7 | Recurring invoices | Sales docs | 4 | BUILT | - |
| S14.8 | Document attachments panel | Sales docs | 4 | BUILT | - |
| S15.1 | Receive payment (one invoice) | Money in | 5 | BUILT | Settlement discount field missing in design |
| S15.2 | Allocate one payment across invoices | Money in | 5 | MISSING | backend in Backend plan Part 2 (G3) |
| S15.3 | Payments list | Money in | 5 | BUILT | - |
| S15.4 | Customer credit: apply or refund | Money in | 5 | BUILT | Cancel refund and undo credit use built, not in design |
| S15.5 | Refund and sales return | Money in | 5 | BUILT | - |
| S15.6 | Bad-debt write-off | Money in | 5 | MISSING | backend in Backend plan Part 2 (G3) |
| S15.7 | Cancel payment | Money in | 5 | BUILT | - |
| S20.5 | Purchase orders | Suppliers/purchases | 6 | MISSING | backend in Backend plan Part 2 (G3) |
| S20.6 | Purchase bills list | Suppliers/purchases | 6 | BUILT | - |
| S20.7 | Purchase bill editor | Suppliers/purchases | 6 | PARTIAL | No draft-edit route for bills; bill OCR routes not in design |
| S20.8 | Purchase bill detail | Suppliers/purchases | 6 | BUILT | - |
| S20.9 | Purchase returns: list and new return | Suppliers/purchases | 6 | BUILT | - |
| S20.10 | Purchase return detail and supplier refund | Suppliers/purchases | 6 | BUILT | Refund cancel and return-and-refund not in design |
| S20.11 | Expenses list | Suppliers/purchases | 6 | BUILT | No expenses export dataset |
| S20.12 | Expense editor / detail | Suppliers/purchases | 6 | PARTIAL | No draft-edit route; typed-number rule unverified (B7) |
| S20.13 | Expenses import | Suppliers/purchases | 6 | BUILT | - |
| S20.16 | Pay supplier (money out) | Suppliers/purchases | 6 | BUILT | - |
| S21.2 | Account register | Banking | 7 | BUILT | - |
| S21.3 | Bank statement import | Banking | 7 | BUILT | - |
| S21.4 | Review queue | Banking | 7 | BUILT | Overpayment excess as credit not built (S28-1) |
| S21.5 | Bank rules | Banking | 7 | BUILT | - |
| S21.6 | Reconciliation | Banking | 7 | BUILT | - |
| S21.7 | Reconciliation report | Banking | 7 | BUILT | No export |
| S21.8 | Internal transfers | Banking | 7 | BUILT | - |
| S21.9 | Receipt and payment vouchers | Banking | 7 | BUILT | - |
| S21.10 | Attachments (files on records) | Banking | 7 | BUILT | - |
| S22.1 | Fair list | Fairs/subs | 8 | BUILT | No export dataset for fairs |
| S22.2 | Create / edit fair | Fairs/subs | 8 | BUILT | - |
| S22.3 | Fair detail and P&L | Fairs/subs | 8 | PARTIAL | No fair filter on invoices, expenses or bills routes |
| S22.4 | Fair invoicing | Fairs/subs | 8 | BUILT | - |
| S22.5 | End of fair: incentive | Fairs/subs | 8 | BUILT | - |
| S22.6 | Subscription flag (on customer) | Fairs/subs | 8 | MISSING | backend in Backend plan Part 2 (G3) |
| S22.7 | Subscription advance invoice | Fairs/subs | 8 | MISSING | backend in Backend plan Part 2 (G3) |
| S22.8 | Linked challan (delivery) | Fairs/subs | 8 | MISSING | backend in Backend plan Part 2 (G3) |
| S22.9 | Variance / settlement | Fairs/subs | 8 | MISSING | backend in Backend plan Part 2 (G3) |
| S12.4 | Account statement | Customers | 9 | BUILT | No date range |
| S20.4 | Supplier statement | Suppliers/purchases | 9 | BUILT | No date range |
| S20.15 | Payables view | Suppliers/purchases | 9 | BUILT | - |
| S23.1 | Reports home | Reports | 9 | BUILT | Static list; no saved-report route |
| S23.2 | ReportViewer (shared shell) | Reports | 9 | BUILT | - |
| S23.3 | Customize panel | Reports | 9 | PARTIAL | No save, schedule or grouping routes |
| S23.4 | Trial balance | Reports | 9 | BUILT | - |
| S23.5 | Profit and loss | Reports | 9 | BUILT | Cash/accrual via basis parameter |
| S23.6 | Balance sheet | Reports | 9 | BUILT | - |
| S23.7 | General ledger | Reports | 9 | BUILT | No per-account running balance |
| S23.8 | Receivables and A/R ageing | Reports | 9 | BUILT | - |
| S23.9 | Payables and A/P ageing | Reports | 9 | BUILT | Alias of S20.15 |
| S23.10 | Supplier statement | Reports | 9 | BUILT | Alias of S20.4 |
| S23.11 | Fair reports | Reports | 9 | BUILT | - |
| S23.12 | Cash flow statement | Reports | 9 | BUILT | - |
| S23.13 | Section 13 reports 1-6 | Reports | 9 | BUILT | - |
| S23.14 | Other built reports | Reports | 9 | BUILT | - |
| S23.15 | Exports | Reports | 9 | BUILT | PDF "?" warning not built (S28-1 D3-F1) |
| S23.16 | Simple report builder (v1) | Reports | 9 | MISSING | backend in Backend plan Part 2 (G3) |
| S24.1 | Settings home | Settings | 10 | BUILT | - |
| S24.2 | Numbering | Settings | 10 | PARTIAL | No read or change route; same as S10.6 |
| S24.3 | Financial years | Settings | 10 | BUILT | Reason to reopen not yet required (S28-1 C5-F1) |
| S24.4 | Today and back-dating | Settings | 10 | BUILT | - |
| S24.5 | Lists | Settings | 10 | PARTIAL | No named tax list |
| S24.6 | Chart of accounts (+ cash-flow section) | Settings | 10 | BUILT | - |
| S24.7 | Custom fields | Settings | 10 | MISSING | backend in Backend plan Part 2 (G3) |
| S24.8 | Product defaults | Settings | 10 | MISSING | backend in Backend plan Part 2 (G3) |
| S24.9 | Email account | Settings | 10 | MISSING | backend in Backend plan Part 2 (G3) |
| S24.10 | Business identity | Settings | 10 | MISSING | backend in Backend plan Part 2 (G3) |
| S24.11 | Other | Settings | 10 | PARTIAL | Accounting basis set only at company create |
| S25.1 | Audit log | Admin/safety | 10 | PARTIAL | Rows lack actor, before/after and reason |
| S25.2 | Error log | Admin/safety | 10 | MISSING | backend in Backend plan Part 2 (G3) |
| S25.3 | FY lock | Admin/safety | 10 | BUILT | - |
| S25.4 | Import (two-phase) | Admin/safety | 10 | BUILT | - |
| S25.5 | Opening import and confirm | Admin/safety | 10 | BUILT | - |
| S25.6 | Export | Admin/safety | 10 | BUILT | - |
| S25.7 | Backups (create, list, verify) | Admin/safety | 10 | BUILT | Automatic backup has no caller |
| S25.8 | Restore | Admin/safety | 10 | MISSING | backend in Backend plan Part 2 (G3) |
| S25.9 | Integrity check | Admin/safety | 10 | PARTIAL | Books-tie checks have no route |
| S25.10 | Pre-opening history items | Admin/safety | 10 | PARTIAL | No dedicated list |
| S11.6 | Dashboard / Home | Shell | 11 | BUILT | Content is open decision D6 |

**Screens to add (backend built, no screen yet)** — from inventory section C:
- Opening customer credit: create and reverse → phase 3; refund and cancel refund → phase 5.
- Opening customer credit: use on an invoice, and undo → phase 5 ("Apply credit now", B3-F2).
- Opening supplier credit: create and reverse → phase 3; receive into cash and cancel receipt → phase 5.
- Opening supplier credit: use on a bill or expense, and undo → phase 6.
- Refund cancel and credit-use undo: customer side → phase 5; supplier refund cancel → phase 6.
- "Return and refund now" (paid-at-once note): credit note → phase 5; purchase return → phase 6.
- Settlement discount: on receipts → phase 5; on supplier payments → phase 6.
- Bill OCR (propose, then save as draft) → phase 6.
- Barcode scan lookup and duplicate check → phase 3.
- Not buildable yet (no backend): overpayment excess as credit (phases 5 and 6); Supplier Balance Detail report (phase 9).

## Appendix B — Route coverage

Routes registered: **227**. Mapped to at least one screen: **210**. Not mapped: **17** (listed below). The 16 opening-credit routes have no screen yet; their screens are in the Screens to add list under Appendix A.

| Route | Phase | Screen that will use it |
|---|---|---|
| GET /health | none | Infrastructure health check, not a screen |
| POST /opening-customer-credits | 3 | Opening customer credit: create (new screen) |
| POST /opening-customer-credits/:id/reverse | 3 | Opening customer credit: reverse (new screen) |
| POST /opening-customer-credits/:id/refunds | 5 | Opening customer credit refund (new screen) |
| GET /opening-customer-credits/:id/refunds | 5 | Opening customer credit refund (new screen) |
| POST /opening-customer-credit-refunds/:id/cancel | 5 | Opening customer credit refund cancel (new screen) |
| POST /opening-customer-credits/:id/applications | 5 | Opening customer credit use on an invoice (new screen) |
| POST /opening-credit-applications/:id/undo | 5 | Opening customer credit use undo (new screen) |
| POST /opening-supplier-credits | 3 | Opening supplier credit: create (S10.7 / S20.14) |
| GET /opening-supplier-credits | 3 | Opening supplier credit list (S20.14) |
| POST /opening-supplier-credits/:id/reverse | 3 | Opening supplier credit: reverse (S20.14) |
| POST /opening-supplier-credits/:id/receipts | 5 | Opening supplier credit: receive into cash (new screen) |
| GET /opening-supplier-credits/:id/receipts | 5 | Opening supplier credit receipts (new screen) |
| POST /opening-supplier-credit-receipts/:id/cancel | 5 | Opening supplier credit receipt cancel (new screen) |
| POST /opening-supplier-credits/:id/applications | 6 | Opening supplier credit use on a bill or expense (new screen) |
| GET /opening-supplier-credit-applications | 6 | Opening supplier credit use list (new screen) |
| POST /opening-supplier-credit-applications/:id/undo | 6 | Opening supplier credit use undo (new screen) |

Phase 3 uses (create, reverse, list) and phase 5 or 6 uses (refund, use, undo) for the new opening-credit screens.

## Appendix C — Test points → screen → phase

| Test point | Screen id(s) | Phase |
|---|---|---|
| 1 | S10.7, S23.12 | 3, 9 |
| 2 | S21.4, S14.5 / S15.4, S21.1 | 2, 4, 5, 7 |
| 4, 5, 7, 9 | S14.3, S15.1, S14.5, S15.4, S20.8, S20.16, S25.10, S11.4 | 1, 4, 5, 6, 10 |
| 9b | S25.4, S20.13 | 6, 10 |
| 6 | S14.5, S20.9 | 4, 6 |
| 12 | S23.4, S23.15, S25.6 | 9, 10 |
| SD | S20.16 | 6 |
| SD2 | S15.1 | 5 |
| OC1 | NONE (new opening-credit screens) | 3 and 5 |
| OC2 | NONE (new opening-credit screens) | 3 and 5 |
| C1 | S14.5, S15.4, S12.4 | 4, 5, 9 |
| C2 | S20.9, S20.10, S20.4 | 6, 9 |
| C3 | S23.6 | 9 |
| C4 | S14.5, S15.5, S20.9, S20.10 | 4, 5, 6 |
| C5 | S21.4 | 7 |
| C6 | S21.4 (undo match); S15.4, S20.10 (cancel refund) | 5, 6, 7 |
| C7 | NONE | 5 (after Batch A slice 3) |
| C8 | NONE (payment-side discount on S20.16) | 5 (after Batch A slice 3) |
| C9 | S14.5 | 4 |
| C10 | NONE | 5 (after Batch A slice 3) |
| C11 | S15.7, S14.5 | 4, 5 |
| C12 | S14.2, S14.3, S14.4 | 4 |
| PB-1 | S10.1–S10.9, S14.2, S14.3, S15.1 | 1, 2, 3, 4, 5 |
| PB-2 | S14.5, S15.4, S14.3 / S15.7, S14.4, S14.7 | 4, 5 |
| PB-3 | S15.2 (backend in Backend plan Part 2 (G3)), S14.1 | 4, 5 |
| PB-4 | S15.5, S14.5, S15.6 (backend in Backend plan Part 2 (G3)) | 4, 5 |
| PB-5 | S22.1–S22.5; S22.6–S22.9 (backend in Backend plan Part 2 (G3)) | 8 |
| PB-6 | S12.5 (backend in Backend plan Part 2 (G3)); S10.11, S10.12; S24.3 | 1, 3, 10 |
| PB-7 | S23.4–S23.14 | 9 |
| PB-8 | S25.4, S23.15, S25.6; S14.6 (backend in Backend plan Part 2 (G3)) | 4, 9, 10 |
| PB-9 | S25.7; S25.8 (backend in Backend plan Part 2 (G3)) | 10 |
| PB-10 | S11.5, S14.2, S13.3 | 1, 3, 4 |