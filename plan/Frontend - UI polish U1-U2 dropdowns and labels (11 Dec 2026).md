# UI polish U1–U2: dropdowns and labels — Implementation Plan (11 Dec 2026)

> **For agentic workers:** REQUIRED SUB-SKILL: superpowers:subagent-driven-development. Steps use `- [ ]`.
> Project rules: orchestrator (main session) briefs Sonnet workers and checks every result itself (`.claude/CLAUDE.md`).

**Goal:** Every dropdown in the app opens in the app's own style, and no row label sits in a coloured box any more.

**Architecture:** U1 styles the existing native `<select>` with Chrome's customizable select (`appearance: base-select`)
in one stylesheet rule, so its API, keyboard, screen-reader behaviour and all 71 `selectOptions` test steps stay as they
are. U2 adds one shared `StatusDot` component (coloured dot + plain word); every status chip keeps its name and words
but renders through it, and type labels become plain text.

**Tech stack:** React 19, Tailwind v4 tokens (`web/src/styles/tokens.css`), vitest + Testing Library. No new dependency.

**Spec (short design, decided in chat 11 Dec):**
- **Intent (his words):** "do not separate this info with another color … integrate this all kind of info boxes in a more
  appropriate manner … do it all over the app" (S47-2) · dropdowns like shadcn's, app runs in **Chrome** (S47-3).
- **Approaches weighed — labels:** A plain text (**chosen**) · B icon + text (15+ icons to learn, busy) · C type under the
  number (two-line rows break P7-Q4). Statuses: coloured **dot + plain word**, no fill (colour is meaning, so it stays on
  the dot only; red word only for danger).
- **Approaches weighed — dropdowns:** 1 style the native select (**chosen**: one component, zero test rewrites, browser
  keyboard/a11y; Firefox falls back to today's list) · 2 swap to Radix Select (36 screens + 71 test steps rewritten,
  blank `value=""` options need a workaround).
- **Non-goals:** searchable Combobox for customer/item/account (separate offer later) · filter tabs (`BillStatusTabs`,
  `StatusTabs`, `CustomerListPage`, `ExpenseListPage`, `ItemListPage` — these are buttons, they stay) · avatar ·
  reconcile tick circles · legacy `web/src/App.tsx` (imported by nothing; not touched) · the "Receipt voucher reversal"
  wording bug (Phase 7 audit item, server side).
- **Open for Dhruv (Q-U1):** the top-bar date pill "31/10/2025 · FY 2025-26". Rec: **keep** — it is page chrome, not row
  information, and the Retry state needs a visible control. If he says remove: plain muted text, Retry stays a button.

## Global constraints
- Spacing tokens only `ds-1/2/3/4/6/8` (ds-5 silently = no gap). Colours only from `tokens.css` (`text-success`,
  `bg-success` etc. — no hex in components).
- A status is always a **word**; the dot is `aria-hidden="true"` decoration (never colour alone).
- Status words do not change (Draft, Issued, Unpaid, Partly paid, Paid, Cancelled, Quotation, Converted, Live, Reversed,
  Posted, Active, Inactive, …). Cancelled is never struck through (Dhruv, 5 Dec).
- No new npm package. Chrome ≥ 135 is the target; other browsers must still work (plain list).
- CBM first (hard rule 11). One writer per file. No new files in `context/`. Never touch secrets.

## Review focus (no unit test can see these — jsdom does not draw the picker; checked in the browser, 1280 and 1024)
1. **Select inside a dialog or drawer** (`SplitDialog`, `RuleDrawer`, `InvoicePickerDialog`): the list opens above the
   dialog; Esc closes the list only, the dialog stays open.
2. **Select inside a scrolling table row** (`LineItemsGrid`): the list is not clipped by the table.
3. **Disabled and invalid** selects (`aria-invalid`) keep their disabled/red-border look.
4. **Long option text** (account names in `MapStep`, `VoucherFormPage`): the list is at least as wide as the box, never
   runs off the screen at 1024 px.
5. **Overdue rows:** `DueNote` is already red; the status word next to it must not double the red.

---

### Task U1: Styled dropdown (one worker)

**Files:**
- Modify: `web/src/styles/app.css` (new block, scoped to `select[data-slot="select"]`)
- Modify: `web/src/components/ui/select.tsx` (doc comment only, if needed)
- Modify: `web/src/screens/banking/register/BankRegisterPage.tsx:124`, `web/src/screens/bills/list/BillListPage.tsx:154`,
  `web/src/screens/setup/SetupWizard.tsx:579` — bare `<select>` → `<Select>` from `@/components/ui/select` (keep `id`,
  `aria-label`, `value`, `onChange`, width classes; drop local look classes the component already gives)
- Create: `web/src/components/ui/select.test.tsx`

**Interfaces:** Produces nothing new — `Select` keeps `React.ComponentProps<"select">`.

- [ ] **Step 1: failing test** `select.test.tsx`: `renders a native select with data-slot="select"` · `passes options
  through and fires onChange` (`userEvent.selectOptions(select, "Books")` → handler called with `"b1"`) · `keeps
  aria-invalid and disabled attributes`. Plus in the 3 moved screens' tests: their select now has `data-slot="select"`.
- [ ] **Step 2:** run `npx vitest run --root . web/src/components/ui/select.test.tsx` → the data-slot checks on the 3
  screens FAIL.
- [ ] **Step 3: CSS** in `app.css`, all inside `@supports (appearance: base-select)`:
  `select[data-slot="select"], select[data-slot="select"]::picker(select) { appearance: base-select }` ·
  picker: `border 1px var(--border)`, radius 8px, padding 4px, margin-top 4px, `background var(--surface)`, popover
  shadow (two layers, 12%/8%), `min-width: anchor-size(width)` · `option`: padding 7px 10px, radius 6px, `text-body`;
  `:hover`/`:focus-visible` → `background var(--surface-sunken)`; `:checked` → weight 600;
  `::checkmark` → `order: 1; margin-left: auto; color: var(--primary)` · `::picker-icon` → `color var(--neutral)`,
  `rotate 180deg` when `:open` · `option:disabled` → `color var(--text-muted)`. Live spike of this look: S47 chat.
- [ ] **Step 4: move the 3 bare selects** onto `<Select>`.
- [ ] **Step 5:** run all 5 gates (below). The 71 existing `selectOptions` steps must pass **unchanged**.
- [ ] **Step 6: browser** (orchestrator): Review focus 1–4 at 1280 and 1024; screenshot the register filter open.
- [ ] **Step 7: commit** (announced to Dhruv, explicit paths).

### Task U2: Labels without boxes (one worker, parallel with U1 — disjoint files)

**Files:**
- Create: `web/src/components/ui/status-dot.tsx`, `web/src/components/ui/status-dot.test.tsx`
- Modify (render through `StatusDot`, names/props/words unchanged): `components/ui/status-chip.tsx`,
  `screens/invoices/StatusChip.tsx`, `screens/bills/BillStatusChip.tsx`, `screens/expenses/StatusChip.tsx`,
  `screens/quotations/QuotationChip.tsx`, `screens/recurring/RecurringListPage.tsx`, `screens/customers/CustomerTable.tsx`,
  `screens/items/StockSummary.tsx`, `screens/items/ItemTable.tsx` (low stock → warning dot), `screens/opening/fields.tsx`
  (Live/Reversed), `screens/payments/PaymentListPage.tsx`, `screens/supplier-payments/SupplierPaymentListPage.tsx`,
  `screens/banking/money-movements/parts.tsx` (Posted/Cancelled)
- Modify (plain text, no box): `screens/banking/register/RegisterTable.tsx:108` (type), `PaymentListPage.tsx:117` and
  `SupplierPaymentListPage.tsx:110` ("Opening balance" → muted text), `screens/invoices/RowMenu.tsx:95` ("Coming soon" →
  muted caption), `screens/banking/accounts/BankAccountsHomePage.tsx:115` ("N to review" → `text-caption font-semibold
  text-primary`, no fill — my call: it is a call to act, unlike the muted "Nothing to review")
- Modify tests that pin the old look: `components/ui/status-chip.test.tsx`, `screens/bills/list/BillListPage.test.tsx`

**Interfaces — Produces:**
`StatusDot({ tone, hollow, children }: { tone: "neutral" | "info" | "warning" | "success" | "danger" | "primary";
hollow?: boolean; children: ReactNode }): ReactElement` — renders
`<span data-slot="status" class="inline-flex items-center gap-ds-2 whitespace-nowrap text-small">` + dot
`<span aria-hidden="true" class="size-2 shrink-0 rounded-full">` (filled `bg-{tone}`, or hollow `border-[1.5px]
border-current` in `text-{tone}`) + the word. Word colour: `text-text` for info/warning/success/primary,
`text-text-muted` for neutral, `text-danger` for danger.

- [ ] **Step 1: failing test** `status-dot.test.tsx`: `shows the word` · `dot is aria-hidden` · `no background fill on
  the wrapper` (class has no `bg-` and no `rounded-pill`) · `danger word is red, neutral word is muted` ·
  `hollow draws a ring, not a fill`.
- [ ] **Step 2:** run it → FAIL (module missing).
- [ ] **Step 3:** write `status-dot.tsx`; tone map from the old chips: neutral↔Draft/Cancelled/Quotation/Reversed/
  Inactive, info↔Issued/Unpaid, warning↔Partly paid/Low stock, success↔Paid/Active/Live, primary↔Posted.
- [ ] **Step 4:** re-point every chip file listed above; replace the plain-text labels; update the 2 tests that pinned
  old classes (they now assert `data-slot="status"` and the word, not tint classes).
- [ ] **Step 5:** all 5 gates.
- [ ] **Step 6: done-when grep** — `grep -rn "rounded-pill" web/src --include=*.tsx | grep -v test` returns **only**:
  `app/TopBar.tsx` (date pill, FY retry, avatar — pending Q-U1) and the 5 filter-tab files named in Non-goals.
- [ ] **Step 7: browser** (orchestrator): register, invoice list, bill list, expense list, payments, customers, items,
  money movements, bank accounts home — 1280 and 1024; Review focus 5.
- [ ] **Step 8: commit** (announced, explicit paths).

## Gates (run in `book-buddha/`, read the counts)
`npx tsc --noEmit -p .` · `npx tsc --noEmit -p web` · `npx vitest run --root . --dir src` ·
`npx vitest run --root . web/src` · `npx vite build`. Baseline 11 Dec: backend 1,906 / 161, web 696 / 59.
Run the two vitest suites **one after the other**, not at the same time (S47: running them together gave 2 false
timeouts).
