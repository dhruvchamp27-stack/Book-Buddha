# UI review A: built screens vs QBO and the design skills (8 Dec 2026)

Review only. **Nothing has been changed.** Every fix below is a recommendation for Dhruv to accept, change or refuse.
File paths are under `book-buddha/web/src/` unless shown in full. Sizes: S = under half a day, M = about a day, L = several days.

---

## 0. Summary for Dhruv

1. **Verdict:** the built screens are sound and ahead of QBO in several places (one Opening balances page, lighter forms, clear empty and error states). They are not yet a clean base to copy into Phase 4. There are 76 gaps: **2 at P0, 22 at P1, 30 at P2, 22 at P3**.
2. **Gap 1 (P0, data loss, KNOWN — logged in code as a "pass 2" limit):** the 60-minute idle sign-out throws away anything typed and not saved (A1). Guide section 7 says never lose typed work.
3. **Gap 2 (P0, accessibility):** a screen reader is not told that Name is required. Only a hidden star marks it (SC1). Recoverable, but a WCAG 2.2 AA failure.
4. **Gap 3 (P1, your rulings not built):** negatives show `-1,250.00`, not `(1,250.00)`; dates show DD/MM/YYYY, not DD/MM/YY; fonts are not bundled (KNOWN: "fonts timing" is already an open item in HOT) (SC2, SC3, SC4).
5. **Gap 4 (P1, Phase 4 would copy it):** 8 hand-made primary buttons, 2 text fields, 4 status chips, 4 search boxes, 5 list-state sets; inputs are 8px round, not 12 (SC5, SC6, SC8).
6. **Gap 5 (P1, shell):** the open menu is 956px tall, so at 900px high the Collapse button is off screen; Help does nothing and says nothing; no skip link (N1, N2, N3).
7. **Keep:** single Opening balances page with live Opening Balance Equity line and reversals; GSTIN search; All-businesses switcher; skeleton, empty and error states on every list; truncated-only tooltips; no glow, gradient or emoji (section 5).
8. **Evidence labels:** VERIFIED (read in our code), VERIFIED-LIVE (measured in the running app, 1440 and 1024 wide), VERIFIED-NOTES (QBO live notes of 28 Nov), DOC (Intuit help pages, mostly seen as search summaries), INFERRED (reasoned, not seen). No label has been upgraded.
9. **No live QBO this session:** a reCAPTCHA blocked the test drive and was not bypassed. All QBO claims are NOTES, DOC or INFERRED.
10. **Facts checked by the orchestrator:** S19-1 rules brackets and DD/MM/YY (real gaps); phone widths are out of scope (S19-1 (7)); pinned headers over the top bar wait on the parked S40-5; the customer/supplier side panel, menu under 1024, floating business switcher, own tooltips, 140px rupee box, "Saved." on item edit and the top-bar background typo are already fixed and are not listed as gaps.
11. **Priority scale:** P0 wrong figures, accessibility failure or data loss. P1 fix before Phase 4 copies the pattern. P2 polish. P3 later.
12. **Your decisions:** 13 are listed in section 7, each with a recommendation. The first three: idle sign-out, fonts, date format.

---

## 1. Inventory of developed phases and screens

Source: R1 sections A1 to A3. Status here means "built and in the app". Live checks were at 1440x900 and 1024x768 in the running app.

| Phase | Screen / component | Route | Status | States present | Notes |
|---|---|---|---|---|---|
| 1 | Sign-in, first password, recovery | `AuthGate.tsx` wraps all routes | Built | checking, login, setup, recover, locked, field error, busy | Two columns at lg with an empty right panel; form `max-w-xs`. [VERIFIED] Sign-in seen live, narrow only. [VERIFIED-LIVE] |
| 1 | App shell | `app/AppShell.tsx` | Built | n/a | Rail under 1280 unless user opens it; menu button and sheet under 1024. [VERIFIED-LIVE at 1000px] |
| 1 | Sidebar | `app/Sidebar.tsx` | Built | active, hover, focus, greyed "Coming soon" rows | 240 open / 60 rail. Open menu content 956px tall; "Purchase orders" cut to "Purch...". [VERIFIED-LIVE] |
| 1 | Top bar | `app/TopBar.tsx` | Built | today chip ok / error | Search (Ctrl K, "Coming soon"), Help (inert), Lock, avatar; 61px tall. [VERIFIED-LIVE] |
| 1 | Business switcher | `app/BusinessSwitcher.tsx` | Built | loading, failed, selected | Focus returns to trigger. [VERIFIED-LIVE] |
| 1 | Today chip | `TopBar.tsx:99-117` | Built | ok, error | "31/10/2025 · FY 2025-26". [VERIFIED] |
| 1 | Idle sign-out | `app/IdleSignOut.tsx` | Built | warning dialog | Warn at 59 min, out at 60. [VERIFIED] |
| 1 | Setup gate | `app/SetupGate.tsx` | Built | loading text, error + Try again | Shows raw server text on error. [VERIFIED] |
| 2 | Setup wizard (5 steps) | `screens/setup/SetupWizard.tsx` | Built, **not seen live** | per-step error, busy, loading text | `max-w-md` column. Company already exists, so not reachable. [VERIFIED] |
| 3 | Customers list | `/customers` | Built | skeleton, first-time empty, no match, error + retry, action error, delete dialog | 1440 fits (rows 40). At 1024 table 860 > 735, scrolls inside card. [VERIFIED-LIVE] |
| 3 | Customer panel | `/customers/new`, `/customers/:id/edit` | Built | loading, not found, load fail, field errors, duplicate warning, discard dialog, inactive banner | Sheet 720 wide at both widths; first focus is Close. [VERIFIED-LIVE] |
| 3 | Suppliers list + panel | `/suppliers...` | Built | same, no delete | Sample data has no suppliers: only the empty state was seen. [VERIFIED-LIVE] |
| 3 | Items list | `/items` | Built | skeleton, empty, no match, error | Two chip rows plus "Low stock only". 1440 fits; 1024 table 980 > 735. [VERIFIED-LIVE] |
| 3 | Item record | `/items/new`, `/items/:id` | Built | loading, not found, load fail, duplicates, toast "Saved." | Grid 2fr/1fr, no sideways scroll at 1440 or 1024. [VERIFIED-LIVE] |
| 3 | Opening balances (4 tabs) | `/opening-balances` | Built | skeleton, load error, pick-business, banner, reverse dialog | Page header 129px and sticky; tables 1087 wide. [VERIFIED-LIVE] |
| 0 | Invoice list (pilot) | `/invoices` | Built (pilot) | skeleton, first-time empty, no match, error | 4 tiles, 6 tabs, 25 per page, totals row. At 1024 Date and Number scroll away. [VERIFIED-LIVE] |
| - | "This screen comes next" | `ui/ComingSoon.tsx`, `soon/:slug` | Placeholder | n/a | Same text for every slug. [VERIFIED-LIVE] |
| - | Legacy | `/legacy` | Not audited | - | Listed only. [VERIFIED] |

**Shared pieces (R1 A2):** Button, Input, Textarea, Select, Label, Field, Dialog, Sheet, Tooltip and `Tip`, AmountBox, Separator, 22 inline icons. [VERIFIED] Tests exist only for Sheet and AmountBox among these. [VERIFIED] Duplicates counted: `TextField` x2, search box x4, hand-made primary button in 8 files, list states x5, status chip x4, row menu x4. [VERIFIED]

---

## 2. QBO comparison and gaps

One row per real gap, grouped by screen. IDs (N, A, W, C, S, I, O, V, X, SC) are used in sections 6 and 7. Where a gap applies to several screens it appears once, under Shared components, and the screen cell names the others.
QBO column: NOTES = VERIFIED-NOTES (28 Nov live notes). "No QBO evidence" means QBO was not inspected for that point. Short labels only, no copied text.

| Phase/Module | Screen | Evaluation Area | Current Implementation | QBO Benchmark | Applicable Skill/Standard | Identified Gap | Recommended Solution | Priority |
|---|---|---|---|---|---|---|---|---|
| **Shell & navigation** | | | | | | | | |
| N1 Phase 1 / Shell | Sidebar | Fit and overflow | Open menu 956px tall; at 900 and 768 high the menu scrolls and Collapse (bottom 940) is off screen; "Purchase orders" label cut to "Purch..." by its tag. [VERIFIED-LIVE] | Fixed 74px icon rail with hover flyouts, no overflow noted. [VERIFIED-NOTES] | Impeccable craft-floor (overflow at every breakpoint); guide s5 | Footer actions unreachable on short screens; label cut | `app/Sidebar.tsx`: pin the footer (Collapse, Opening balances, Settings) outside the scrolling list; remove the inline "Coming soon" tag from the row and show it in the tooltip | P1 |
| N2 Phase 1 / Shell | Top bar | Help button | Button does nothing and has no tooltip. [VERIFIED] | Help icon opens contextual help. [VERIFIED-NOTES] icon; contextual articles [DOC] | A11Y 4.1.2; UX copy (tooltips) | Silent dead control | `app/TopBar.tsx`: wrap in `Tip` "Help is coming soon" and set `aria-disabled`; or hide until built | P1 |
| N3 Phase 1 / Shell | App shell | Bypass blocks | No skip link; focus does not move to the page heading after navigation. [VERIFIED] | Home page has no `<h1>`. [VERIFIED-NOTES] | Guide s16; WCAG 2.4.1 | Keyboard user tabs through 14 nav links on every page | `app/AppShell.tsx`: add "Skip to main content" link; `app/router.tsx`: on route change focus the page `<h1>` (tabindex -1). `<main>` landmark already exists, so this is P1 not P0 | P1 |
| N4 Phase 1 / Shell | App shell + Opening, Item record | Focus hidden by sticky bars | No `scroll-padding` anywhere (0 hits); two stacked sticky bars (61 + 129px). [VERIFIED] A focused field being hidden was not tested. [INFERRED] | No QBO evidence | WCAG 2.2 AA 2.4.11; UI UX Pro Max "Focus Not Obscured" | Tabbing can leave a field under a pinned bar | `app.css` base: `html { scroll-padding-top: var(--sticky-stack) }`; define the token with the bar heights | P1 |
| N5 Phase 1 / Shell | Top bar | Search box copy | Long placeholder "Search customers, items, invoices, reports..."; tooltip is a bare div (`TopBar.tsx:84-90`). [VERIFIED-LIVE] | Search focus shows suggestions. [VERIFIED-NOTES] | Unslop copy ("Search"); S41 tooltip rule | Wordy, not using shared `Tip` | Placeholder "Search"; use `Tip` for the Ctrl K hint | P2 |
| N6 Phase 1 / Shell | Top bar | Create launcher | Only per-screen "New" buttons. [VERIFIED] | Global create menu grouped by who the task is about, arrow-key navigable. [VERIFIED-NOTES] | UI-BUILD-GUIDE s18 (inspiration) | No single place to start Invoice, Customer, Supplier, Item | `app/TopBar.tsx`: one-column "+ New" menu (verbs first), arrow keys. A proposal file already exists in `context/design/` (not read for this review) | P2 |
| N7 Phase 1 / Shell | All | z-index and motion tokens | `--m-*` and z-index tokens undefined. [VERIFIED] | No QBO evidence | Guide s4.6, s4.7 | Raw numbers and durations in components | `app.css`: add z tokens (sticky head 10, sidebar 20, popover 100, page bar 200, dialog 400, toast 500, tooltip 600) and `--m-*` durations | P2 |
| N8 Phase 1 / Shell | Top bar | User menu | "Signed in" and Lock are two separate icons. [VERIFIED-LIVE] | Avatar menu holds profile and sign-out. [INFERRED] | Unslop (one pattern per job) | Two controls for one idea | One avatar menu: Lock, Sign out, Settings | P3 |
| N9 Phase 1 / Shell | Top bar | Search behaviour | Search is "Coming soon". [VERIFIED-LIVE] | Recent items shown on focus. [VERIFIED-NOTES] | O11.2 (client-side search) | No jump-to yet | Build later: recents and jump-to on focus; reject natural-language chips | P3 |
| N10 Phase 1 / Shell | All | Page language | `lang="en"`. [VERIFIED] | No QBO evidence | Guide s16 (`en-IN`) | Wrong locale hint | `index.html`: `lang="en-IN"` | P3 |
| **Sign-in** | | | | | | | | |
| A1 Phase 1 / Auth | Idle sign-out (all forms) | Never lose typed work | 60-minute idle sign-out discards unsaved work (code comment in `IdleSignOut.tsx`). [VERIFIED] | Dirty-form leave guard and a draft-restore banner. [VERIFIED-NOTES] | Guide s7; Impeccable harden | **Data loss** on a long phone call or lunch | `app/IdleSignOut.tsx`: add a "dirty forms" registry (React context); while any form is dirty do not sign out, keep the warning on screen. See decision 1 | **P0** |
| A2 Phase 1 / Auth | Reload (all forms) | Typed work on reload | Reload signs the user out (S6-2), so a typed panel is lost. [INFERRED] | Leave-page guard on dirty forms. [VERIFIED-NOTES] | Guide s7 | Silent loss on F5 | Add a `beforeunload` guard in `PartyPanel`, `ItemFormPage`, Opening tabs while dirty | P1 |
| A3 Phase 1 / Auth | Sign-in, first password | Validation timing | Confirm-password mismatch shown on submit. [INFERRED] | No QBO evidence | Guide s7 (validate on blur) | Late feedback | `AuthGate.tsx`: check match on blur of confirm field | P2 |
| A4 Phase 1 / Auth | Sign-in | Layout | Right-hand panel empty at lg (`AuthGate.tsx:70-77`). [VERIFIED] | No QBO evidence | Guide s5 (no lost space) | Half the screen unused | Single centred card, or add one line of product purpose | P3 |
| **Setup wizard** | | | | | | | | |
| W1 Phase 2 / Setup | Wizard | Not checked live | Not reachable with an existing company. [INFERRED] | No QBO evidence of onboarding | Guide s17 (check at 1440 and 1024) | Unknown at both widths | Test on a fresh database copy before Phase 4 | P2 |
| W2 Phase 2 / Setup | Setup gate | Error text | Shows raw server text (`app/SetupGate.tsx`). [VERIFIED] | No QBO evidence | UX copy (what, why, fix) | Technical message to a non-engineer | Fixed sentence: "Setup could not load. Your data is safe." + Try again; log the code | P2 |
| W3 Phase 2 / Setup | Wizard | Select styling | Own `SELECT_CLASS` (`SetupWizard.tsx:19-20`). [VERIFIED] | No QBO evidence | Guide s7; design-system audit | Third select look | Use shared `ui/select.tsx` | P2 |
| W4 Phase 2 / Setup | Home after setup | "What is left" list | None. [INFERRED] | Guided start with a to-do list. [DOC] | UI UX Pro Max (time to first value) | New user sees an empty app | Short dismissible checklist on Home: add customer, item, opening balances | P3 |
| **Customers** | | | | | | | | |
| C1 Phase 3 / Customers | Customers list | Money at a glance | No balance column or totals strip. [VERIFIED] Spec leaves "Balance owed" open (O12.1). | Money bar above table; Open balance column. [VERIFIED-NOTES] | Guide s14 (stat tile = label, figure, context) | Cannot see who owes money | `CustomerTable.tsx`: "Balance owed" column on by default, right-aligned, Indian grouping, brackets for credit; one-line strip "Total owed / Overdue". Needs decision 10 | P2 |
| C2 Phase 3 / Customers, Suppliers | Lists | Keyboard stops | Row has `tabIndex` and a name link = two stops per row. [VERIFIED-LIVE] | Resize and row controls keyboard-operable. [VERIFIED-NOTES] | A11Y 2.4.3 | Extra tab stop per row | `CustomerTable.tsx`, `SupplierTable.tsx`: drop row `tabIndex`; keep link | P2 |
| C3 Phase 3 / Customers, Suppliers | Side panel | Width | 720px = 70% of 1024; list barely visible. [VERIFIED-LIVE] | 752px panel, page still visible at 1440. [VERIFIED-NOTES] | Guide s9 (drawer 360 to 480); S40-6 silent on width | Panel hides context at 1024 | Decision 6: 560px at 1024, 720 at 1440 and up; `ui/sheet.tsx` width token | P2 |
| C4 Phase 3 / Customers | Row action | Next best step | Row menu only. [VERIFIED] | Receive payment if owed, Create invoice if not. [VERIFIED-NOTES] | UI-BUILD-GUIDE s18 | Extra clicks | Later: ghost button "New invoice" / "Receive payment" (needs payments) | P3 |
| C5 Phase 3 / Customers, Suppliers | Side panel | Footer order | Save left of Cancel (`PanelParts.tsx:104-112`). [VERIFIED-LIVE] | One right-aligned Save. [VERIFIED-NOTES] | Guide s9 (secondary, then primary, right) | Primary in the wrong place | Reorder: Cancel, then Save, right-aligned | P2 |
| C6 Phase 3 / Customers, Suppliers | Side panel | Input hints | Phone is `type=text`; no `autocomplete`/`inputmode` on phone and email. [VERIFIED-LIVE] | No QBO evidence | Guide s7; UI UX Pro Max "Autofill" | Mobile-style hints missing | `PanelParts.tsx`: `type=tel autoComplete=tel`, `type=email autoComplete=email` | P2 |
| C7 Phase 3 / Customers, Suppliers | Side panel | Error summary | Focus goes to the first invalid field only (`CustomerFormPage.tsx:143-145`). [VERIFIED] | No QBO evidence | Guide s7 (summary when several errors); UI UX Pro Max "Focusable Error Summary" | Several errors, no overview | Summary `role=alert tabindex=-1` at top of panel body when 2+ errors | P2 |
| **Suppliers** | | | | | | | | |
| S1 Phase 3 / Suppliers | List | Other states unseen | Sample data has no suppliers; only the empty state seen. [VERIFIED-LIVE] | Vendors never inspected. [INFERRED] shape mirrors customers | Guide s17 | Populated, no-match, error not checked | Add one supplier in a test database and walk all states | P3 |
| S2 Phase 3 / Suppliers | Row action | Link to bills | None yet. [VERIFIED] | Vendors not inspected; likely a pay/bill action. [INFERRED] | UI-BUILD-GUIDE s18 | Later gap | When bills exist: "Record bill" action; consider an "also a customer" link | P3 |
| **Items** | | | | | | | | |
| I1 Phase 3 / Items | Items list | Filter look | Two chip rows; both show dark pills when selected (Active, All items). [VERIFIED-LIVE] | No QBO evidence | Guide s6 (selected = tint); Impeccable audit | Looks like two active buttons | `ItemListPage.tsx`: selected = `--primary-tint` + primary text; add small group labels "Status" and "Stock" | P2 |
| I2 Phase 3 / Items | Items list | Low-stock count | "Low stock only" tick box, no count. [VERIFIED] | Low stock and Out of stock counts above list, with a See all link. [DOC] | UXC (surface what matters) | Cannot see how many | `StockSummary.tsx` or list header: chip "Low stock (n)" that sets the filter; data comes from the low-stock report [VERIFIED per R2 grep] | P2 |
| I3 Phase 3 / Items | Item record | Section titles | Legend renders 16/600 because `text-base` beats `text-h2`. [VERIFIED-LIVE] | No QBO evidence | Guide s4.2 | Heading roles drift | `ItemFormPage.tsx`: remove the `text-base` class on legends | P2 |
| I4 Phase 3 / Items | Item record | Pinned header over top bar | Header covers search and Lock when scrolled. [VERIFIED-LIVE on Opening; Item record checked by the orchestrator] | No QBO evidence | UI UX Pro Max "Sticky Navigation" | Overlap. **Waits on S40-5** | Do nothing until S40-5; interim `top: var(--topbar-h)` | P1 |
| I5 Phase 3 / Items | Items list | Reorder to order | No purchase orders yet. [VERIFIED] | Batch Reorder makes one PO. [DOC] | UI-BUILD-GUIDE s18 | Later | When POs exist: "Create purchase order" for low stock | P3 |
| **Opening balances** | | | | | | | | |
| O1 Phase 3 / Opening | Opening balances | Pinned header over top bar | On scroll, header at top 0 sits over the top bar (both z-20), hiding search and Lock. [VERIFIED-LIVE] | No QBO evidence | UI UX Pro Max "Sticky Navigation"; parked **S40-5** | Overlap. **Waits on S40-5** | Interim `top: var(--topbar-h)` in `OpeningBalancesPage.tsx`; final fix follows the S40-5 ruling | P1 |
| O2 Phase 3 / Opening | Opening balances | Header size | Header 129px = 17% of 768 high. [VERIFIED-LIVE] | No QBO evidence | Impeccable layout (density) | Eats the working area | Un-stick the header; put the date row inline | P1 |
| O3 Phase 3 / Opening | 4 tabs | Table style | Rows 49 and 81 high, 500 weight, no sticky head; not the list recipe. [VERIFIED-LIVE] | Sticky header and 46.9px rows on lists. [VERIFIED-NOTES] | Guide s6; Unslop (same height) | Third table look | `fields.tsx` `TH`/`TD`: use the shared table recipe (40px, 400/600, sticky head) | P1 |
| O4 Phase 3 / Opening | Posting | Feedback after posting | Inline banner only. [INFERRED] | Toasts not observed. [VERIFIED-NOTES] | Guide s10 (toast for anything that posted money) | Can be missed | `writer.tsx`: Sonner toast "Opening balance recorded" plus the banner | P1 |
| O5 Phase 3 / Opening | Line rows | Control names | Dash and cross controls looked unlabelled in a screenshot; the tree was not read. [INFERRED] | No QBO evidence | A11Y 4.1.2 | Possible unnamed buttons | Check `aria-label` on each row control; add where missing | P2 |
| O6 Phase 3 / Opening | Line rows | Entry style | One line at a time. [VERIFIED-LIVE] | No QBO evidence | Guide s7 (line grid) | MVP only | Phase 4 line-item grid | P3 |
| O7 Phase 3 / Opening | Accounts tab | Plain-English line | Live Opening Balance Equity line exists. [VERIFIED] | Posted automatically, reviewed later. [DOC] | UXC | Needs one "what this means" sentence | Add one line under the preview | P3 |
| O8 Phase 3 / Opening | Customers, Suppliers tabs | Ageing and date lock | Party amounts are one balance. [VERIFIED] | Guidance prefers open invoices or bills; earlier dates blocked. [DOC] | Accounting design (Dhruv) | Ageing may need invoice-level opening | Dhruv to check against the ageing report; optional lock before opening date | P3 |
| **Invoice list (pilot)** | | | | | | | | |
| V1 Phase 0 / Invoices | Money tiles | Empty summary | All four tiles show a dash with no reason when the summary is not served. [VERIFIED-LIVE] | Bands show amounts. [VERIFIED-NOTES] | Impeccable clarify; guide s14 | Looks broken | `MoneyTiles.tsx`: line "Summary not available" plus Try again | P1 |
| V2 Phase 0 / Invoices (also Customers, Items) | Table | Sticky first column | At 1024 Date and Number scroll away; same in other lists. [VERIFIED-LIVE] | Sticky header, total row and pager. [VERIFIED-NOTES] | Guide s6 | Row identity lost | `InvoiceTable.tsx`, `CustomerTable.tsx`, `ItemTable.tsx`: sticky first column in the shared table recipe | P1 |
| V3 Phase 0 / Invoices | Status tabs | Active look | Active tab is a dark `bg-text` pill. [VERIFIED] | Dropdown of statuses. [VERIFIED-NOTES] | Guide s5 (tint, not solid) | Reads as a button | `StatusTabs.tsx`: tint + primary text + underline | P2 |
| V4 Phase 0 / Invoices | Row actions | "Comes next" dialog | Every action opens a modal that says nothing is built. [VERIFIED] | No QBO evidence | Impeccable craft-floor (no modal for a non-task) | Interrupts for no task | `ComesNextDialog.tsx`: replace with a toast, or disable the item with a tooltip | P2 |
| V5 Phase 0 / Invoices | Cancelled row | Balance cell | Shows a dash. [VERIFIED] | No QBO evidence | Guide s6 (blank; blank vs dash is open) | Mismatch with guide | `InvoiceTable.tsx`: blank. See decision 8 | P2 |
| V6 Phase 0 / Invoices | Status chip | Wording | "Partly paid". [VERIFIED] | "Partially paid" with amount due. [VERIFIED-NOTES] | Guide s6 (Partial) | Vocabulary drift | `StatusChip.tsx`: "Partial" | P2 |
| V7 Phase 0 / Invoices | List | Date range | No date filter. [VERIFIED] | Default last 3 months. [VERIFIED-NOTES] | UI-BUILD-GUIDE s18 | Long unbounded list | Date range filter defaulting to the current financial year | P2 |
| V8 Phase 0 / Invoices | Status chip | Relative detail | Chip only. [VERIFIED] | "Overdue 5 days" detail. [VERIFIED-NOTES] | UXC | Meaning needs a calculation | Chip plus short text, using the app "Today" | P3 |
| V9 Phase 0 / Invoices | Table | Sticky total and pager | Total and pager scroll. [INFERRED] | Sticky total row and pager. [VERIFIED-NOTES] | Guide s6 | Totals not always visible | Sticky `<tfoot>` and pager | P3 |
| V10 Phase 0 / Invoices | Pager | Copy | "1-25 of 61" with an en dash. [VERIFIED] | "1-58 of 58" style. [VERIFIED-NOTES] | Guide s15 (no en dash) | Style rule | "1 to 25 of 61" | P3 |
| V11 Phase 0 / Invoices | Bulk bar and menu | Actions | Selected bar only has Clear. [VERIFIED] | Batch menu and a longer overflow menu. [VERIFIED-NOTES] | S37-3 pass 2 | Planned | Add Print, Mark paid, Duplicate, View activity; never Delete | P3 |
| **Coming-soon pages** | | | | | | | | |
| X1 Phase - / Coming soon | `ui/ComingSoon.tsx` | Empty state | Same title and text for every slug; no name, no link back. [VERIFIED-LIVE] | No QBO evidence | UXC empty states | Cannot tell which screen | Read the slug, show the screen name, add "Back to Invoices" | P2 |
| **Shared components** | | | | | | | | |
| SC1 Phases 1 to 3 / Shared | All forms (Customers, Suppliers, Items, Opening, Setup) | Required fields | `<label>Name<span aria-hidden>*</span></label>`; input has no `required` or `aria-required`; a screen reader hears "Name, edit text". [VERIFIED-LIVE] R1 graded this P1; under the stated scale it is P0. | Single required field, clearly marked. [VERIFIED-NOTES] | Guide s7 (Required in words); WCAG 3.3.2 / 1.3.1; UI UX Pro Max "Required Indicators" | Rule learned only after failing | `ui/field.tsx`, `ui/label.tsx`, `ui/input.tsx`: set `required` + `aria-required`, show "(required)" text or one "* marks required fields" note; keep `noValidate` | **P0** |
| SC2 Phases 1 to 3 / Shared | All money | Negative amounts | `-1,250.00` (`lib/format.ts:8`). [VERIFIED] | Leading minus. [VERIFIED-NOTES] (we reject) | **S19-1 (5)**: brackets | Ruling not built | `format.ts`: `(1,250.00)`; word "Credit" on statements; update tests | P1 |
| SC3 Phases 1 to 3 / Shared | Opening, Setup, Today chip, lists | Dates | DD/MM/YYYY; text input on Opening, native date input in Setup. [VERIFIED] | MM/DD/YYYY. [VERIFIED-NOTES] | **S19-1 (10)**: DD/MM/YY; guide s7 (T = today, M = month start) | Three behaviours, one ruling | One `DateField` (`ui/date-field.tsx`) with DD/MM/YY entry and T/M. See decision 3 | P1 |
| SC4 Phases 1 to 3 / Shared | App | Fonts | No `@font-face`; `document.fonts` empty; falls back to system fonts. [VERIFIED-LIVE] | Avenir family. [VERIFIED-NOTES] | Guide s4.2 (bundle both faces, Latin and Latin-Extended); Impeccable typeset | Rupee sign and widths depend on the PC | Bundle Nunito Sans and Schibsted Grotesk 700 with `font-display: swap`. Needs install approval (decision 2) | P1 |
| SC5 Phases 1 to 3 / Shared | Button | States and copies | 6 shadcn variants; no loading or press; `transition-all` (`button.tsx:7`); 8 files hand-make `bg-primary px-ds-4`. [VERIFIED] | Primary = solid green split button. [VERIFIED-NOTES] | Guide s8; Impeccable operate (states); Unslop (no `transition-all`) | Phase 4 would copy 8 versions | Rewrite `ui/button.tsx`: Danger = white with red border, `loading` prop, press 90ms, named transitions; replace the 8 copies | P1 |
| SC6 Phases 1 to 3 / Shared | Input, Select, Textarea | Radius, focus, shadow | Radius 8 (guide 12); focus ring-3 at 50%; `shadow-xs`; two focus styles. [VERIFIED-LIVE] | Green outline on first field. [VERIFIED-NOTES] | Guide s4.4, s7 (2px outline, 1px offset) | Drift from owner rulings | `ui/input.tsx`, `select.tsx`, `textarea.tsx`: `rounded-[var(--radius-field)]` 12, 2px primary outline offset 1, drop `shadow-xs`; one focus class for everything | P1 |
| SC7 Phases 1 to 3 / Shared | Portals (dialogs, sheets, menus) | Base text | Portal text inherits browser black 16px (`rgb(0,0,0)`). [VERIFIED-LIVE] | No QBO evidence | Guide s4.1 (`--text`, 14px) | Colour and size drift | `app.css`: set `body` colour and size to tokens | P1 |
| SC8 Phases 1 to 3 / Shared | Duplicated pieces | Reuse | `TextField` x2, search x4, status chip x4, list states x5, row menu x4. [VERIFIED] | No QBO evidence | Impeccable audit (integrity); design-system audit | Phase 4 copies them | Extract one each into `components/` before Phase 4 | P1 |
| SC9 Phases 1 to 3 / Shared | Customers, Items, Invoices | Sort header | Text glyphs `▲▼` (`CustomerTable.tsx:113`, `ItemTable.tsx:113`); back arrow `‹` (`ItemFormPage.tsx:366`). [VERIFIED] | Header sort. [VERIFIED-NOTES] | Guide s6, s13 (no Unicode glyphs); Impeccable Refuse | Glyphs, no `aria-sort` check | Shared `SortHeader` using `ui/icons.tsx`; `aria-sort`; icon for back | P1 |
| SC10 Phases 1 to 3 / Shared | Sheet, Dialog | First focus | Focus lands on Close, not the first field. [VERIFIED-LIVE] | First field auto-focused with outline. [VERIFIED-NOTES] | Guide s9 (first field); conflict K6 | Keyboard starts on x | `ui/sheet.tsx`, `ui/dialog.tsx`: `onOpenAutoFocus` to first field | P1 |
| SC11 Phases 1 to 3 / Shared | Colours | Contrast | Tokens documented as passing; not re-measured. [INFERRED] | Weak grey focus ring on dashboard pills. [VERIFIED-NOTES] | WCAG 1.4.3 / 1.4.11 | Unknown | Run a contrast check on token pairs, especially muted text and tile labels | P1 |
| SC12 Phases 1 to 3 / Shared | Labels | Label style | Labels black 14/500, not 12/600 muted. [VERIFIED-LIVE] | No QBO evidence | Guide s7 | Drift | `ui/label.tsx`: caption token, muted | P2 |
| SC13 Phases 1 to 3 / Shared | Tables | Row height | Rows 40 in lists. [VERIFIED-LIVE] | 46.9 and 50px. [VERIFIED-NOTES] | **S19-1 (4)**: 36; guide s6: 40 | Ruling and guide disagree; built matches the guide | Decision 5 | P2 |
| SC14 Phases 1 to 3 / Shared | Dialog, Sheet, Idle, Comes-next | Scrim | `bg-black/40` x2 and `bg-[rgba(31,42,36,0.4)]` x2; no token. [VERIFIED] | No QBO evidence | Guide s9 (40% ink scrim); Impeccable audit | Two different scrims | Add `--scrim` token; use in all four | P2 |
| SC15 Phases 1 to 3 / Shared | Dialog, Sheet | Motion | No enter or exit animation. [INFERRED] | Open instantly. [VERIFIED-NOTES] | Guide s12; S19-1 (2) | Guide wants fade and 0.98 scale | Plain CSS, 220ms, `--ease-out`, reduced-motion safe (QBO does not animate, guide wins) | P2 |
| SC16 Phases 1 to 3 / Shared | Toaster | Theme | Default Sonner, one use (`ItemFormPage.tsx:292`). [VERIFIED] | Toasts not observed. [VERIFIED-NOTES] | Guide s10 | Unthemed | `providers.tsx`: bottom right, tokens, `role=status`, error toasts stay | P2 |
| SC17 Phases 1 to 3 / Shared | Typography | Bypasses | `text-sm/base/lg/xl/2xl` x45, `font-medium` (500) x11, `text-[18px]`, `text-[13px]`. [VERIFIED] | No QBO evidence | Guide s4.2 (400/600/700 only) | Fourth weight and raw sizes | Replace with `text-body`, `text-caption`; remove `font-medium` | P2 |
| SC18 Phases 1 to 3 / Shared | Lists | Loading | Skeleton plus sr-only status ok; no 300ms delay; tabs and search also skeleton'd. [VERIFIED] | Blank page with rotating dots. [VERIFIED-NOTES] | Guide s11 | Flash on fast loads | `ListStates.tsx`: show skeleton after 300ms; skeleton rows only | P2 |
| SC19 Phases 1 to 3 / Shared | Lists | Table settings | 25 per page fixed; no column choice. [VERIFIED] | Column and page-size settings, saved. [VERIFIED-NOTES] | Guide s6 | Not built | Phase 4: Columns panel, 25/50/100, Reset columns | P3 |
| SC20 Phases 1 to 3 / Shared | App | Browser surfaces | No `::selection`, caret or scrollbar theme. [VERIFIED] | No QBO evidence | Guide s4.1; conflict K2 | Default blue selection | `app.css` base layer | P3 |
| SC21 Phases 1 to 3 / Shared | Copy | Button words | "Save", "Add", "Got it"; Delete dialog says "Cancel"; toast "Saved." has a period. [VERIFIED] | No QBO evidence | Guide s8, s15; UXC | Generic words | "Save customer", "Add balance", "Keep customer"; "Saved" | P3 |
| SC22 Phases 1 to 3 / Shared | Tooltip | Provider | One provider per tooltip (4 refs). [VERIFIED] | No QBO evidence | UI UX Pro Max (app-level); conflict K9 | Optional | Leave; owner chose self-contained in S41 | P3 |
| SC23 Phases 1 to 3 / Shared | Spacing | Raw values | 72 arbitrary `[Npx]`; `gap-1.5` in `ItemFormPage.tsx:142,198`. [VERIFIED] | No QBO evidence | Guide s4.3 | Off-scale values | Replace those that are not structural widths | P3 |
| SC24 Phases 1 to 3 / Shared | Button, Input, Dialog, Tooltip | Tests | No tests for these primitives. [VERIFIED] | No QBO evidence | Guide s17 | Regressions unseen | Add small render tests alongside SC5 and SC6 | P3 |

---

## 3. Design-system comparison

"Ours" = `UI-BUILD-GUIDE.md` section 4 unless a ruling is named. QBO values are VERIFIED-NOTES (28 Nov), none re-measured this session.

| Element | Book Buddha as built | Our standard (guide / ruling) | QBO (labelled) | Gap | Recommendation |
|---|---|---|---|---|---|
| Typography | H1 24/32 700 Schibsted [VERIFIED-LIVE]; body by token 14; fonts not bundled [VERIFIED-LIVE]; 45 raw `text-*`, 11 `font-medium` [VERIFIED] | Display 32, H1 24, body 14/20, caption 12/16 600; 400/600/700 only; two families (UI-17) | Avenir family; body 14, table 13, header 12 [VERIFIED-NOTES] | Fonts, 500 weight, raw sizes (SC4, SC17) | Bundle fonts; replace raw classes. Keep 14px body (K4) |
| Colours | Tokens equal guide 4.1 [VERIFIED]; two scrims, not tokens [VERIFIED]; portal text black [VERIFIED-LIVE] | Cream `#F5F7F2`, paper white, green `#1F6B45`, lotus never a button | Canvas `#F4F5F8`, green primary, blue links [VERIFIED-NOTES] | `--scrim`, body colour (SC7, SC14) | Add token; set base body colour. Contrast re-check (SC11) |
| Spacing | `p-ds-*` widely; 72 arbitrary px; `gap-1.5` [VERIFIED]; page padding 16/24/32 [VERIFIED] | 4/8/12/16/24/32 scale; page 24 top, 32 sides | Cell padding 6 to 8; rail 74 [VERIFIED-NOTES] | Minor drift (SC23) | Replace non-structural values |
| Radius | Inputs and selects 8 [VERIFIED-LIVE]; dialog `rounded-lg`; chips pill | Inputs 12 (owner 18 Nov); buttons and containers 8 today, 12 open (guide 19.3) | Popover and modal 8; pill on dashboard button [VERIFIED-NOTES] | Inputs under rule (SC6) | Fix inputs to 12; decide 19.3 (decision 7) |
| Elevation | `shadow-xs` on inputs; one `0 0 0 1px` ring on a tile (`MoneyTiles.tsx:76`); popover md [VERIFIED] | sm/md/lg only; ghost and disabled none | Popover `0 4px 16px rgba(0,0,0,.2)` [VERIFIED-NOTES] | `shadow-xs` and ring off scale | Remove; use sm/md/lg |
| Buttons | 6 shadcn variants; 8 hand-made copies; no loading, press; `transition-all` [VERIFIED] | Primary, Secondary, Ghost, Danger; 36px; loading and press states | Solid green split button, outline secondary [VERIFIED-NOTES] | SC5 | One Button; split only with a clear default |
| Forms and inputs | h-36, 1px strong border [VERIFIED-LIVE]; ring-3 at 50%; star only for required; no autocomplete [VERIFIED-LIVE] | 36 high, 12 radius, 2px outline; label above 12/600; Required in words | Display name only required; green outline on focus [VERIFIED-NOTES] | SC1, SC6, SC12, C6 | See rows |
| Tables | Lists: head sunken caption, rows 40, hairlines [VERIFIED-LIVE]; Opening: rows 49 and 81, weight 500, no sticky head [VERIFIED-LIVE]; totals only on invoices | 40 default, 32 compact (guide 6); S19-1 says 36; sticky head and first column; blank empty cell | 46.9 and 50px rows, 13px; sticky head, total, pager [VERIFIED-NOTES] | O3, V2, SC13 | One table recipe; decide 36 vs 40 |
| Cards | Paper recipe (hairline + md) [VERIFIED] | Border or shadow, not both stacked; no nested cards | White cards on grey canvas [VERIFIED-NOTES] | None found | Keep |
| Chips | Pill with dot; 4 copies; "Partly paid" [VERIFIED] | 12/16 600; Draft, Issued, Partial, Paid, Cancelled | Text status with relative detail [VERIFIED-NOTES] | SC8, V6 | One `StatusChip`; "Partial" |
| Navigation | 240/60; rows 36, gap 2; active tint plus primary 600; `aria-current` [VERIFIED-LIVE] | Same (guide 5) | 74px two-layer rail, flyouts [VERIFIED-NOTES] | Overflow at 900 high (N1) | Pin footer. Keep single grouped menu |
| Dialogs and sheets | Radix; sheet 720, left sheet 240; first focus on Close; no animation [VERIFIED-LIVE] [INFERRED for animation] | Dialog 480 to 640; drawer 360 to 480; first field; 220ms | Panel 752; modal radius 8; open instantly [VERIFIED-NOTES] | C3, SC10, SC15 | Width decision; first-field focus |
| Toasts | Default Sonner, one use [VERIFIED] | Bottom right, 360 to 400, tokens, error stays | Not observed [VERIFIED-NOTES] | SC16 | Theme once |
| Icons | 22 inline 1.5 stroke icons; Unicode `▲ ▼ ‹` [VERIFIED] | One line set, 16 in controls, 20 in nav; Lucide (S19-1 9); no glyphs | Rail icon plus micro-label [VERIFIED-NOTES] | SC9 | Replace glyphs with icons |
| Focus | Two styles: 2px outline and ring-3 at 50% [VERIFIED] | 2px primary outline, 1px offset, 3:1 | Faint grey ring about 1.3:1 on some pills [VERIFIED-NOTES] | Unify; measure (SC6, SC11) | One focus class |

---

## 4. Skills compliance and gap analysis

Source: R1 section C (57 rows, shortened to those that need a decision or action; the rest are "compliant" and appear in section 5). C numbers refer to R1.

| Skill | Relevant Standard | Existing Implementation | Compliance/Gaps | Recommended Solution |
|---|---|---|---|---|
| Impeccable craft-floor (C1) | Theme selection, caret, scrollbars, focus, tabular numerals | None in `app.css`; tabular figures mostly present [VERIFIED] | Gap | SC20 |
| Impeccable craft-floor (C2) | Fix what overflows at every breakpoint | Sidebar 956px; "Purch..." cut [VERIFIED-LIVE] | Gap | N1 |
| Impeccable craft-floor (C3) | hover, disabled, loading, error, empty, focus | Lists have all; Button lacks loading; tiles show a dash [VERIFIED] | Partial | SC5, V1 |
| Impeccable craft-floor (C4) | No Unicode glyphs as icons | `▲▼`, `‹` [VERIFIED] | Gap | SC9 |
| Impeccable craft-floor (C5) | No modal for a non-task | Confirmations are fine; comes-next modal is not [VERIFIED] | Pilot gap | V4 |
| Impeccable operate (C6, C10) | One family often right; 16px floor | Two families (UI-17); 14px dense by token [VERIFIED] | Compliant in practice | Keep (K3, K4) |
| Impeccable operate (C7) | Every component has all states | Button 4 of 7; 8 hand-made copies [VERIFIED] | Gap | SC5 |
| Impeccable operate (C8, C9) | Portals; 150 to 250ms, state only | Radix portals; 150ms width, pulse only [VERIFIED] | Compliant | Keep |
| Impeccable layout (C11) | Sticky elements must not hide things | Opening header covers top bar [VERIFIED-LIVE] | Gap, waits on S40-5 | O1, N4 |
| Impeccable harden (C12) | Truncate with `min-w-0` | `Tip whenTruncated` used widely [VERIFIED] | Mostly ok | Fix N1 |
| Impeccable clarify (C13) | Persistent labels; consistent required; errors announced | Labels and errors ok; required hidden [VERIFIED-LIVE] | Gap | SC1 |
| Impeccable audit (C15) | 24x24 targets or spacing exception | Checkbox 16, sort 46x16 pass by spacing [VERIFIED-LIVE] | **Compliant** (earlier gap withdrawn) | None |
| Impeccable audit (C16, C17) | Tokens; no drift | 2 raw rgba + `bg-black/40` x2; 5 duplicate sets [VERIFIED] | Gap | SC14, SC8 |
| Unslop signs (C18, C19, C23) | No glow, gradient, blob; sentence case; no hype pills | None found [VERIFIED-LIVE] | Compliant | Keep |
| Unslop signs (C20, C21, C24) | Same rows, no `transition-all` | Opening rows 49 and 81; `transition-all` in Button [VERIFIED-LIVE] | Gap | O3, SC5 |
| Unslop signs (C22) | "Search" not a long line; no trailing period | Long placeholder; "Saved." [VERIFIED-LIVE] | Minor | N5, SC21 |
| Unslop SKILL (C25, C26) | Nav rows 32 to 36; weights 400/500/600 | Rows 36; tokens 400/600/700 [VERIFIED-LIVE] | Nav compliant; weight conflict K1 | Tokens win |
| UI UX Pro Max ux (C27, C28) | Required indicator; focusable error summary | Star, no summary [VERIFIED-LIVE] | Gap | SC1, C7 |
| UI UX Pro Max ux (C29, C31) | Error under input with `aria-describedby`; visible current page | Both present [VERIFIED] | Compliant | Keep |
| UI UX Pro Max ux (C30) | `autocomplete`, `inputmode` | Money only [VERIFIED-LIVE] | Gap | C6 |
| UI UX Pro Max ux (C32, C33) | Sticky bars must not hide focus | Page header covers top bar; no `scroll-padding` [VERIFIED-LIVE] | Gap | N4, O1 |
| UI UX Pro Max ux (C35, C36, C37) | Skeleton with `aria-busy`; tables scroll in a wrapper; bulk actions | Skeleton ok, no delay; wrapper ok; bulk bar partial [VERIFIED] | Partial | SC18, V11 |
| UI UX Pro Max shadcn (C38, C41) | Sheet for side content; Field, semantic table, skeleton | All used [VERIFIED] | Compliant | Keep |
| UI UX Pro Max shadcn (C40) | App-level `TooltipProvider` | One per tooltip [VERIFIED] | Gap, owner chose self-contained | SC22 |
| Accessibility review (C42) | Contrast 4.5:1 | Not re-measured [INFERRED] | Unknown | SC11 |
| Accessibility review (C43) | Logical focus order | Close first; row has two stops [VERIFIED-LIVE] | Partial | SC10, C2 |
| Accessibility review (C44, C46) | Keyboard; names, roles | Menu, tabs, switcher ok; Help inert [VERIFIED-LIVE] | Mostly compliant | N2 |
| Accessibility review (C45, C47) | Error identification; instructions | Errors ok; required not announced [VERIFIED-LIVE] | Gap | SC1 |
| UX copy (C49, C50, C51, C52, C53) | Verb-first buttons; confirm names the object; errors say the fix; empty states; tooltips | Generic "Save"; Delete uses "Cancel"; raw server text; coming-soon generic; Help no tooltip [VERIFIED] | Weak or partial | SC21, W2, X1, N2 |
| Design-system audit (C54, C55, C56) | Token coverage, completeness, naming | 72 arbitrary px; 45 raw sizes; Button 4 of 7 states; "Partly paid" vs "Partial" [VERIFIED] | Gap | SC17, SC23, SC5, V6 |
| UI-BUILD-GUIDE s17 (C57) | Check at 1440 and 1024 | Done for built screens except Setup [VERIFIED-LIVE] | Complete | W1 |

### Conflicts between sources (K1 to K10)

Authority order (guide s0): owner's words > owner rulings and DESIGN.md/PRODUCT.md > live tokens > guide > skills.

| # | Disagreement | Which rule wins and why |
|---|---|---|
| K1 | Unslop wants 400/500 and no 700 headings; tokens use 700 and 600 (UI-17) | **Tokens win**: owner rulings and tokens outrank skills. The 600 trial for H2/H3 (guide 19.2) stays open |
| K2 | Impeccable craft-floor says theme scrollbars; Impeccable operate calls custom scrollbars reinvention | **Guide wins**: guide 4.1 themes thin scrollbars with token colours, no custom widgets |
| K3 | Impeccable operate: one family often right; UI-17 allows two | **UI-17 wins** (owner) |
| K4 | Impeccable typeset: 16px body floor; tokens use 14px | **Tokens win**; operate allows a dense role, S19-1 compact tables |
| K5 | UI UX Pro Max accepts an asterisk; guide s7 wants "Required" in words | **Guide wins**; one change satisfies both (SC1) |
| K6 | UI UX Pro Max shadcn: let component manage focus; guide s9: first field | **Guide wins** (SC10) |
| K7 | Accessibility review: WCAG 2.1 AA and 44px (that is AAA); S19-1 (6): WCAG 2.2 AA; audit.md: 24px | **S19-1 wins**; 24px with spacing exception. 44px is for Phase-2 tablet only |
| K8 | Guide s9: tooltip delay 800ms; shipped 300ms truncated-only (S41-3) | **S41-3 wins** (owner). Amend the guide (decision 13) |
| K9 | UI UX Pro Max: app-level tooltip provider; S41 self-contained `Tip` | **S41 wins on behaviour**; moving the provider is optional (SC22) |
| K10 | Guide s10: silent success in place; S19-1 (1): Sonner for notifications | **Compatible**: toast only for money posted or not visible in place |

Added by this review (not in R1): **K11** S19-1 (4) says table rows 36; guide s6 and the built lists use 40. S19-1 outranks the guide, so the owner's 36 would win, but the sidebar rows (36) and input height (36) were built to match, and 40 may have been a later choice. Dhruv decides (decision 5). [VERIFIED by reading decisions.md lines 587 and guide s6]

---

## 5. Where we are ahead of QBO or already compliant (keep)

QBO items are VERIFIED-NOTES or DOC; ours are as labelled.

| Keep | Why | Evidence |
|---|---|---|
| One Opening balances page, 4 tabs, live Opening Balance Equity line, reversal instead of edit | QBO spreads opening entry across account, contact and item forms and warns on edit | Ours [VERIFIED]; QBO [DOC] |
| Customer form: far fewer fields than the roughly 30 in QBO; one scroll, no section jump bar | Lighter for a non-accountant | Ours [VERIFIED]; QBO [VERIFIED-NOTES] |
| Search across GSTIN, number, phone, email | QBO list search is a name box | Ours [VERIFIED]; QBO [VERIFIED-NOTES] |
| All-businesses switcher with focus returning to trigger | QBO has one company per window | Ours [VERIFIED-LIVE]; QBO [VERIFIED-NOTES] |
| Status tabs with counts and search on invoices | QBO has a dropdown and no search on that page | Ours [VERIFIED]; QBO [VERIFIED-NOTES] |
| Skeleton, empty (first-time vs no-match) and error with retry on every list | QBO shows a blank page with rotating dots | Ours [VERIFIED]; QBO [VERIFIED-NOTES] |
| No glows, gradients, emoji, hype pills, blocking coach-marks, ads | Unslop signs clean | [VERIFIED-LIVE] |
| 36px nav rows, tinted active item with `aria-current`, rail labels via `aria-label` on all 14 links | Meets guide s5 and UI UX Pro Max "Active State" | [VERIFIED-LIVE] |
| Touch targets pass WCAG 2.5.8 by spacing | R1 withdrew its earlier gap | [VERIFIED-LIVE] |
| Error text under the field with `aria-describedby` and `aria-invalid`; `role=alert` | Meets guide s7 | [VERIFIED] |
| Truncated-only tooltips (`Tip whenTruncated`), 140px rupee box, tidy-on-blur amounts | Fixed this session; stay | [VERIFIED] |
| Discard, Reverse, Delete dialogs name the object; Keep editing / Discard buttons | Matches guide s9 | [VERIFIED] |
| Sidebar width animation only, `motion-reduce` honoured | Guide s12 | [VERIFIED] |
| Wide tables scroll inside their own box; page never scrolls sideways | Guide s6 | [VERIFIED-LIVE] |
| Duplicate warn-but-allow on customers and items | Guide s7 | [VERIFIED] |
| Negative stock blocked; stock enters only by bill, opening stock or adjustment | Safer than QBO, which allows negative stock | Ours [VERIFIED]; QBO [DOC] |

---

## 6. Priority-wise improvement roadmap

Paths under `book-buddha/web/src/`. S = under half a day, M = about a day, L = several days.

### P0 (2)

| ID | Item | Size | Files |
|---|---|---|---|
| A1 | Do not sign out while any form has unsaved work | M | `app/IdleSignOut.tsx`, new dirty-forms context, `screens/customers/PanelParts.tsx`, `ItemFormPage.tsx`, Opening tabs |
| SC1 | Required fields announced and shown in words | S | `components/ui/field.tsx`, `label.tsx`, `input.tsx` |

### P1 (22)

| ID | Item | Size | Files |
|---|---|---|---|
| N1 | Pin sidebar footer; drop inline tag on "Purchase orders" | S | `app/Sidebar.tsx` |
| N2 | Help button: tooltip and disabled state | S | `app/TopBar.tsx` |
| N3 | Skip link and focus to page heading | S | `app/AppShell.tsx`, `app/router.tsx` |
| N4 | `scroll-padding-top` for sticky bars | S | `app.css` |
| A2 | `beforeunload` guard on dirty forms | S | `PartyPanel`, `ItemFormPage.tsx`, Opening tabs |
| I4 | Item record pinned header over top bar (waits on S40-5) | S | `screens/items/ItemFormPage.tsx` |
| O1 | Opening pinned header over top bar (waits on S40-5) | S | `screens/opening/OpeningBalancesPage.tsx` |
| O2 | Un-stick the 129px header | S | `OpeningBalancesPage.tsx` |
| O3 | Opening tables use the shared table recipe | M | `screens/opening/fields.tsx`, tab files |
| O4 | Toast after posting opening balances | S | `screens/opening/writer.tsx` |
| V1 | Tiles explain why they show a dash | S | `screens/invoices/MoneyTiles.tsx` |
| V2 | Sticky first column in the shared table | M | `InvoiceTable.tsx`, `CustomerTable.tsx`, `ItemTable.tsx` |
| SC2 | Brackets for negatives | S | `lib/format.ts` and tests |
| SC3 | One `DateField` with DD/MM/YY, T and M | M | new `components/ui/date-field.tsx`, Opening, Setup |
| SC4 | Bundle fonts (needs install approval) | S | `package.json`, `app.css` |
| SC5 | Rewrite Button; replace 8 hand-made copies | M | `components/ui/button.tsx` and 8 screen files |
| SC6 | Input, Select, Textarea: radius 12, one focus style | S | `components/ui/input.tsx`, `select.tsx`, `textarea.tsx` |
| SC7 | Base body colour and size for portals | S | `app.css` |
| SC8 | Extract duplicates (field, search, chip, list states, row menu) | L | `components/`, all list screens |
| SC9 | Shared `SortHeader` with icons and `aria-sort` | S | `CustomerTable.tsx`, `ItemTable.tsx`, `ui/icons.tsx` |
| SC10 | First focus on first field in Sheet and Dialog | S | `components/ui/sheet.tsx`, `dialog.tsx` |
| SC11 | Contrast check on token pairs | S | `ui/tokens.css` (report only) |

### P2 (30)

| ID | Item | Size | Files |
|---|---|---|---|
| N5 | Shorter search placeholder; use `Tip` | S | `app/TopBar.tsx` |
| N6 | "+ New" menu in top bar | M | `app/TopBar.tsx` |
| N7 | z-index and motion tokens | S | `app.css` |
| A3 | Confirm-password check on blur | S | `AuthGate.tsx` |
| W1 | Check setup wizard at 1440 and 1024 | S | `screens/setup/*` (test only) |
| W2 | Fixed text for setup errors | S | `app/SetupGate.tsx` |
| W3 | Wizard uses shared Select | S | `SetupWizard.tsx` |
| C1 | Balance owed column and totals strip | M | `screens/customers/CustomerTable.tsx` |
| C2 | Drop row `tabIndex` | S | `CustomerTable.tsx`, `SupplierTable.tsx` |
| C3 | Panel width at 1024 | S | `components/ui/sheet.tsx` |
| C5 | Panel footer order | S | `PanelParts.tsx:104-112` |
| C6 | `autocomplete` and `inputmode` on phone, email | S | `PanelParts.tsx` |
| C7 | Error summary in panels | M | `PanelParts.tsx`, form pages |
| I1 | Quiet selected state for item filters | S | `screens/items/ItemListPage.tsx` |
| I2 | Low-stock count chip | S | `items/StockSummary.tsx` |
| I3 | Item record legend size | S | `ItemFormPage.tsx` |
| O5 | Check names of row controls | S | `screens/opening/*` |
| V3 | Active tab as tint and underline | S | `invoices/StatusTabs.tsx` |
| V4 | Replace "comes next" modal | S | `invoices/ComesNextDialog.tsx` |
| V5 | Blank balance on cancelled rows | S | `InvoiceTable.tsx` |
| V6 | "Partial" instead of "Partly paid" | S | `StatusChip.tsx` |
| V7 | Date range filter, default financial year | M | `InvoiceListPage.tsx` |
| X1 | Coming-soon page names the screen | S | `components/ui/ComingSoon.tsx` |
| SC12 | Label caption style | S | `ui/label.tsx` |
| SC13 | Decide 36 or 40 row height, then apply | S | `app.css` table tokens |
| SC14 | `--scrim` token | S | `dialog.tsx`, `sheet.tsx`, `IdleSignOut.tsx`, `ComesNextDialog.tsx` |
| SC15 | Dialog and sheet enter/exit motion | S | `dialog.tsx`, `sheet.tsx` |
| SC16 | Theme the toaster | S | `app/providers.tsx` |
| SC17 | Remove raw type sizes and 500 weight | M | 7+ files (grep `font-medium`, `text-sm`) |
| SC18 | Skeleton delay and row-only skeleton | S | `invoices/ListStates.tsx` |

### P3 (22)

| ID | Item | Size | Files |
|---|---|---|---|
| N8 | One user menu | S | `app/TopBar.tsx` |
| N9 | Search recents and jump-to | L | `app/TopBar.tsx`, new search |
| N10 | `lang="en-IN"` | S | `index.html` |
| A4 | Fill or remove the empty right panel | S | `AuthGate.tsx` |
| W4 | Setup checklist on Home | M | Home screen |
| C4 | Context-sensitive row button | M | `CustomerTable.tsx` |
| S1 | Walk all supplier states | S | test data |
| S2 | "Record bill" action | M | `screens/suppliers/*` |
| I5 | "Create purchase order" from low stock | M | later |
| O6 | Line-item grid | L | Phase 4 |
| O7 | "What this means" line under the OBE preview | S | `AccountsTab.tsx` |
| O8 | Opening party amounts as invoices; lock before opening date | L | accounting design first |
| V8 | Relative status detail | S | `StatusChip.tsx` |
| V9 | Sticky total row and pager | S | `InvoiceTable.tsx` |
| V10 | Pager copy | S | `Pager` |
| V11 | Bulk and overflow actions | M | `RowMenu.tsx` |
| SC19 | Column settings, page size, Reset columns | L | shared table |
| SC20 | Theme selection, caret, scrollbar | S | `app.css` |
| SC21 | Button words and "Saved" | S | various |
| SC22 | App-level tooltip provider | S | `tooltip.tsx`, `providers.tsx` |
| SC23 | Replace off-scale spacing values | M | many |
| SC24 | Tests for primitives | M | `components/ui/*.test.tsx` |

### Suggested order of fix batches

| Batch | Contains | When |
|---|---|---|
| 1. Safety | A1, A2, SC1 | First, before anything else |
| 2. Foundations | SC4 (after install approval), SC7, SC6, SC5, SC14, SC12, N7 | Before Phase 4 |
| 3. Your rulings | SC2 (brackets), SC3 (dates; decision 3 first) | Before Phase 4 |
| 4. Shell | N1, N2, N3, N4, N5 | Before Phase 4 |
| 5. Table kit | SC9, V2, O3, SC13 (decision 5 first), SC18, SC8 (chip, list states, row menu) | Before Phase 4 |
| 6. Panels and dialogs | SC10, C5, C6, C7, C2, SC15 | Before Phase 4 |
| 7. Pilot polish | V1, V3 to V7, X1, O4, O5, I1 to I3 | Before Phase 4 |
| 8. Wait for S40-5 | O1, O2, I4 | After Dhruv rules |
| 9. With Phase 4 shared components | SC19, N6, C1, C4, V9 to V11, O6, I2, W4 | During Phase 4 |
| 10. Later | all P3 not listed above | After Phase 4 |

---

## 7. Decisions Dhruv needs to make

| # | Decision | Options | Recommendation |
|---|---|---|---|
| 1 | Idle sign-out vs typed work (A1, A2) | A: skip sign-out while a form is dirty. B: save drafts locally and restore. C: leave as is | **A**, with a "you have unsaved work" line in the warning. B is bigger and can wait. Risk: PC left open with a dirty form; acceptable for one office PC |
| 2 | Bundle fonts (SC4): approve installing two font packages (@fontsource Nunito Sans and Schibsted Grotesk 700) | Yes / use system fonts | **Yes**: offline PC, the rupee sign must render the same everywhere. Needs your approval before any install (hard rule 2) |
| 3 | Date format (SC3): S19-1 says DD/MM/YY; app shows DD/MM/YYYY | A: DD/MM/YY entry and display. B: accept 2 or 4 digits when typing, show DD/MM/YYYY on documents and lists | **A** unless you meant YY for typing only; a two-digit year on a GST invoice is unusual. Please confirm what you meant |
| 4 | Which screens drop the top bar (S40-5, parked) | Opening balances, Item record, other full pages | Answer first, then O1, O2, I4 become small |
| 5 | Table row height (SC13, K11): S19-1 says 36; guide and built lists use 40 | 36 / 40 default with 32 compact | **40** with 32 compact as the guide says, only if you accept that the S19-1 line was a starting value; otherwise 36 |
| 6 | Side panel width (C3) | 720 / 560 at 1024 / 480 | **560 at 1024, 720 at 1440+** |
| 7 | Control and container radius (guide 19.3) | 8 today / 12 for all | **12 for buttons**, 12 for cards and dialogs; one radius reads calmer |
| 8 | Empty cell: blank or dash (V5, guide 6) | Blank / dash | **Blank**; cancelled balance blank |
| 9 | Toast after posting money (O4) | Toast plus banner / banner only | **Toast plus banner** |
| 10 | Customers: "Balance owed" column and totals strip (C1, O12.1) | On by default / off | **On by default**; answers "who owes me" in one glance |
| 11 | "+ New" menu in the top bar (N6) | Build now / with Phase 4 / not at all | **With Phase 4**; one column, verbs first |
| 12 | Heading weight 600 vs 700 (K1, guide 19.2) | 700 / 600 for H2, H3 | **Keep 700 until a 600 trial on the invoice list is seen** |
| 13 | Tooltip delay (K8): guide says 800ms, shipped 300ms truncated-only | Amend guide / change app | **Amend the guide** to match S41-3 |

---

## 8. Evidence notes

**Verified live in the running app** (R1, own browser tab, 1440x900 and 1024x768, plus 1000 for the menu button): invoices, customers with new/edit panel, suppliers (empty) with new panel, items list and record, Opening balances (4 tabs, business Books), rail menu, menu-button sheet, business switcher, one coming-soon page. Values came from computed styles, DOM and accessibility tree, not from scaled screenshots. No data was saved or changed; storage keys and business were restored.

**Verified in code only** (file and line): `format.ts`, `button.tsx`, `input.tsx`, `dialog.tsx`, `sheet.tsx`, `IdleSignOut.tsx`, `ComesNextDialog.tsx`, `TopBar.tsx`, `AuthGate.tsx`, `SetupWizard.tsx`, `SetupGate.tsx`, sort glyphs. Where R1 wrote "V" without saying live, this review writes [VERIFIED]; where R1 named a browser measure, this review writes [VERIFIED-LIVE].

**Checked by the orchestrator (not re-checked here):** the S19-1 gaps on negatives and dates; phone widths out of scope; S40-5 covering the pinned headers (and the Item record header); the list of items already fixed this session.

**QBO evidence:**
- **VERIFIED-NOTES:** the 28 Nov live notes in `context/design/qbo-review/` (customers, sales and invoices, shell, foundations). Measured values come from there and were not re-measured.
- **DOC:** Intuit help pages for items, low stock, opening balances, customer onboarding. Only the reorder-point page was read in full; the rest are search summaries.
- **INFERRED:** QBO vendor screens and user menu.
- **No live QBO this session.** The test drive redirected to a reCAPTCHA. It was not bypassed. Nothing in QBO was opened, measured or created.

**Could not be inspected:** setup wizard at either width (company exists); suppliers with data and their loading, error and no-match states; QBO vendors, Products and services, onboarding and opening-balance screens (never opened live, even on 28 Nov); the rail at 1024 on its own (the open menu was measured); focus being hidden under sticky bars (only the overlap was measured); colour contrast (not re-measured); the Item record pinned header (taken from the orchestrator's check).

**Limits of the sources:** `impeccable detect` was not run (needs a launcher run). `UI-1` to `UI-17` are not in `decisions.md`; the guide is the only text for them. Codebase search by outline returned nothing, so R1 used reads and grep. R2 did not read the full UI-BUILD-GUIDE or `11-shell-and-dashboard.md`. R1 withdrew: 16px checkboxes as a WCAG failure, 16px input text (phone only), and "44px from UI UX Pro Max".

**Counts:** gap rows 76 (P0 2, P1 22, P2 30, P3 22); section 3 has 15 rows; section 4 has 31 rows plus 10 conflicts and one added (K11).

---

## 9. Research files and visual references (added by the orchestrator)

- **Research behind this review:** `plan/research (8 Dec 2026)/R1-inventory-and-skills.md` (our code and app, skills audit) and `R2-qbo-built-screens.md` (QBO benchmark).
- **QBO screenshots (live test drive, 28 Nov):** `context/design/qbo-review/screenshots/` (folders 04-money-in, 05-customers, 06-banking-and-reconciliation, 07-reports-and-exports) with notes in `context/design/qbo-review/*.md`.
- **Our planned screens:** `context/design/frontend-report/` (one file per module) and `context/design/frontend-report/reference-screens/`.
- **Our app as built:** five screenshots sent in chat on 8 Dec (S41) — customer panel at 1536 and 640, ☰ menu at 640, business switcher in the 1024 rail, money-box error.

**Other design skills (so every installed skill is accounted for):**

| Skill | Status for this review |
|---|---|
| dataviz | Not applicable yet: no charts are built (invoice tiles are figures, not charts). Applies from the Phase 11 dashboard and Phase 9 reports. |
| premium-motion-frontend | Not applied: cinematic motion conflicts with UI-BUILD-GUIDE §12 (calm, short motion for an accounting tool). |
| design:design-critique | Covered by Impeccable `critique`/`audit` rows in section 4; not run as a separate pass. |
| design:design-handoff, design:user-research, design:research-synthesis | Not applicable to a code review. |
| Taste, Hallmark, Cube Motion | Named in UI-BUILD-GUIDE §2 but **not installed** in `.claude/skills/` on this PC; their rules were taken from the guide's summary only. |
