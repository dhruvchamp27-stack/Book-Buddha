# Pilot screen S14.1: Invoice list (design)

*Status: DRAFT for Dhruv's approval. Branch `Prototype`, folder `Book-Buddha-Prototype`. Rulings: S33-5..8,
S34-1..4 (backend folder `context/decisions.md`). Master plan: `plan/Frontend - Master build plan (2 Dec 2026).md`.*

## 1. Intent and why
The first real screen of the new frontend, built fast (S34-1) so Dhruv can judge the look, density, keyboard flow
and ₹ alignment on real data, which drawings hide (S33-6). It also lays the parts every later screen reuses: the
app shell, design tokens, money/date formatters, the API client, the table, chips, dialogs and toasts.
Once accepted it is combined with its backend on the new `mvp` branch and used there as a real user would (S34-2).

**Source of the look and layout:** Dhruv's Claude Design canvas "Book Buddha — Invoice List pilot"
(claude.ai/artifact/SGT1rjdNT8uNzE7SDgCy57): 6 boards: Main (app shell + list), Columns, Mark paid, States,
Menus, Toasts; its design system `book-buddha` (tokens.css, components/bundle.css). Local copies:
scratchpad `artifact-files/.../project/`; written spec of the 5 side boards: scratchpad
`invoice-list-boards-spec.md`. Component catalogue Doc GFtck1MqCLGc395RC7JaBC (summary: scratchpad
`catalogue-summary.md`). Report section: `context/design/frontend-report/14-sales-documents.md` S14.1.

## 2. Goals
- G1 App shell as in Main: side menu (collapsible to icons), business switcher, top bar (search box, FY chip,
  Help, Lock, user badge).
- G2 Invoice list as in Main, on REAL data from the backend: four money tiles (Overdue, Not due yet, Drafts,
  Paid in last 30 days), status tabs with counts (All, Drafts, Unpaid, Overdue, Paid, Cancelled), search
  (number, customer, fair), date range, Customer and Fair filters, the table (tick box, Date, Number, Customer,
  Fair, Due + note, Amount ₹, Balance due ₹, Status chip, row action + ⋯ menu), totals row, paging,
  Comfortable (40px) / Compact (32px) rows.
- G3 Columns board: sort, resize, reorder, choose columns; choices kept for next time.
- G4 Menus board: every menu (row ⋯ per status, date range, customer, fair, export) with the corrections in §5.
- G5 Mark paid (bulk) per S34-4: dialog with Payment date, Payment method, **Paid into** (money account),
  optional **Reference**; pays each selected invoice's FULL balance with one real payment each; result toast
  with any refusals listed.
- G6 States board: loading skeleton, first-time empty, load error with retry, plus "no invoices match" with
  Clear filters.
- G7 Toasts board behaviour via Sonner (S19-1): stack, saving progress, swipe; no Undo on anything posted.

## 3. Non-goals (this pilot)
- The screens behind New invoice, Continue (draft), Receive payment, View: each button shows a small
  "This screen comes next" note (S34-4 (3)).
- Final fonts and icon set (S34-4 (4)): use the token font stack's fallback (Segoe UI) and copy the design's own
  inline SVG icons into one local icon file. No font or icon package.
- Logo work and logo motion (S34-1). cube-motion may be used for light touches only if it costs nothing extra.
- Dark mode; screens below 1024px wide (desktop only, light only: master plan global constraints).
- Global search behaviour (the top-bar box is shown; it searches nothing yet: "coming soon" placeholder).

## 4. Anti-goals (a failure even if it "works")
- The browser computes money. Totals, balances, overdue amounts come from the API; the screen only adds up
  the figures it was given for the totals row and the tiles, in integer paise, never floats.
- Any edit or delete control on a posted (Issued/Partial/Paid/Cancelled) invoice.
- A default-shadcn or generic "AI dashboard" look: tokens from the design system govern.
- A button that silently does nothing.

## 5. Decisions already taken
| # | Decision | Source |
|---|---|---|
| D1 | Status words: Draft, Issued, Partly paid, Paid, Cancelled; Overdue = Issued or Partly paid past due date (a tab and a due note, not a separate chip) | S33-7(f), S34-4 |
| D2 | Bulk Mark paid IN, with Paid into + Reference; full balance only | S34-4 (1) |
| D3 | Challans, Purchase orders (menu) and Send / Send by email (bulk bar, row menu): shown greyed with a "Coming soon" tag, not clickable | S34-4 (2) |
| D4 | Row-menu "Edit" on an issued invoice removed; "Delete draft…" removed (drafts keep their number, S17-8) | S34-4 Claude's calls |
| D5 | Cancel invoice: offered where the backend allows it; if it refuses (e.g. live payments), show its reason in plain words | S34-4 |
| D6 | Quotations live on their own screen (separate menu item), not in this list | design Main; O14.2 |
| D7 | Toasts = Sonner; motion plain CSS first | S19-1 |
| D8 | Dates shown as in the design, DD/MM/YYYY; money in Indian grouping with 2 decimals via ONE shared formatter | design, master plan |
| D9 | Stack: React 19 + Vite 7 + Tailwind 4 + shadcn/ui (radix-ui) + TanStack Table + TanStack Query + react-router + Sonner, all installed 5 Dec | S33-7(b), G2, S34 |
| D10 | Design fixes: Mark paid count = invoices that can be paid (drafts/paid/cancelled left out, said in the dialog); toast time one value; keyboard: focus trap and return in dialogs, Enter submits, Esc closes, arrow keys in menus | Claude's calls |

## 6. Constraints
- Backend routes (this folder's `book-buddha/src/api/server.ts`, same code as backend ca20479): `GET /auth/status`,
  `POST /auth/login`, `GET /auth/session` (sign-in: reuse `web/src/AuthGate.tsx` + `session.ts`);
  `GET /companies`, `/businesses`, `/customers`, `/fairs`, `/accounts` (money accounts) for names and filters;
  `GET /invoices?businessId=` (all statuses incl. quotations: filter those out); `GET /reports/receivables`
  (balance due, age); `GET /payments` (paid last 30 days); `POST /invoices/:id/payments` (Mark paid: body
  amountPaise, paidOn, moneyAccount, paymentMode, paymentReference, plus the history/confirm options);
  `POST /invoices/:id/cancel`. Web calls go through `/api` (Vite proxy to 127.0.0.1:3000).
- Every save follows the master plan's cross-cutting checklist: past-month confirm, before-opening confirm,
  locked-FY refusal, double-click safety, server errors in plain words.
- "All businesses" in the switcher: the list shows every business of the company; one business narrows it.
- Real data for the pilot: a dev database loaded with the October 2025 e2e figures (INV-001..004/25-26 etc.)
  through the API, never a real customer database (S11-16); dummy business details (S32-4).
- Hard rules: no new package without Dhruv's yes; no new `context/` files; nothing committed or pushed without
  his yes; frontend writes only `book-buddha/web/**` (+ test config).

## 6a. Backend companion (S34-5: built in parallel on `autonomous`, meets this screen on `mvp`)
Found by the builder check (5 Dec): `GET /invoices` returns no amounts, and `/reports/receivables` covers only
finalized invoices still owed. So, on the backend branch, with tests:
- **B1** `GET /invoices` rows gain `totalPaise`, `paidPaise`, `balanceDuePaise` (cancelled: balance 0; draft:
  total of its lines, paid 0), plus `daysOverdue` (null when not overdue), worked out in the books engine.
- **B2** A tile summary (e.g. `GET /invoices/summary?businessId=&customerId=&fairId=&fromDate=&toDate=`): Overdue
  (amount, count, oldest days late), Not due yet (amount, count), Drafts (amount, count), Paid last 30 days =
  **money received against invoices in the 30 days to "today": receipts + cash sales paid at once** (S34-5).
- The frontend is built against this agreed shape (typed client + a stand-in on `Prototype`); the real-data check
  happens on `mvp` (S34-2). The exact field names are fixed in the backend build plan and copied into the client.

## 6b. Builder-check calls (Claude's, 5 Dec; Dhruv may overrule)
- Tiles and tab counts follow every filter (business, date range, customer, fair, search) except the status tab.
- Dev "today" set to 31/10/2025 so the October 2025 data falls in "this financial year".
- Export menu: live through the backend's `GET /exports/invoices` (.csv / .xlsx; line-level as built). Print list,
  invoice Print / Preview / Download PDF, Duplicate, See payments, Import from Excel: greyed "Coming soon" (D3 rule).

## 7. Approaches considered
| Approach | Trade-off | Verdict |
|---|---|---|
| A. React screens from the design, built with shadcn parts on the design-system tokens (Tailwind theme mapped from tokens.css), real API | Matches S33-7 (shadcn), reusable for all 118 screens; more set-up for the first screen | **Chosen** (one sensible way) |
| B. Port the design's HTML/CSS (bundle.css) as plain CSS components | Fastest to look identical; abandons the ruled shadcn stack and its accessible menus/dialogs | Rejected (S33-7(b)) |
| C. Keep extending the existing 769-line `App.tsx` | No new structure; cannot scale to 118 screens | Rejected |

## 8. Left to the builder
File layout under `web/src/` (shell, screens, shared components, api, format, tokens), routing set-up, query
caching, how column preferences are stored (browser storage is fine for the pilot), test set-up (component +
browser tests, axe, screenshots at 1280 and 1024), how the dev database is seeded.

## 9. Acceptance
Dhruv works the screen on the October figures: tiles, tab counts, balances and totals match his hand-worked
numbers; a bulk Mark paid on two invoices posts two real payments into the chosen account; then the
Screen Standard's part-8 checklist (report S14.1 §8, items 1–10).
