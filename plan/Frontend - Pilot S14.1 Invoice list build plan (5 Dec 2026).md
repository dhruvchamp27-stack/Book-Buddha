# Pilot S14.1 Invoice list — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The Invoice list screen and the app shell around it, as in Dhruv's Claude Design canvas, on the real backend.

**Architecture:** New `web/src/app/` (shell, router, providers), `web/src/lib/` (api client, formatters), `web/src/ui/` (shared shadcn-style parts on the design tokens), `web/src/screens/invoices/` (the screen). The old 769-line `App.tsx` stays reachable at `/legacy` untouched. Data via TanStack Query; table via TanStack Table; toasts via Sonner.

**Tech Stack:** React 19, Vite 7, TypeScript, Tailwind 4 (`@tailwindcss/vite`), radix-ui, class-variance-authority, clsx, tailwind-merge, @tanstack/react-table 9, @tanstack/react-query 5, react-router 8, sonner 2, react-day-picker 10; tests vitest + @testing-library/react + user-event + jsdom; @playwright/test + @axe-core/playwright; agentation 3.1.2 (dev only). All installed 5 Dec.

**Spec:** `plan/Frontend - Pilot S14.1 Invoice list design (5 Dec 2026).md` (this folder). Design boards (local copies): `C:\Users\Admin\AppData\Local\Temp\claude\s\601548263920\scratchpad\claude-0\a\00000000-0000-0000-0000-000000000000\scratchpad\artifact-files\cc9ca7bd-2c1a-4163-88fe-107b028117b6\project\` (Main, Columns, MarkPaid, Menus, States, Toasts `.dc.html`; `ds/book-buddha/tokens.css`, `components/bundle.css`). Written spec of 5 boards: `C:\Users\Admin\AppData\Local\Temp\claude\s\601548263920\scratchpad\invoice-list-boards-spec.md`.

## Global Constraints
- Folder `C:\Users\Admin\Desktop\Book-Buddha-Prototype\book-buddha`, branch `Prototype`. Writes only `web/**`, plus `vite.config.ts` (Tailwind plugin) and Playwright config/tests under `web/e2e/`.
- No new packages. No fonts/icon packages (S34-4): font stack from tokens (falls back to Segoe UI); icons = the design's inline SVGs, collected in `web/src/ui/icons.tsx`.
- Money: integer paise from the API; display only via `formatRupees`; the browser only SUMS given paise for the totals row. No other arithmetic on money.
- Dates: display DD/MM/YYYY via `formatDate`; API dates are ISO.
- Words exactly as the design, except: no "Edit" on issued rows; no "Delete draft…"; Challans, Purchase orders, Send, Send by email, Print list, Print / Preview / Download PDF, Duplicate, See payments, Import from Excel are greyed with a "Coming soon" tag (aria-disabled, not clickable); New invoice / Continue / Receive payment / View open a "This screen comes next" dialog.
- Status words: Draft, Issued, Partly paid, Paid, Cancelled (chips); Overdue is a tab and the due note "Overdue · N days".
- Desktop only, light only; checked at 1280 and 1024 wide. WCAG 2.2 AA.
- Backend amounts (B1/B2) arrive on `mvp`; here the client accepts rows WITHOUT `totalPaise` etc. and shows "—" for any missing figure, and the tiles show "—" when `/invoices/summary` returns 404.
- No git writes, never open `.env`, secrets or `*.db`. CBM first where the code is indexed.
- Gates: `npx tsc --noEmit -p .` = 0 · `npx vitest run --root . web` green · `npx vite build` OK.

## Review Focus
1. A business with zero invoices → first-time empty state ("No invoices yet") with New invoice, not a broken table.
2. API down / 401 session expired → load-error state with Retry; 401 sends to sign-in (AuthGate), never a raw message.
3. Mark paid on a mix (draft, paid, cancelled, issued) → only payable ones counted and paid; the dialog says how many were left out.
4. A refusal on one invoice in bulk Mark paid (locked year, past-month confirm needed) → the others still pay; the toast lists the refused numbers in plain words.
5. Number sorting: INV-010/25-26 sorts after INV-009/25-26 (by sequence, not text), and across financial years by year first.

---

### Task 1: Foundation — Tailwind tokens, formatters, API client, router, providers

**Files:** Modify `vite.config.ts`, `web/src/main.tsx`. Create `web/src/styles/tokens.css` (copy of design `tokens.css`), `web/src/styles/app.css` (Tailwind import + `@theme` mapping every token: colours, spacing 1–8, radii, shadows, text styles), `web/src/lib/format.ts`, `web/src/lib/api.ts`, `web/src/app/router.tsx`, `web/src/app/providers.tsx`. Tests `web/src/lib/format.test.ts`, `web/src/lib/api.test.ts`.

**Interfaces (produces):**
- `formatRupees(paise: number | null | undefined): string` → `"1,02,280.00"`, `"0.00"`, `"-5,000.00"`, `"—"` for null/undefined.
- `formatDate(iso: string | null | undefined): string` → `"2025-10-31"` → `"31/10/2025"`; `"—"` for empty.
- `apiGet<T>(path: string, query?: Record<string, string | undefined>): Promise<T>` and `apiPost<T>(path: string, body: unknown): Promise<T>` — prefix `/api`, `authHeaders()` from `session.ts`; non-2xx throws `ApiError { status: number; message: string }` where message is the server's plain `message`/`error` text, else "Something went wrong. Try again.".
- Router: `/` → redirect `/invoices`; `/invoices` → `InvoiceListPage` (Task 3); `/legacy` → old `App`; inside `AuthGate`, inside `AppShell` (Task 2). Providers: QueryClient (retry 1), Sonner `<Toaster />`, and `{import.meta.env.DEV && <Agentation />}`.

- [ ] Step 1: tests for `formatRupees` (100000 → "1,000.00"; 10228000 → "1,02,280.00"; 5 → "0.05"; null → "—") and `formatDate`; tests for `api` (mock `fetch`: 200 JSON; 400 `{message:"Payment date is in a locked year."}` → ApiError with that message; network error → ApiError status 0 "Can't reach Book Buddha. Is it running?").
- [ ] Step 2: run `npx vitest run --root . web/src/lib` → FAIL. Step 3: implement (use `Intl.NumberFormat('en-IN', {minimumFractionDigits:2})` on paise/100 for display only). Step 4: run → PASS; `npx vite build` OK.

### Task 2: App shell

**Files:** Create `web/src/app/AppShell.tsx`, `web/src/app/Sidebar.tsx`, `web/src/app/TopBar.tsx`, `web/src/app/BusinessSwitcher.tsx`, `web/src/ui/icons.tsx`, `web/src/ui/ComingSoon.tsx`. Test `web/src/app/AppShell.test.tsx`.

**Interfaces:** Consumes Task 1. Produces `useCurrentBusiness(): { companyId: string | null; businessId: string | null /* null = All businesses */; setBusinessId(id: string | null): void }` (context; kept in localStorage `bb.businessId`); `<ComingSoon label="Challans" />` greyed item with tag.

Layout and words exactly as design Main: brand, switcher ("Lotus Books & Co." = company name from `GET /companies`; "All businesses" or business name from `GET /businesses`), nav groups Sales / Stock & fairs / Purchases / Insights, Settings, Admin & safety, Collapse menu (60px icon rail). Top bar: search box ("Search customers, items, invoices, reports…", Ctrl K; searches nothing yet: shows "Coming soon" tooltip), FY chip from today setting (`GET /settings/today` → "FY 2025-26"), Help, Lock the app (calls `POST /auth/logout`), user badge.

- [ ] Steps: failing test (renders "Invoices" nav as current page; "Challans" has `aria-disabled="true"` and "Coming soon"; Collapse menu toggles label to "Expand menu"; switcher lists businesses) → FAIL → implement → PASS.

### Task 3: Invoice list — data, tiles, tabs, table, states

**Files:** Create `web/src/screens/invoices/api.ts`, `InvoiceListPage.tsx`, `MoneyTiles.tsx`, `StatusTabs.tsx`, `InvoiceTable.tsx`, `StatusChip.tsx`, `RowMenu.tsx`, `ComesNextDialog.tsx`, `ListStates.tsx`. Tests `InvoiceListPage.test.tsx`, `InvoiceTable.test.tsx`.

**Interfaces:**
- `type InvoiceRow = { id; number; businessId; customerId; fairId?; invoiceDate; dueDate?; status; paymentAccount; totalPaise?; creditedPaise?; paidPaise?; balanceDuePaise?; listStatus?: "DRAFT"|"ISSUED"|"PARTLY_PAID"|"PAID"|"CANCELLED"|"QUOTATION"; daysOverdue?: number|null }` (B1 shape; optional fields until `mvp`). When `listStatus` is missing, fall back to `status` (DRAFT→Draft, FINALIZED→Issued, CANCELLED→Cancelled).
- `type InvoiceSummary` = backend plan Task 2 `InvoiceListSummary`.
- `useInvoices(filter)`, `useInvoiceSummary(filter)`; filter = `{ businessId?; customerId?; fairId?; fromDate?; toDate?; search?: string; tab: "all"|"draft"|"unpaid"|"overdue"|"paid"|"cancelled" }`. Quotations always removed from the list.
- Tab rules: unpaid = ISSUED+PARTLY_PAID; overdue = those with daysOverdue > 0; paid = PAID; cancelled = CANCELLED; draft = DRAFT. Counts follow all filters except the tab. Tiles click → set tab (overdue / unpaid / draft / paid), click again → All.
- Table columns (design Main): tick, Date, Number (link style), Customer (name from `GET /customers`), Fair (from `GET /fairs`, "—"), Due (date + note: "Overdue · N days" danger / "Due in N days" muted / "No due date"), Amount (₹), Balance due (₹, bold when > 0, "—" cancelled), Status chip, Action (Draft "Continue", Issued/Partly paid "Receive payment", Paid/Cancelled "View") + ⋯ menu per design Menus with the Global-Constraints removals. Totals row: "Total · N invoices shown", sums of shown non-cancelled amount and balance. Paging 25 per page ("Showing 1–N of M"). Density Comfortable 40px / Compact 32px (toggle in the column chooser, Task 4). Cancelled row: muted text, number struck through.
- States (design States board): skeleton while loading; "No invoices yet" first-time empty with New invoice; load error "Couldn't load invoices." + Retry; "No invoices match these filters." + Clear filters.

- [ ] Steps: failing tests with a mocked API (fixture of 6 invoices covering every status incl. one overdue 11 days and one quotation): quotation not shown; tab counts All 5 / Drafts 1 / Unpaid 2 / Overdue 1 / Paid 1 / Cancelled 1; totals row sums shown non-cancelled paise; Overdue tile click → Overdue tab; row action "Receive payment" opens "This screen comes next"; rows without `totalPaise` show "—"; loading / empty / error / no-match states → FAIL → implement → PASS.

### Task 4: Filters, search, columns (sort, resize, reorder, choose)

**Files:** Create `web/src/screens/invoices/FilterBar.tsx`, `DateRangeMenu.tsx`, `PartyMenu.tsx` (customer and fair pickers with search, per design Menus), `ColumnChooser.tsx`, `useListPrefs.ts`. Test `FilterBar.test.tsx`, `ColumnChooser.test.tsx`.

**Interfaces:** `useListPrefs("invoices")` → `{ columns: {id; visible; width}[]; order: string[]; sort: {id; desc}; density: "comfortable"|"compact"; pageSize: 25|50|100; set...; reset() }` stored in localStorage `bb.prefs.invoices`. Date range presets per design Menus (This financial year default = FY of the stored today; This month; Last month; Custom with From ≤ To validation). Search matches number, customer name, fair name (case-insensitive). Number sort = by FY then sequence (parse `INV-<seq>/<yy-yy>`). Columns per design Columns board; Reset restores defaults and shows an info toast with Undo (allowed: posts nothing).

- [ ] Steps: failing tests (customer filter narrows rows and counts; search "sunrise" finds by customer; INV-010 after INV-009; hiding Fair column persists after remount; From later than To shows "From date must be before To date") → FAIL → implement → PASS.

### Task 5: Bulk bar + Mark paid

**Files:** Create `web/src/screens/invoices/BulkBar.tsx`, `MarkPaidDialog.tsx`, `markPaid.ts`. Test `MarkPaidDialog.test.tsx`, `markPaid.test.ts`.

**Interfaces:** `markPaid(invoices: InvoiceRow[], input: { paidOn: string; paymentMode: string; moneyAccount: string; paymentReference?: string }, confirm: ConfirmFlags): Promise<{ paid: string[]; refused: { number: string; reason: string }[] }>` — one `POST /invoices/:id/payments` per payable invoice (ISSUED/PARTLY_PAID) with `amountPaise = balanceDuePaise`, sequential, never twice (button disabled while saving). Read `paymentInput` and `historyOptions` in `src/api/server.ts` for the exact confirm flags; when the API refuses for a missing past-month / before-opening confirm, show the confirm dialog (master plan checklist 1–2) and retry the rest with the flag. "Paid into" options = money accounts from `GET /accounts?companyId=` (cash and bank only, active only). Bulk bar per design: "N selected", Mark paid, Send (Coming soon), Print (Coming soon), Export to Excel (selected only, via `GET /exports/invoices?format=xlsx`), Clear selection. Dialog per design MarkPaid board plus Paid into + Reference; title counts payable invoices and says "N can't be paid here (drafts, paid or cancelled) and were left out."; Enter submits, Esc closes, focus returns to the Mark paid button. Result: Sonner toast "Marked N invoices paid" (+ refused list) at one duration (6 s).

- [ ] Steps: failing tests (mixed selection → only 2 POSTs with each balance; one 400 refusal → toast lists its number and reason; second click while saving does nothing; missing Paid into → "Choose where the money went") → FAIL → implement → PASS.

### Task 6: Export, polish passes, browser checks

**Files:** Create `web/src/screens/invoices/ExportMenu.tsx`, `web/e2e/invoices.spec.ts`, `web/e2e/playwright.config.ts`.

- Dev data: a SEPARATE dev database (never a real one, S11-16) loaded with the October 2025 e2e figures through the API (reuse the existing October e2e / acceptance-harness setup code under `book-buddha/acceptance` or `src/**/e2e*.test.ts`; read, don't edit), dummy business details (S32-4), and "today" set to 2025-10-31 via the settings/today route. Write the steps as `web/e2e/seed-dev.ts` (run with `npx tsx` only if tsx is already present; else a vitest-run script).
- Export menu (design Menus): Excel (.xlsx) and CSV live via `GET /exports/invoices?format=xlsx|csv&businessId=` (file download); PDF "Coming soon".
- Run the design skills on the built screen: Impeccable, UI UX Pro Max, Unslop (layout, hierarchy, states, a11y) and `design:ux-copy` (every word); fix findings or list them.
- Playwright (dev servers: API `npm run start:api` after `npm run build`, web `npm run dev:web`): signs in with the dev test account, opens /invoices, axe has 0 serious/critical violations, screenshots at 1280 and 1024 saved under the scratchpad (never in git, S29-1), keyboard-only run (Tab to tabs, arrow through menus, open/close Mark paid with Enter/Esc).
- [ ] Gates: `npx tsc --noEmit -p .` 0 · `npx vitest run --root . web` green · `npx vite build` OK · Playwright green. Orchestrator then checks in the browser pane and shows Dhruv.
