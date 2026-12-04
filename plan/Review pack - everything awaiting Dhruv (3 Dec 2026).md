# Review pack — everything waiting for you (3 Dec 2026)

One page, every open decision. Each line has **my recommendation**. Reply in any order, e.g.
"G1 yes, G2 yes, A-1 yes, Q-D1 rec, P-1 yes"; "rec" = take my recommendation. Files are linked; you only need to
open them for detail.

| # | Block | What you do | Blocks what | Time |
|---|---|---|---|---|
| 1 | Acceptance results | Read the flags (all already decided) | nothing | 5 min |
| 2 | **Frontend gates G1–G7** | Answer 6 short questions | **starting the frontend** | 10 min |
| 3 | Commit | Say "yes, list it" | starting the two sessions | 1 min |
| 4 | Batch A slices 1–3 | Accept 1 and 2; OK the slice 3 plan + Q1, Q2 | backend session | 20 min |
| 5 | Backend plan | OK DEF-5..9; answer 26 questions (most = "rec") | backend session | 20 min |
| 6 | Push to GitHub | P-1, P-2 | nothing urgent | 2 min |
| 7 | Older small items | O-3, O-4 | nothing | 2 min |

---

## 1 · Acceptance results — read only
File: [Acceptance review - Book Buddha (3 Dec 2026).md](Acceptance%20review%20-%20Book%20Buddha%20(3%20Dec%202026).md)
— read the **FLAGS** section at the top. 89 cards run: 84 pass, 5 fail (all now planned as fixes), 36 wait for
screens. All your rulings on it are recorded (S31-3, S31-4, S31-5). Nothing to decide here.

## 2 · Frontend gates — needed BEFORE the frontend starts
File: [Frontend - Master build plan (2 Dec 2026).md](Frontend%20-%20Master%20build%20plan%20(2%20Dec%202026).md) — Part 4
"Gates" (and Part 2 "build order" if you want to see the phases).

| Gate | Question | My recommendation |
|---|---|---|
| **G1 Branch** | Build the frontend on which branch? Rules say `Prototype`, but the whole backend the screens need lives only on `autonomous/book-buddha-finish`. | Build on `autonomous/book-buddha-finish` (real backend from day one); I update CLAUDE.md to say so. No new branch. |
| **G2 Installs** | OK to install, as one batch in Phase 0: Tailwind CSS, shadcn/ui (+Radix, cva, clsx, tailwind-merge, lucide-react), Sonner, react-day-picker, @tanstack/react-table, react-router, @tanstack/react-query; test tools @testing-library/react + user-event + jsdom, @playwright/test + Chromium, @axe-core/playwright? | Yes as a batch. I show each package's name, version and size first; nothing goes in before your yes on that list. |
| **G3 Screens without backend** | 16 of 118 screens have no backend (customer merge, challans, payment allocation, write-off, purchase orders, subscriptions ×4, report builder, 4 settings screens, error log, restore). Build, later, or hide? | **Hide in v1**; each listed as backend work for you to schedule. |
| **G4 Design points** | D7 "Issued" or "Finalised"? · D8 password before company? · D9 forgot password: recovery code or Google? (D1 colours/fonts and D6 dashboard come later.) | D7–D9 before Phase 1 (I'll ask them as 3 quick questions); D1 by eye in Phase 0; D6 in Phase 11. |
| **G5 Design docs** | PRODUCT.md / DESIGN.md / WORKFLOW.md are unapproved drafts. | This plan replaces WORKFLOW §7–9 and README §3/§7; DESIGN.md tokens get set when you pick the look. |
| **G7 Process** | Replace "everything on paper, then mockups, then code" with this plan's screen-by-screen loop (you accept each screen)? | Yes — real screens on real data are the truest mockup. |

(G6 skills: done 2 Dec.)

## 3 · Commit — before any new session starts
Nothing from 1–3 Dec is committed (Batch A slice 2 code, the plans, acceptance work, context files). Say
**"yes, list it"** and I announce the exact files, branch, message and why per commit (rule 4). Pushing is separate (§6).
Also tell me: commit the two skill folders `.claude/skills/impeccable/` and `.claude/skills/ui-ux-pro-max/`? *Rec: yes.*

## 4 · Batch A (refunds and notes) — for the backend session
Design (approved S26-6): [A2-A3 - Refunds and notes design (1 Dec 2026).md](A2-A3%20-%20Refunds%20and%20notes%20design%20(1%20Dec%202026).md)

| # | Decision | File | My recommendation |
|---|---|---|---|
| **A-1** | Accept **slice 1** (cancel a refund, undo a credit use, statements as one running balance). Built + committed; hand-check 4/4 matched; today's acceptance: all 11 Batch A cards (slices 1 + 2) pass. | [Slice 1 plan](A2-A3%20Slice%201%20-%20Refund%20cancel%20and%20statements%20build%20plan%20(1%20Dec%202026).md) | Accept. |
| **A-2** | Accept **slice 2** (paid-at-once notes go to Customer Credits, "Return and refund now", cash basis at refund/use). Built, not committed; hand-check 4/4, 57/57 tests. Includes **S26-11**: October Sunrise statement gains CN-001 −1,000 / +1,000 rows, closing 5,000 unchanged — OK? and **S26-10**: a cash-basis guard for notes made before slice 2, kept — OK? | [Slice 2 plan](A2-A3%20Slice%202%20-%20Paid-at-once%20notes%20and%20counter%20refund%20build%20plan%20(1%20Dec%202026).md) | Accept, S26-11 OK, S26-10 OK. |
| **A-4** | OK the **slice 3 plan** (discount the QuickBooks way: receipt 980 + note 20; party-level notes; supplier debit notes DN-). | [Slice 3 plan](A2-A3%20Slice%203%20-%20Party-level%20notes%20and%20discounts%20build%20plan%20(1%20Dec%202026).md) — top "Q1/Q2" | OK. |
| **Q1** | Delete the old settlement-discount tests the slice replaces (`fix3b-settlement-discount.test.ts`, 9 tests; one block of 2 in `bill-discount.test.ts`). | same | Yes — note-based tests replace them. |
| **Q2** | Rename `PR-` to `DN-` number labels in 19 test files (labels only, no figure moves). | same | Yes. |
| A-4b | No purchase-return import/export exists — want one later? | — | Later, not v1. |

## 5 · Backend plan — for the backend session
File: [Backend - B-F fixes, missing backend and defects plan (2 Dec 2026).md](Backend%20-%20B-F%20fixes,%20missing%20backend%20and%20defects%20plan%20(2%20Dec%202026).md)

**5a. New from today's acceptance (Part 3):** DEF-5 Balance Detail note credit · DEF-6 stock "as at" a past date ·
DEF-7 negative round-off return · DEF-8 reconciliation auto-tick · DEF-9 Cash clears bank mode · F6 wording inside
DEF-2. **OK to build as written?** *Rec: yes.*

**5b. Part 1 + Part 3 questions (end of the file, "Open questions for Dhruv")**

| # | Question | My recommendation |
|---|---|---|
| Q-D1 | Unknown id on a page lookup: answer 404 or keep 400? | 404 for the page's own record; 400 for ids inside a form. |
| Q-D2 | Error replies gain a `code` and `details` (message stays)? | Yes, before frontend code exists. |
| Q-D3 | Statements get a from/to date range; also a supplier-statement export? | Yes to both. |
| Q-BF1 | Small route so one dialog shows both confirm boxes up front? | Yes. |
| Q-BF5a | Service-advance GST: GST-inclusive, you pick the rate, reversed on use/refund, no input credit on supplier prepayments (e.g. 500 @18% → 423.73 + 76.27)? | Approve; confirm rate default with your CA. |
| Q-BF5b | A bank line with no invoice can be booked as "customer/supplier advance"? | Yes. |
| Q-BF5c | Overpayment credit kept in its own tables, not as a credit note (a note is a numbered GST document)? | Yes. |
| Q-BF6 | Reopen-year reason enforced at the core (about 12 tests get a reason added)? | Yes, core. |
| Q-BF9 | Upper-casing old barcodes done by a button with a collision report, not a silent migration? | Yes. |
| Q-BF10 | Restore with a broken audit chain: warn loudly, don't roll back? | Warn only. |
| Q-BF11 | Audit fingerprint printed on which PDFs? | All nine report PDFs. |
| Q-BF3 | Opening supplier credit on expenses: its own migration after slice 3? | Yes, separate. |

**5c. Part 2 questions (section "E. Open questions for Dhruv")**

| # | Question | My recommendation |
|---|---|---|
| 1 | Restore: build now, or hide until packaging is decided? | Hide now; build with packaging. |
| 2 | Subscriptions: keep deferred? | Yes; settle with your CA first. |
| 3 | Number receipts `RCT-001/26-27`? | Yes (single payments stay unnumbered). |
| 4 | Payment allocation left-over: refuse in v1 (overpayment-to-credit covers it)? | Yes. |
| 5 | Customer merge with a fair host: move the fair to the kept customer? | Yes, shown in the preview. |
| 6 | Purchase order "received": quantity only (stock comes with the bill)? | Yes; POs later. |
| 7 | Expense number: keep typed (supplier's number)? | Yes. |
| 8 | Write-off: reverse GST? | CA call; no in v1, build after his answer. |
| 9 | "Edit after issue" = cancel and copy to a new draft? | Yes. |
| 10 | Statement date range? | Yes (same as Q-D3). |
| 11 | Custom fields: which records? | Later; customers, items, invoices, bills. |
| 12 | Email: hide, or `mailto:` + saved PDF? | Hide in v1. |
| 13 | New prefixes DC (challan), PO, WO, RCT? | Yes. |
| 14 | Business name on printed documents: current or as at issue? | Current. |
| 15 | Challan dated in a locked year: refuse? | Refuse. |

## 6 · Push to GitHub — your yes needed, no rush
In plain words: our branch has **41 commits** only on this PC. GitHub's copy of the same branch has **4 older
commits** (from session 18) that our later work replaced. To push **without force-pushing**:

| # | Decision | My recommendation |
|---|---|---|
| **P-1** | Merge GitHub's 4 commits in "keep ours" mode (none of their file contents comes in), then a normal push. Nothing on GitHub is overwritten or rewritten. | Yes — after the commit in §3. |
| **P-2** | One of those 4 (`c730051`) was a useful fix: the hook settings use `$CLAUDE_PROJECT_DIR` instead of `C:/Users/Admin/...` paths, so they still work if the folder moves. "Keep ours" drops it. Re-apply it as its own commit? | Yes. |

## 7 · Older small items
| # | Question | My recommendation |
|---|---|---|
| O-3 | Purchase lines keep no MRP / discount % (only the net price is booked). Want them? | Later; not needed for the books. |
| O-4 | Still parked: cancel-reason rule RC-6 · journal entries by hand · `run-agent-pair.ps1`. | Keep parked. |

(O-1 statement date range = DEF-3; O-2 errors answering 500 = DEF-1 — both already in the backend plan.)
