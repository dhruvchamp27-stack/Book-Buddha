# Review — unsaved design work in `Book-Buddha-Prototype` (4 Dec 2026)

**Folder:** `C:\Users\Admin\Desktop\Book-Buddha-Prototype` (branch `Prototype`). Work dated 15–28 Nov.
**Nothing in that folder has been changed.** This sheet is for you to mark KEEP / DROP per row; then I commit only what you keep.
**ANSWERED in S33 (4 Dec) — see `context/decisions.md` S33-1 … S33-8.** The rows below are kept as the record.
"Main" below = this folder (`Book Buddha`), which now holds the backend AND the later frontend research (23 Nov report, 2 Dec master plan).

**In one line:** mostly design notes + a logo + 6 lines of app code. Main later did a bigger design research pass, and the two
**disagree on colour, fonts, dark mode and icons** — Prototype says "decided", main says "still open, pick by eye". Those 5 questions
(bottom of this sheet) decide most of the rows.

## 1. The list — mark the last column

| # | Item | What it is | Already in main? | My suggestion | **Your call** |
|---|---|---|---|---|---|
| A1 | Logo (2 SVG files) | Placeholder: seated Buddha on a pink lotus (green/cream/pink) + a lotus-only small icon for the browser tab | Only here | KEEP | |
| A2 | Component catalogue (shadcn / 21st.dev), 314 lines | Every shadcn part + ~80 21st.dev picks, rated Must/Useful/Skip, matched screen by screen | Partly (`frontend-report/02-components.md`) | KEEP as reference | |
| A3 | Icon library references | 13 icon libraries compared on licence; ranks Iconoir first | Partly — main already ruled **Lucide** (S19-1) | KEEP only the licence table | |
| A4 | QBO reference-folder extract | Sizes + keyboard rules taken from the old Magazine Manager QBO templates (rows 40/32px, sidebar 240/60px, Enter/Tab in line grid) | Only here | KEEP | |
| A5 | QBO report "Customize" notes (18 Nov), 40 lines | QBO report bar, Customize drawer, export menu, number formats | Partly (`30-reference-apps-QBO-AppFolio.md`) — adds a few details | KEEP (small) | |
| A6 | UI-BUILD-GUIDE.md, 609 lines | One rulebook for all UI work (tokens, tables, forms, dialogs, toasts, empty/error states, motion, copy, checklist) | Only here | KEEP PART — good sections on states, motion, copy, checklist; colour/font section must be rewritten after your answers below | |
| A7 | "+ Create" menu proposal (28 Nov) | Global Create button with 13 actions in 4 groups; only screens the backend supports | Only here | KEEP (rename its id — S20-1 is already used in main) | |
| A8 | Proposed hook (README + .ps1) | Would remind Claude to read the UI guide; never tested on Windows; switching it on changes protected settings | Only here | DROP for now | |
| A9a | QBO review notes (7 files, 28 Nov) | Screen-by-screen QBO inspection: Money In, Customers, Banking/Reconcile, Reports | Partly (`qbo/00-qbo-raw-notes.md`) — Customers, Reconcile, Bank rules add detail | KEEP notes | |
| A9b | QBO screenshots (23 PNG, 1.9 MB) | Pictures for the notes above | Main's rule: screenshots stay local | Keep on disk, don't commit | |
| B1–B3 | App code: header logo (6 lines in index.html, App.tsx, styles.css) | Logo next to the title, green browser bar colour, lotus tab icon | Only here | KEEP with A1 | |
| B4 | context/HOT.md (UI-track version) | Old status page of the design track (18 Nov) | Not comparable — main's HOT is the live one | DROP (live items → main's Progress.md) | |
| B5 | context/decisions.md: UI-0 … UI-18 + S20-1 | 20 design decisions (list in §2) | Only here; several clash with main | KEEP PART — after your answers; renumber to S-style ids | |
| B6 | context/design-system.md (+5 lines) | A pointer note "colours decided 16 Nov" | Only here | DROP | |
| B7 | context/design/DESIGN.md (+45/−14) | Colour, font, shadow decisions written in; hex values already out of date | Main has the older 15 Nov draft | KEEP PART — after your answers | |
| B8 | context/todos.md | Design-track to-do list | File was retired in main (closed context folder) | DROP file; carry 4 live items (icon set, font files incl. ₹, logo brief, QBO terms warning) to Progress/decisions | |
| C | The 2 old commits (15 Nov) | DESIGN/PRODUCT/WORKFLOW drafts + hooks path fix | **Same as main already** | Nothing to decide | — |
| — | Skill folders `impeccable/`, `unslop/` | Design skills | You ruled "no skill folders" (S32-1) | Leave uncommitted | |

## 2. The 20 design decisions in that folder (B5) — tick the ones that still stand

| Id | Date | Decision | Clash with main? |
|---|---|---|---|
| UI-0 | 15 Nov | Design and backend in two separate folders | Out of date — drop |
| UI-1 | 15 Nov | QBO is the quality bar, but Book Buddha has its own look | No |
| UI-2 | 15 Nov | shadcn/ui + 21st.dev (means Tailwind) | Same choice in main; install still waits for your yes (FE-3) |
| UI-3 | 15 Nov | Install the 6-skill design stack | Partly done; S32-1 no skill folders in git |
| UI-4 | 16 Nov | **Palette = green + cream**, white paper for documents | **Yes** — main says palette open, pick by eye (S19-1(8)); main's DESIGN.md even forbids "always green" |
| UI-5 | 16 Nov | Font Nunito Sans (look-alike of QBO's font) | **Yes** — main says fonts by eye |
| UI-6 | 16 Nov | **Light only, no dark mode at all** | **Yes** — main: light in v1 but dark values defined for every colour (S19-1(3)) |
| UI-7 | 16 Nov | Shadows in 3 levels | No |
| UI-8 | 16 Nov | Logo = placeholder Buddha on pink lotus (some Buddhists may object — your call) | No |
| UI-9 | 18 Nov | ~100 screens approved as the list | Main counts 118 screens |
| UI-10 | 18 Nov | Payment receipt is printable | No (matches S32-3 amount-in-words on receipts) |
| UI-11 | 18 Nov | Every document gets its own print/PDF and Excel layout | Timing only — S32-4 says layouts are designed per screen in the frontend phase |
| UI-12 | 18 Nov | A posted invoice is labelled "Issued" | No — settles main's open D7 |
| UI-13 | 18 Nov | Reports behave like QBO (Customize panel, Refresh), look like AppFolio | No |
| UI-14 | 18 Nov | Cream = `#F5F7F2` (+ shades) | Same clash as UI-4 |
| UI-15 | 18 Nov | No app code until all screens are approved | **Yes** — main's master plan builds phase by phase, pilot first |
| UI-16 | 18 Nov | Skills in use: Unslop, Impeccable, UI UX Pro Max; Cube Motion at build | No (cube-motion already on G2 list) |
| UI-17 | 19 Nov | Headings Schibsted Grotesk, body + amounts Nunito Sans | Same clash as UI-5 |
| UI-18 | 19 Nov | Strong lotus pink `#b33368` for pink text/icons | Same clash as UI-4 |
| S20-1 | 28 Nov | Global "+ Create" launcher in the app shell | No — but id taken in main, renumber |

## 3. Five questions that settle most rows

1. **Colour:** does green + cream (UI-4/14/18) stand, or do we still pick by eye from 2–3 sample looks?
2. **Fonts:** do Schibsted Grotesk + Nunito Sans (UI-5/17) stand, or pick by eye?
3. **Dark mode:** none at all (UI-6), or light only in v1 with dark values ready (main S19-1)?
4. **Icons:** Lucide (main) — confirm, or reopen?
5. **Table rows:** 36px (main) or 40px / 32px compact (QBO extract)?

Also: **UI-15** "no code until all screens approved" vs main's "pilot first, phase by phase" — which way?

## 4. After you mark it
I commit only the KEEP rows in that folder (exact paths), carry the live items into main's context files, renumber kept
decisions, then do the merge step. DROP rows are only left out of the commit — **nothing is deleted** unless you say so.
