# R1: Inventory and skills-compliance audit (read-only), second pass 8 Dec 2026

Scope: `book-buddha/web/src` (app, components/ui, ui, lib, screens/*, AuthGate.tsx). `/legacy` (App.tsx, `.bb-legacy`) listed, not audited.
Evidence tags: **V** = verified in code (file:line) or in the live app; **I** = inferred (few remain).

## 0. What this pass is based on
**Rule files actually read (second pass):**
- Impeccable (`.claude/skills/impeccable/`): `SKILL.md` (Modes, Setup), `reference/craft-floor.md` (Verify, Refuse), `reference/audit.md` (5 dimensions, P0-P3), `reference/operate.md` (Operate depth), `reference/typeset.md`, `reference/layout.md`, `reference/harden.md`, `reference/clarify.md`. `reference/component-review.md` was read and is NOT applicable (it is a comp-to-build plate review pipeline, not a screen audit). I did not run `impeccable detect` (needs a launcher run; no installs/runs outside the brief).
- Unslop: `SKILL.md` (passes 1-5 read in full, Direction, Run) and `references/signs.md` (every sign line).
- UI UX Pro Max: skill invoked; `search.py` run for domains ux (error summary, required indicator, table, nav active state, focus not obscured, skeleton, touch target, modal focus, autofill, unsaved changes) and stack shadcn (field, dialog/sheet, table, tooltip, loading). Quoted below as "UXPM ux/<issue>" and "UXPM shadcn/<guideline>". Note: the script path in the skill text is wrong (`.claude/skills/...`); the real one is `<plugin>/skills/ui-ux-pro-max/scripts/search.py`.
- `design:accessibility-review`, `design:ux-copy`, `design:design-system`: invoked; checklists applied below as "A11Y-R", "UXC", "DS".

**Browser (tab-4, own tab):** 1440x900 and 1024x768 (plus 1000 for the ☰ menu): invoices, customers + new/edit panel, suppliers (empty) + new panel, items list + record, opening balances (4 tabs, business Books), rail menu, ☰ menu, business switcher, a "Coming soon" page. Measured with DOM scripts and screenshots (the pane scales screenshots down, so sizes come from computed values). Setup wizard skipped (not reachable). The 1440 run used the open 240px menu; at 1024 the menu stayed open because I had toggled it earlier in the session (state held in React), so 1024 results describe the open-menu case; rail-at-1024 not separately measured (I).
Restored afterwards: `bb.navCollapsed` removed, business switched back to Magazines, viewport reset to desktop. No data was saved or changed.

**Claims withdrawn or changed in this pass:** (a) "16px checkboxes fail WCAG 2.5.8": withdrawn, spacing exception applies (see C34). (b) "input text 16px": only under 768px (`text-base md:text-sm`); phone widths are out of scope per S19-1(7), so withdrawn. (c) "no aria-required" P0: confirmed in the browser tree but re-graded P1 (see section 3). (d) "UI UX Pro Max wants 44px": withdrawn, its web rule is the WCAG 24px rule. (e) Conflict #4 re-stated (the 44px source is `design:accessibility-review`).
Limits: `UI-1..UI-17` are not in `decisions.md`; the guide is the only text. CBM outlines returned nothing (used Read/grep).

Authority: owner rulings (S19-1 O-F1..10, S37-3, S40-5/6, S41-1..3) > DESIGN.md ✅ + PRODUCT.md > tokens.css/app.css > UI-BUILD-GUIDE > skills.

---
## A. Inventory

### A1. Screens and shell
| Phase | Screen / component | Route or file | What it does | States present | Responsive notes | Tests file |
|---|---|---|---|---|---|---|
| 1 | Sign-in, first password, recovery | `AuthGate.tsx` (560 ln) wrapping everything in `router.tsx` Root | Password sign-in, set first password, recovery-code reset, lockout line, shows recovery code once | checking, login, setup, recover, locked, field-linked error, busy | 2-col `lg:grid-cols-2`, right panel empty, form `max-w-xs` (V AuthGate.tsx:70-77); sign-in seen in browser (narrow, single column) | `AuthGate.test.tsx` |
| 1 | App shell | `app/AppShell.tsx` | Sidebar + top bar + `<main>` (px 16/24/32, pt 24, gap 24) | n/a | rail under 1280 unless user chose open, ☰ sheet under 1024 (V 1000px: ☰ 36x36, sheet 240 wide, focus lands on the business switcher) | `AppShell.test.tsx` |
| 1 | Sidebar | `app/Sidebar.tsx` | 5 groups + footer + collapse | active, hover, focus, greyed "Coming soon" rows | 240 open / 60 rail (V 1440). **Open menu content is 956px tall: at 900px (and 768px) the sidebar scrolls and the Collapse button (bottom 940) is off screen (V)**. "Purchase orders" label cut to "Purch…" by its own "Coming soon" tag (99px text in 52px, V) | `AppShell.test.tsx` (I) |
| 1 | Top bar | `app/TopBar.tsx` | Search (Ctrl K, "Coming soon"), today chip, Help (inert), Lock, avatar | today chip: ok/error | 61px tall (V); `flex-wrap` | `AppShell.test.tsx` (I) |
| 1 | Business switcher | `app/BusinessSwitcher.tsx` | Popover listbox: All businesses, Books, Magazines | loading, failed, selected | V: 240 popover, focus moves to the selected option, returns to trigger on choose; trigger name "Switch business: Books" | `AppShell.test.tsx` (I) |
| 1 | Today chip | `TopBar.tsx:99-117` | "31/10/2025 · FY 2025-26" | ok, error | pill | `AppShell.test.tsx` (I) |
| 1 | Idle sign-out | `app/IdleSignOut.tsx` | Warn at 59 min, out at 60, keep-alive | warning dialog | dialog max 480 | `IdleSignOut.test.tsx` |
| 1 | Setup gate | `app/SetupGate.tsx` | Picks wizard step or app | loading text, error + Try again | centred | `SetupGate.test.tsx` |
| 2 | Setup wizard (5 steps) | `screens/setup/SetupWizard.tsx` (633), `SetupFrame.tsx`, `financialYear.ts` | First-run, add-only, resumable | per-step error, busy, loading text | `max-w-md` column. **Not seen in browser** (company exists) | `SetupWizard.test.tsx` |
| 3 | Customers list | `/customers`: `CustomerListPage.tsx`, `CustomerTable.tsx`, `CustomerStates.tsx` | Status chips, search, sort name, 25/page, row menu | skeleton, first-time empty, no-match, error + retry, action error, delete dialog | V 1440: table 1135 wide in 1200 main, rows 40, no scroll. V 1024 (open menu): table min 860 > 735, scrolls inside card | `CustomerListPage.test.tsx` |
| 3 | Customer panel | `/customers/new`, `/:id/edit`: `CustomerFormPage.tsx`, `PanelParts.tsx` | Right sheet (S40-6) | loading text, not found, load fail, field errors, duplicate warning, discard dialog, inactive banner | V: 720px at 1440 and at 1024 (70% of width, list barely visible), body scrolls, footer pinned; first focus = Close button; 2-column rows | `CustomerFormPage.test.tsx` |
| 3 | Suppliers list + panel | `/suppliers…`: `Supplier*.tsx` | Same pattern, no delete | V: sample data has no suppliers, so only the first-time empty ("No suppliers yet", button "Add your first supplier") seen; panel opens at 720, focus on Close | same | `SupplierListPage.test.tsx`, `SupplierFormPage.test.tsx` |
| 3 | Items list | `/items`: `ItemListPage.tsx`, `ItemTable.tsx`, `ItemStates.tsx` | Items, stock, two chip rows (status; All/Tracked/Not tracked) + "Low stock only" checkbox | skeleton, empty, no-match, error | V 1440 fits (1135/1135); V 1024 table 980 > 735 scrolls | `ItemListPage.test.tsx` |
| 3 | Item record | `/items/new`, `/items/:id`: `ItemFormPage.tsx` (610), `StockSummary.tsx` | Full page, sections Basics, Prices, Stock; side panel | loading text, not found, load fail, duplicates, notices, toast "Saved." | V 1440 and 1024: grid 2fr/1fr, no horizontal scroll; at 1024 left column 416px | `ItemFormPage.test.tsx` |
| 3 | Opening balances (4 tabs) | `/opening-balances`: `OpeningBalancesPage.tsx`, `AccountsTab.tsx`, `PartyTab.tsx`, `StockTab.tsx`, `writer.tsx`, `fields.tsx` | One opening date; add rows; reverse | skeleton, load error, pick-business, banner, reverse dialog | V: page header 129px tall and sticky; no horizontal scroll at 1440 or 1024; tables 1087 wide | `OpeningBalancesPage.test.tsx`, `OpeningStockTab.test.tsx` |
| 0 | Invoice list (pilot) | `/invoices`: `InvoiceListPage.tsx`, `InvoiceTable.tsx`, `MoneyTiles.tsx`, `StatusTabs.tsx`, `StatusChip.tsx`, `RowMenu.tsx`, `ListStates.tsx`, `ComesNextDialog.tsx` | 4 tiles, 6 tabs, search, 25/page, totals row | skeleton, first-time empty, no-match, error | V 1440 table 1135 fits, Fair visible; V 1024: tiles wrap 2x2 (about 170px), table 950 > 719 scrolls; scrolled right the Date and Number columns disappear (no sticky first column) | `InvoiceListPage.test.tsx`, `InvoiceTable.test.tsx` |
| - | "This screen comes next" | `ui/ComingSoon.tsx`, `soon/:slug` | Landing for every unbuilt nav row | n/a | V: same title and text for every slug (no screen name, no action or back link) | none |
| - | Legacy | `/legacy` | not audited | - | - | - |
| - | Router / providers | `app/router.tsx`, `providers.tsx` | react-router, React Query, default Sonner, dev-only Agentation button (bottom right, visible in all screenshots, dev only) | - | - | - |

### A2. Shared primitives
| Component | File | Notes | Tests |
|---|---|---|---|
| Button | `components/ui/button.tsx` | shadcn cva, 6 variants; no loading or press | none |
| Input, Textarea, Select (native) | `input.tsx`, `textarea.tsx`, `select.tsx` | shadcn recipe | none |
| Label, Field set | `label.tsx`, `field.tsx` | shadcn Field; `FieldError` role=alert | none |
| Dialog | `dialog.tsx` | `bg-black/40`, `rounded-lg` | none |
| Sheet | `sheet.tsx` | right 720 / left 240 | `sheet.test.tsx` |
| Tooltip, `Tip` | `tooltip.tsx` | provider per tooltip (4 refs), 300ms | none direct |
| AmountBox | `amount-box.tsx` | ₹ prefix, tidy on blur | `amount-box.test.tsx` |
| Separator, Icons | `separator.tsx`, `ui/icons.tsx` | Lucide-style inline, 22 icons | none |
| lib | `format.ts`, `gstin.ts`, `api.ts`, `session.ts` | | 3 test files |
| Duplicated (V, counted) | `TextField` x2; search box x4; hand-rolled primary button in 8 files; list states x5; status chip x4; row menu x4; `FOCUS_RING` exported from BusinessSwitcher | | |

### A3. Browser-verified observations (new)
| Screen | 1440x900 | 1024x768 | Verdict |
|---|---|---|---|
| Customers list | rows 40, name links 351x20, sort button 46x16, no overflow, focus ring visible | table scrolls inside card (860>735) | ok; small targets pass by spacing (C34) |
| Customer panel | 720 wide, Close focused first, page behind `aria-hidden` (V), dialog named "New customer" | 720 of 1024, body scrolls, footer pinned | focus order gap (D8) |
| Invoices | tiles show "—" (summary not served), amount and balance "—", totals "—", 3 rows | tiles 2x2, table scrolls, key columns scroll away | empty-looking tiles with no explanation (D24) |
| Suppliers | first-time empty only | same | other states not verifiable on this data |
| Items list | two selected dark pills side by side (Active and All items) | scroll inside card | confusing double filter (D13) |
| Item record | sections render 16/600 (legend `text-base` beats `text-h2`, V computed) | no overflow | heading level drift (D14) |
| Opening balances | header 129px sticky; on scroll the header sits at top 0 over the whole top bar (both z-20, V computed top 0/129 vs top bar 0/61) hiding search and lock | same, 17% of the height | overlap (S40-5 parked) plus size (D20) |
| Rail and ☰ | rail 60, labels present via `aria-label` on all 14 links | ☰ sheet "Main menu" 240, 14 links | ok; footer items below fold (D6) |
| Coming soon | one generic page | same | D25 |

---
## B. Design system as built (values and bypasses)

| Aspect | What the code does | Bypass or drift (file:line) |
|---|---|---|
| Colour | tokens.css = guide §4.1; app.css maps names (V app.css:8-52) | Two scrims, neither a token: `bg-black/40` (dialog.tsx:21, sheet.tsx:24) and `bg-[rgba(31,42,36,0.4)]` (IdleSignOut.tsx:108, ComesNextDialog.tsx:18). Destructive = solid red + `text-white` (button.tsx:16-18). Only 2 raw rgba/hex in screens (count) |
| Typography | utilities text-h1.. text-caption (app.css:70-78); H1 24/32 700 Schibsted (V) | `text-sm/base/lg/xl/2xl` x45, `font-medium` x11 (500 = fourth weight): button.tsx:7, input.tsx, label.tsx:13, dialog.tsx:40, AuthGate.tsx:97, SetupWizard.tsx:83, fields.tsx TH. `text-[18px]` Sidebar.tsx:118, `text-[13px]` TopBar.tsx:127. `font-mono` x2. **Fonts not bundled** (no @font-face; `document.fonts` empty). `lang="en"` |
| Page base | wrapper sets `text-body text-text` | **Portals inherit browser black**: body colour `rgb(0,0,0)`, 16px; label and panel text black at 1440 (V) |
| Spacing | `p-ds-1..8` widely | 72 arbitrary `[Npx]` values (many structural widths); `gap-1.5` ItemFormPage.tsx:142,198 |
| Radius | md 8 / sm 4 / pill | **Inputs and selects 8px (V computed), guide 12.** `rounded-lg` dialog |
| Elevation | shadow-sm/md/lg mapped | `shadow-xs` on Input/Select/Textarea (input.tsx:9); `shadow-[0_0_0_1px_var(--primary)]` MoneyTiles.tsx:76; popover uses md |
| Buttons | shadcn + 8 files with hand-rolled `bg-primary px-ds-4` | two focus styles; no press, no loading; `transition-all` (button.tsx:7) |
| Inputs | h-36 (V), 1px strong border | ring-3 at 50% focus (input.tsx:11); label black 14/500 not caption/muted (V); phone `type=text`, no autocomplete (V DOM) |
| Selects | native, same look | wizard has own `SELECT_CLASS` (SetupWizard.tsx:19-20) |
| Tables | head sunken caption muted sticky; rows 40 (V); hairlines; hover tint; totals only on invoices | Opening tables: `TH/TD` 500 weight, rows 49 (V), no sticky head; sort glyph `▲▼` (CustomerTable.tsx:113, ItemTable.tsx:113) |
| Cards, chips | paper recipe; pill chips with dot | 4 chip copies; "Partly paid" |
| Tooltips | `bg-text text-surface`, 300ms, truncated-only mode | search tip is a bare div (TopBar.tsx:84-90) |
| Dialogs, sheets | Radix; sheet 720 | first focus on Close (V); Save before Cancel left (PanelParts.tsx:104-112); no enter/exit animation (I) |
| Toasts | default Sonner, one use (ItemFormPage.tsx:292) | not themed |
| Icons | inline stroke 1.5 | Unicode glyphs `▲ ▼ ‹` |
| Motion/z/browser surfaces | sidebar `transition-[width] duration-150 motion-reduce:transition-none`; pulse skeletons | `--m-*`, z-index tokens undefined; no `::selection`/caret/scrollbar; **no `scroll-padding` anywhere (0 hits)** despite sticky headers |

---
## C. Skills compliance (rebased on the rule files)

| # | Skill: file and section | Standard (paraphrase or short quote) | Implementation (file:line, V) | Compliance / gap | Recommended solution |
|---|---|---|---|---|---|
| C1 | Impeccable `craft-floor.md` Verify: Browser surfaces | "Theme text selection, the caret, scrollbars, focus rings, tabular numerals" | none in app.css; tabular nums mostly present | Gap | base layer: `::selection` primary-tint, `caret-color`, thin scrollbar (see conflict K2) |
| C2 | Impeccable `craft-floor.md` Verify: Spacing / Type | Read computed spacing; measure 65-75ch; fix what overflows at every breakpoint | Sidebar 956 tall overflows 900 and 768 (V); "Purch…" label cut | Gap | trim sidebar: footer pinned outside scroll, label `Purchase orders` shorter or tag moved to tooltip |
| C3 | Impeccable `craft-floor.md` Verify: States | hover, disabled, loading, error, empty, keyboard focus | Button has no loading; lists have all; tiles show "—" with no reason | Partial | Button `loading`; tile reason line "Summary not available" |
| C4 | Impeccable `craft-floor.md` Refuse: Unicode glyphs | "Unicode glyphs or emoji standing in for an icon system" | `▲▼` (CustomerTable.tsx:113), `‹` (ItemFormPage.tsx:366), `—` as value fine | Gap | use `ui/icons.tsx` sort and chevron icons |
| C5 | Impeccable `craft-floor.md` Refuse: modal for a task | no modal where inline will do | Discard/Reverse/Delete dialogs are confirmations of irreversible acts (guide §9); "This screen comes next" modal on every invoice action is a modal for no task | Mostly ok; pilot dialog gap | replace comes-next modal with a toast, since nothing needs interruption |
| C6 | Impeccable `operate.md` Typography | one family often right; fixed rem scale; display fonts not in labels/buttons/data | two families (UI-17 ruling), headings only; legends use display at 16/600 | Conflict K3; compliant in practice | keep |
| C7 | Impeccable `operate.md` Components | every component has default, hover, focus, active, disabled, loading, error; skeleton not spinner; consistent affordances | Button lacks active/loading; skeleton lists ✓; "same button shape": 8 hand-rolled vs shadcn | Gap | one Button |
| C8 | Impeccable `operate.md` Components | overlays escape their container (portal) | Radix portals everywhere ✓ | Compliant | none |
| C9 | Impeccable `operate.md` Motion | 150-250 ms, state only, no page-load choreography | 150ms width, pulse only | Compliant | none |
| C10 | Impeccable `typeset.md` Apply | 16px body floor unless a dense role justifies; load only used weights; metric-compatible fallback | 14px by token (dense, ruled S19-1/guide §19.4); fonts not bundled; Segoe UI fallback | Conflict K4; fonts gap | D1 |
| C11 | Impeccable `layout.md` Verify | density fits use; DOM and focus order agree with visual order; sticky elements and small targets expose failures | Opening header 129px sticky covers the top bar on scroll (V) | Gap | stop sticking the page header (S40-5) or `top: var(--topbar-h)` |
| C12 | Impeccable `harden.md` Text overflow | truncate with `min-width:0`, long names | `Tip whenTruncated`, `min-w-0` used widely ✓; V one truncated nav label | Mostly ok | fix C2 |
| C13 | Impeccable `clarify.md` Forms/Errors | persistent labels, required treatment consistent, errors say fix, announced | labels ✓, errors ✓ (`role=alert`), required treatment inconsistent: star only, no `aria-required` | Gap | D6 |
| C14 | Impeccable `audit.md` A11y: Form issues | "missing required indicators" | star present visually; programmatic missing (V tree) | Gap | D6 |
| C15 | Impeccable `audit.md` Responsive: Touch targets | 24x24 minimum (SC 2.5.8) unless an exception such as spacing applies | checkboxes 16x16, sort 46x16, name links 351x20, row menu 28 | **Compliant by spacing exception (V)**; earlier gap withdrawn | none; keep 28+ for row menu |
| C16 | Impeccable `audit.md` Theming | hard-coded colours not using tokens | 2 raw rgba (IdleSignOut, ComesNextDialog) + `bg-black/40` x2 | Minor gap | `--scrim` token |
| C17 | Impeccable `audit.md` Implementation Integrity | design-system drift, repeated shortcuts | 5 duplicated component sets (A2) | Gap | extract |
| C18 | Unslop `signs.md` Surfaces/color | no glows, gradients, blobs | none found (V grep + screenshots) | Compliant | none |
| C19 | Unslop `signs.md` Type | weights not 800/900; sentence case; no uppercase labels; one number format | no uppercase; 700 headings (token, K1); numbers one format but `-` negatives | Compliant except K1 | none |
| C20 | Unslop `signs.md` Icons | no emoji as icons; same icon box width | no emoji; `▲▼‹` glyphs; icon column aligned (V sidebar 36px rows) | Gap (glyphs) | C4 |
| C21 | Unslop `signs.md` Spacing | no `mt-[13px]`; rows same height | rows 40 in lists (V), opening tables 49/81 (V), `gap-1.5` | Gap | share table recipe |
| C22 | Unslop `signs.md` Copy | no exclamation, no greeting, "Search" not "Search anything...", no trailing period on labels, plausible data | placeholder "Search customers, items, invoices, reports…" (V); no `!` found; "Saved." toast has period; seed names plausible | Minor gap | shorten placeholder; "Saved" |
| C23 | Unslop `signs.md` Components | no pill badge hype; radius by size; no sparkline tiles | "Coming soon" tag pills on nav (quiet, owner ruling 5 Dec); tiles plain | Compliant | none |
| C24 | Unslop `signs.md` Motion | no `transition-all`, hover scale, animate width | `transition-all` Button (button.tsx:7); sidebar width | Gap | name properties |
| C25 | Unslop `SKILL.md` §1 Spacing: navigation | rows 32-36, 2-4 between, label closer to own items (24 above, 8 below) | rows 36, gap 2, group label `pt-4 pb-1` (16/4) (V 36px) | Compliant (guide values win) | none |
| C26 | Unslop `SKILL.md` §5 Type | 400/500, 600 at most; hierarchy by size not weight | tokens 400/600/700 | Conflict K1 | tokens win |
| C27 | UXPM ux "Required Indicators" | asterisk or "(required)" text | asterisk, aria-hidden | Partly meets the skill (visual); guide §7 wants words | add `(required)` text or `aria-required`; K5 |
| C28 | UXPM ux "Focusable Error Summary" (High) | summary at top of form, focus it after failed submit, link items | none; focus goes to first invalid field only (CustomerFormPage.tsx:143-145) | Gap (2+ errors) | summary `role=alert tabindex=-1` |
| C29 | UXPM ux "Error Placement" | error below input, `aria-describedby` | ✓ `aria-describedby` + `aria-invalid` (PanelParts.tsx:33-36) | Compliant | none |
| C30 | UXPM ux "Autofill Support" / "Mobile Keyboards" | use `autocomplete`, `inputmode` | `inputMode` on money; phone/email/GSTIN none (V DOM) | Gap | add `autoComplete` tel/email |
| C31 | UXPM ux "Active State" (Navigation) | current page visibly indicated | tint + primary + weight 600 (V computed), `aria-current` | Compliant | none |
| C32 | UXPM ux "Sticky Navigation" | fixed nav must not obscure content | top bar ok; page header covers top bar (V) | Gap | C11 |
| C33 | UXPM ux "Focus Not Obscured (Minimum)" (WCAG 2.2 AA) | offset sticky UI with scroll-padding | `scroll-padding` 0 hits, two sticky bars (61 + 129) | Gap | `scroll-padding-top` = stack height |
| C34 | UXPM ux "Touch Target Size" | web: 24 CSS px plus WCAG exceptions, not 44 | see C15 | Compliant | none |
| C35 | UXPM ux "Loading Indicators" | skeleton/progress with `aria-busy`; no flash for near-instant | list skeleton + sr-only status + `aria-busy` on section ✓ (ListStates.tsx:11-14); no 300ms delay; known text (tabs, search) also skeleton'd | Partial | row-only skeleton, delay |
| C36 | UXPM ux "Table Handling" | wide tables scroll in a wrapper | `overflow-auto` wrapper, page never scrolls sideways (V 1024) | Compliant | sticky first column (guide §6) |
| C37 | UXPM ux "Bulk Actions" | multi-select and bulk edit | invoices select + "N selected" bar with only Clear | Partial (S37-3 pass 2) | later |
| C38 | UXPM shadcn "Use Sheet for side panels" | Sheet for side content | PartyPanel uses Sheet ✓ | Compliant | none |
| C39 | UXPM shadcn "Maintain focus management" | let components manage focus | Radix default puts focus on Close, which the guide §9 overrides (first field) | Conflict K6 | guide wins |
| C40 | UXPM shadcn "Add TooltipProvider": app level, not per tooltip | one provider at app level | `Tooltip` wraps its own provider each time (tooltip.tsx:15-20) | Gap (owner S41 chose self-contained) | provider in `providers.tsx`; keep `Tip` |
| C41 | UXPM shadcn "Use Field for input structure", "Table structure", "Skeleton for loading" | Field+Label+Input; semantic table; skeleton | all ✓ (Field used; thead/tbody/scope=col; skeleton) | Compliant | none |
| C42 | A11Y-R (WCAG 2.1 AA list) 1.4.3 contrast | 4.5:1 text | tokens documented as passing (tokens.css comments); not remeasured | I | run contrast check on tile label colours |
| C43 | A11Y-R 2.4.3/2.4.7 focus order and visibility | logical order, visible indicator | panel: Close, Name, selects… (V DOM order); customer rows have row `tabIndex` plus link (2 stops); focus ring 2px or ring-3 | Partial | drop row tab stop |
| C44 | A11Y-R 2.1.1 keyboard | everything by keyboard | menu, tabs (arrow keys), switcher (V focus returns) ✓; sort header button ✓ | Compliant | none |
| C45 | A11Y-R 3.3.1/3.3.2 | error identification; labels/instructions | errors ✓; required not programmatic | Gap | D6 |
| C46 | A11Y-R 4.1.2 name, role, value | names for controls | tree: all nav links named; row menu buttons named; dialog named (V `aria-labelledby`); `Help` inert button named but does nothing | Mostly ok | D29 |
| C47 | A11Y-R Screen reader table | what SR hears | see section 3 | Gap | D6 |
| C48 | A11Y-R 2.5.5 touch 44px | 44x44 | not met anywhere | **Conflict K7**: AAA, owner ruled 2.2 AA (S19-1 6) | S19-1 wins |
| C49 | UXC CTAs | verb-first, specific ("Save changes", "Create account" not "Submit") | "Save", "Add", "Continue", "Retry", "Got it" | Weak | "Save customer", "Add balance", "Close" |
| C50 | UXC Confirmations | name the object; buttons are the action ("Delete files" / "Keep files") not OK/Cancel; say consequences | Delete: title names customer, "Delete customer"/"Cancel"; Discard: "Keep editing"/"Discard" ✓; Reverse explains ✓ | Mostly ok | Cancel to "Keep customer" |
| C51 | UXC Error messages | what + why + fix | lists: ✓ ("Your invoices are safe… try again"); setup shows raw server text (SetupGate.tsx) | Partial | fixed text |
| C52 | UXC Empty states | what + why + how to start | ✓ lists; Coming-soon page says nothing on what or when (V) | Partial | name the screen, link back |
| C53 | UXC Tooltips | concise, never obvious | S41 truncated-only tooltips ✓; Help button has no tooltip | Partial | D29 |
| C54 | DS audit: token coverage | count hard-coded colours, arbitrary spacing, custom fonts | colours 2 raw + 2 black scrims; arbitrary `[px]` 72; custom type sizes 45 `text-*` + 2 px | Gap | tokens for widths/z/motion |
| C55 | DS audit: component completeness | states, variants, docs | Button 4/7 states; Input has invalid, disabled, no read-only look; Dialog no animation; no docs for components (DESIGN.md has none per component) | Gap | write `components` doc after fixes |
| C56 | DS audit: naming consistency | one name per concept | `Pager` in invoices reused by customers; `StatusChip` x4; "Partly paid" vs "Partial" | Gap | one `StatusChip` |
| C57 | Guide §17 checklist: visual check at 1440 and 1024 | inspect in browser | done now (A3) | Complete for built screens (not setup) | none |

### Conflicts between sources (decided by authority order)
- K1 Heading weight: Unslop `SKILL.md` §5 wants 400/500 and "no 700 headings" vs tokens.css 700/600 and UI-17. **Tokens win** (guide §19.2 trial of 600 for H2/H3 stays open).
- K2 Scrollbars: `craft-floor.md` says theme scrollbars; `operate.md` lists "custom scrollbars" under reinventing standard affordances. Guide §4.1 sides with theming (thin, token colours, no custom widgets). **Guide wins.**
- K3 Display font: `operate.md` "one family is often right" vs UI-17 two families. **UI-17 wins** (owner).
- K4 Body size: `typeset.md` 16px floor vs tokens 14px dense. **Tokens win**; `operate.md` allows a dense role.
- K5 Required marker: UXPM accepts an asterisk or "(required)" vs guide §7 "in words, not colour alone". **Guide wins**; both fixable with one change (see D6).
- K6 Dialog first focus: UXPM shadcn "let components manage focus" vs guide §9 first field. **Guide wins.**
- K7 Touch/WCAG level: `design:accessibility-review` says WCAG 2.1 AA and 44px (2.5.5, which is AAA); S19-1 (6) says 2.2 AA; UXPM and `audit.md` use 24px (2.5.8). **S19-1 wins.**
- K8 Tooltip delay: guide §9 800ms vs shipped 300ms truncated-only (S41-3 owner). **S41-3 wins**; amend guide.
- K9 Provider: UXPM shadcn app-level `TooltipProvider` vs S41 self-contained `Tip`. **S41 wins on behaviour**; moving the provider is optional.
- K10 Toast policy: guide §10 silent success in place vs S19-1(1) Sonner for notifications; compatible.

---
## 3. Re-check of the "required star" claim (browser accessibility tree, new customer panel, 1440)
- DOM: `<label for=customer-name>Name<span aria-hidden="true">*</span></label>`; input has no `required`, no `aria-required` (V: `required=false`, `aria-required=null`; same for Classification select).
- `read_page` tree: `label "Name"`, `textbox "Name" type=text`; `combobox "Select…"` for Classification. No "required", no star anywhere in the names.
- A screen reader therefore announces "Name, edit text" and "Classification, combo box, Select…". It does not say required. After a failed submit it hears the error (`role=alert`) and focus goes to the first invalid field, so the person is not stuck, but they learn the rule only after failing. WCAG 3.3.2 (labels or instructions) and 1.3.1 are the criteria.
- Grade: **P1** on the guide's §17 scale (a WCAG AA failure, recoverable), not P0. The coordinator's P0 scale ("a11y") would make it P0; I list it as P1 and flag the scale difference.
- Fix: add `required` and `aria-required` to inputs when `required` prop is set and show "(required)" text or a "Required fields are marked with *" note; keep `noValidate` so the app's own messages stay.

---
## D. Per-screen gap list (from the standards)
Priority: P0 correctness/a11y/data-loss · P1 usability, fix before Phase 4 reuses the pattern · P2 polish · P3 later.

| # | Screen | Area | Current | Standard | Gap | Specific fix | Pri | Tag |
|---|---|---|---|---|---|---|---|---|
| D1 | All | Fonts | not bundled | guide §4.2, `typeset.md` Delivery | system fallback, ₹ glyph depends on PC | `@fontsource` Nunito Sans + Schibsted 700 (owner approves install) | P1 | V |
| D2 | All | Negative money | `-1,250.00` (format.ts:8) | S19-1(5) brackets | not built | `(1,250.00)` + tests | P1 | V |
| D3 | All | Dates | DD/MM/YYYY, text input on Opening, native date in setup | S19-1(10) DD/MM/YY; guide T/M | three behaviours | one `DateField`; owner confirms YY | P1 | V |
| D4 | Shared | Button | shadcn defaults, 8 hand-rolled copies | guide §8, `operate.md` states | danger, loading, press, `transition-all` | rewrite, replace copies | P1 | V |
| D5 | Shared | Input/Select/Textarea | r8, ring-3, `shadow-xs` | r12, 2px outline | drift | edit 3 files | P1 | V |
| D6 | Forms | Required | hidden star only | UXPM Required Indicators, guide §7, A11Y-R 3.3.2 | SR not told (section 3) | `required`/`aria-required` + visible text | P1 | V |
| D7 | Shared | Portal text | black 16px body, black labels (V at 1440) | `--text` 14px | colour/size drift | base `body` colour/size in app.css | P1 | V |
| D8 | Panels | First focus | Close button (V) | guide §9 first field | keyboard starts on × | `onOpenAutoFocus` | P1 | V |
| D9 | Panels | Footer | Save then Cancel, left (V) | secondary then primary right | order | reorder | P2 | V |
| D10 | Forms | Autocomplete | none on phone/email | UXPM Autofill | | add attributes | P2 | V |
| D11 | Lists | Sort | glyph text, one column | guide §6 | | `SortHeader` | P1 | V |
| D12 | Customers | Row | tab stop on row plus link | one stop | | drop `tabIndex` | P2 | V |
| D13 | Items list | Filters | two chip rows, both dark when selected (V) | quiet selected state, one primary | looks like two active buttons | tint selected, group labels | P2 | V |
| D14 | Item record | Section titles | legend renders 16/600 (V) not `text-h2` | consistent heading roles | `text-base` overrides | drop variant class or set intended size | P2 | V |
| D15 | Item form | Duplicate `TextField`, `gap-1.5` | | shared | divergence | merge | P1 | V |
| D16 | Item/Opening | Sticky header over top bar | V on Opening: top 0, covers search and lock when scrolled | S40-5 parked; UXPM Sticky Navigation | overlap | wait for owner; interim `top: var(--topbar-h)` | P1 | V |
| D17 | Opening | Header height | 129px sticky (V), 17% of 768 | layout `Density` | eats screen | un-stick; date row inline | P1 | V |
| D18 | Opening | Tables | rows 49/81 (V), 500 weight, no sticky head | guide §6 40px | third table style | share recipe | P1 | V |
| D19 | Opening | Date field | text DD/MM/YYYY | D3 | | `DateField` | P1 | V |
| D20 | Opening | Posted-money feedback | inline banner | guide §10 toast | can be missed | Sonner toast | P1 | I |
| D21 | Opening | Line rows | one at a time, "—" and × unlabeled in screenshot | guide §7 grid | MVP | Phase 4 | P3 | V |
| D22 | Invoices | Active tab | dark `bg-text` pill | tint + primary | reads as button | change | P2 | V |
| D23 | Invoices | Key columns | scroll away at 1024 (V), no sticky first column | guide §6 | lose row identity | sticky Date/Number column | P1 | V |
| D24 | Invoices | Tiles | all "—" with no reason when summary missing (V) | UXPM loading/error clarity; `clarify.md` | looks broken | "Summary not available" line + retry | P1 | V |
| D25 | Coming soon | Page | generic text for every slug (V) | UXC empty states | no name, no link | show screen name, "Back to Invoices" link | P2 | V |
| D26 | Invoices | Pager copy | "1–25 of 61" | no en dash | | "1 to 25 of 61" | P3 | V |
| D27 | Invoices | Cancelled balance | `—` | blank | guide §6 | blank | P2 | V |
| D28 | Invoices | "Partly paid" | | "Partial" | vocabulary | align | P2 | V |
| D29 | Shell | Help | inert, no tooltip | A11Y-R 4.1.2, UXC Tooltips | silent dead button | `Tip` "Coming soon" | P1 | V |
| D30 | Shell | Search | long placeholder, bare tooltip div | Unslop Copy "Search" | | shorten, use `Tip` | P2 | V |
| D31 | Shell | Skip link, focus to H1 | none | guide §16 | | add | P1 | V |
| D32 | Idle sign-out | Unsaved work | lost (comment IdleSignOut.tsx) | guide §7 never lose typed work | **data loss** | keep drafts or hold sign-out while dirty | P0 | V |
| D33 | Session | Reload | signs out (S6-2) | same | typed panel lost | `beforeunload` guard on dirty forms | P1 | I |
| D34 | Sign-in | Confirm mismatch | on submit | validate on blur | | check | P2 | I |
| D35 | Setup | Select styling | own class | shared | | use `Select` | P2 | V |
| D36 | Setup | Raw server text | | UXC errors | | map | P2 | V |
| D37 | All | Toaster | default | tokens | | configure | P2 | V |
| D38 | All | z-index, motion tokens, `scroll-padding` | undefined / 0 hits | guide §4.6-4.7, UXPM Focus Not Obscured | | add | P2 | V |
| D39 | All | `lang` | `en` | `en-IN` | | index.html | P3 | V |
| D40 | All | Duplicated components | 5 sets (A2) | DS audit | Phase 4 copies | extract | P1 | V |
| D41 | Sidebar | Height | 956px content, scroll, Collapse off screen at 900 (V) | craft-floor Spacing/overflow | footer hidden | pin footer; remove tag from "Purchase orders" row or shorten | P1 | V |
| D42 | Tooltip | Provider per tooltip | 4 refs | UXPM shadcn | | optional move | P3 | V |
| D43 | All | Browser theming | none | craft-floor, guide §4.1 | | base layer | P3 | V |
| D44 | Setup wizard | Not seen in browser | | | unverified at 1440/1024 | next worker with a fresh DB | P2 | I |
| D45 | Panels | Width | 720 at 1024 = 70% | guide §9 drawer 360-480 (S40-6 silent) | list hidden | owner picks 480-560 | P2 | V |
| D46 | All | Visual pass on suppliers states | only empty seen | | | add a supplier in a test DB | P3 | I |

---
## E. Row counts
A1 = 17, A2 = 10, A3 = 9, B = 17, C = 57 rows + 10 conflicts, D = 46.
