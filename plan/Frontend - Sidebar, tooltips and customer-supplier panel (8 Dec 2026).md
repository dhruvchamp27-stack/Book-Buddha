# Frontend — Sidebar, tooltips, customer/supplier panel, money boxes (8 Dec 2026)

Short design + build plan for the redesign agreed in session 40 (S40-6 and the four points in HOT).
Branch `Prototype`. Frontend files only (`book-buddha/web/**`). **No installs** — Radix (tooltip, dialog, popover)
is already in `radix-ui`. Baseline gates today: root tsc 0 · web tsc 0 · web tests **247 / 17 files**.

Lines marked **(my call)** are choices I made inside what you agreed. Say if you want any changed.

---

## 1. Sidebar and the business switcher

| What | How it will work |
|---|---|
| Switcher list "floats" wrongly | Today the list is drawn inside the scrolling menu, so it gets cut off (worst in the slim icon rail). It moves into a proper pop-over drawn above the page (Radix Popover). Arrow keys, Enter and Esc work as they do now. |
| Window under 1024px | The menu hides completely. A **☰ button** at the left of the top bar opens the full menu over the page with a dimmed background. It closes when you pick a screen, press Esc, click the dimmed area, or the page changes. |
| 1024–1279px | Unchanged: starts as the slim icon rail; you can expand it. |
| 1280px and wider | Unchanged: full menu; you can collapse it. Your choice is remembered. |
| Greyed "not built yet" items | Shown in the full menu (greyed, as today). **Hidden in the slim rail** (your S40 OK — they are noise as bare icons). |

## 2. Tooltips

- One tooltip style for the whole app (dark chip, small text, short delay), replacing the browser's plain `title` pop-up.
- The real count is **20 in 9 files**, not 53 (most of the 53 were section headings that only *look* like tooltips in the code).
- Where they appear: rail icons (tooltip to the right), the business switcher, top-bar search and date chip,
  "coming soon" items, and long names cut off with "…" in the customer, supplier, item and invoice tables.
- Icon-only buttons keep their screen-reader labels.

## 3. Customer and supplier — right-hand side panel (S40-6)

**Shape.** "New customer" / "Edit" opens a panel ~720px wide from the right, over the list (list stays behind, dimmed).
Under 768px wide it takes the full width. The web address still changes (`/customers/new`, `/customers/:id/edit`),
so back/forward and links keep working.
- **Header (fixed):** title + × close.
- **Footer (fixed):** Save · Cancel. Any duplicate warning ("A customer like this already exists…") and save
  errors appear **in the footer, just above the buttons**, so they are always in view. **(my call)**
- **Closing:** × or Esc closes at once if nothing was typed; if something was typed, a small "Discard changes?"
  confirm. Clicking the dimmed list does **not** close it (no lost typing by a stray click). **(my call)**

**Fields — sized to what goes in them, not all full width:**

| Row | Fields |
|---|---|
| 1 | Name (full width) |
| 2 | Classification · Numbering category (Customer No. when editing) — one row |
| 3 | Email · Phone — one row |
| 4 | `+ Add second phone` · `+ Add website` — small links; shown already open if the record has them |
| 5 | GSTIN (short box, 15 characters, capitals) with the **state shown beside it from the first 2 digits**, e.g. "24 → Gujarat". Display only, never blocks saving. |
| 6 | Bill to address |
| 7 | ☑ **Ship to same as Bill to** (ticked by default). Untick to show the Ship to box. On edit it starts ticked when Ship to is empty or equal to Bill to. Saving while ticked copies Bill to into Ship to. **(my call)** |
| 8 | `+ Add internal note` — opens the notes box; shown already open if there is a note |

Supplier panel gets the same treatment with its own fields.

## 4. Money boxes

- One shared rupee box used everywhere: **₹ inside on the left, figures right-aligned, tidied when you leave it**
  (10.5 → 10.50). Already like this on Opening balances; the **item form's price/cost boxes switch to it**.
- **Compact:** 140px wide by default (fits ₹ 99,99,999.00), instead of 180px.
- **Error text fix:** the error no longer squeezes into the box width (today it wraps into 5–6 lines). Shorter
  wording too: "Enter rupees, like 150 or 150.50." **(my call — wording checked with the UX-copy skill)**
- Small polish folded in: a "Saved" message after editing an item (today there is none). **(my reading of the
  S39 note "no Saved on item edit" — tell me if you meant the opposite)**

---

## Build — who does what (workers, files never overlap)

| Step | Worker | Files it may change | Done when |
|---|---|---|---|
| 0 | Sonnet | new `web/src/components/ui/tooltip.tsx` (carries its own provider, so tests need no change) and `web/src/components/ui/sheet.tsx` (side panel on Radix Dialog, left or right) | both tscs 0; web tests 247 still green |
| A (parallel) | Sonnet — shell | `app/AppShell.tsx`, `Sidebar.tsx`, `TopBar.tsx`, `BusinessSwitcher.tsx`, `ui/ComingSoon.tsx`, `app/AppShell.test.tsx` | tscs 0; tests green, incl. new ones for ☰ drawer, pop-over switcher, rail hiding greyed items |
| B (parallel) | Sonnet — panel | `app/router.tsx`, `screens/customers/*`, `screens/suppliers/*` | tscs 0; tests green, incl. panel open/close/discard, ship-to tick, GSTIN state hint |
| C (parallel) | Sonnet — money + rest | new `components/ui/amount-box.tsx`, `screens/opening/*`, `screens/items/*`, `screens/invoices/*` | tscs 0; tests green; no `title=` left in its files |

Every brief restates: CBM first, no new context files, never touch secrets, no installs, no git writes; design
skills `impeccable` + `ui-ux-pro-max` at layout, `design:ux-copy` for words.

**Then I check it myself in the browser** at 640, 768, 1024, 1280 and 1536px wide on the sample data, run all
gates (root tsc · web tsc · full vitest · vite build), and send you screenshots before anything is committed.

## Not in this plan
Phase 4 (invoice editor — waits for your word) · opening-stock list per business (needs backend B-18) · which
screens drop the top bar (S40-5, pass 2) · the open questions you said we take up later.

**OK to build?**
