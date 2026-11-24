# Progress — Book Buddha
*Whole file ≤ 60 lines (S17-11). Test details → Testing.md; definitions → architecture.md; rules → decisions.md.*

## Start here next session
- **BUILD is complete (S20).** Next: **REV** (3 reviewers) → **FIX** → **TST** (gap map + s17-walk e2e +
  workings for his hand check). REV check-list is in HOT.md "NEXT STEP".
- Gates first: tsc 0 · **1,346 tests / 107 files** · vite OK · migration **v36**. **Branch** `autonomous/book-buddha-finish`, never `main`. Push only after asking Dhruv each time. Count
  unpushed with `git log --oneline @{u}..HEAD` (4 at S20 close).

## Development — by slice
| Slice | What it does | Built | Tests | Accepted by Dhruv |
|---|---|---|---|---|
| R1, R2, R4, R4b, R5, R7 | not in plan files | ✅ | in gate | ✅ closed (S16-10) |
| R3, R4c | not in plan files | ✅ | in gate | ✅ hand-verified |
| R6 | not in plan files | not stated in sources | not stated | not stated |
| R8 | Purchase returns, refunds, bill discount (S8; S17-7 stock-only spread, S17-10 refusal) | ✅ (H, S17-10) | in gate | ✅ closed (S16-10); S17 parts in review |
| R9 | Document storage for invoices and bills (S9) | ✅ routes 2–5 | in gate | ✅ closed (S16-10) |
| R10 | CSV and JSON import/export; expenses import (Q17) and every report export (Q18) | ✅ | in gate | ✅ closed (S16-10); D in review |
| R11 | Offline backup, restore, integrity check (S11) | ✅ | in gate | ✅ closed (S16-10) |
| R12 | Banking 12a–12g | ✅ (3562d71) | in gate + 2 e2e | ✅ closed (S16-10) |
| S16 e2e / defects | October 2025 end to end; D1–D16 fixed | ✅ | 22 + in gate | ✅ (S16-5, S16-9) |
| S17 numbering | App numbers INV/QUO/CN/PR-001/25-26; quotation link; edit guard (S17-4/8/9) | ✅ (E) | in gate | review pending |
| S16 slice | Refund account, money account kept on edit, repeated payments, audit, FY lock, stock adjustment | ✅ (A, B) | in gate | review pending |
| F | Pre-opening items kept as history, never posted (S16-2(c), Q13, S17-12; v33) | ✅ | 20 | review pending |
| R13 | Cash Flow Statement, direct method (S17-6; v30) | ✅ (C) | 7 | review pending |
| G | Back-dating confirm on every dated entry + settable "today" (Q12, S17-13) | ✅ (S18) | 122 + in gate | review pending |
| I | GST per line (Q24) + rupee round-off line (Q23); v34 | ✅ (S19, d956d83) | 22 + 4 migration | review pending |
| Q16 | .xlsx import/export + PDF for 9 reports | ✅ (S19, d956d83) | 23 | review pending |
| R14 | Active / Inactive masters, two states (S18-2, S19-3; v35) | ✅ (S20, d956d83) | 5 + 2 updated | review pending |
| S20-1 | Refund default = refunded document's payment account; return discount reversal locked by tests | ✅ (63357b5) | 7 | review pending |
| N2–N5 | Stored "today", audit verify route, bill/expense cancel reason, fair get/edit, all-payments list | ✅ (566a7f3) | 8 | review pending |
| F2 | Confirm before an opening set double counts posted documents or orphans history | ✅ (a4d6777) | 11 + 18 setup | review pending |
| §13 reports 1–6, S10-4 | Customer, stock and profit reports; stock write-down | ✅ | in gate | ✅ closed (S16-10) |
| 7d, 8c | Cash-basis invoice, bill and P&L figures | ✅ | in gate | on trust |

## Known issues / review items
- **Round-off GAP (FIX):** a purchase return never reverses a bill's typed round-off, so a fully returned
  bill still owes those paise (needs a share line in `finalizePurchaseReturn`/`cancelPurchaseReturn`; caps
  in `billReturnedPaise`/`outstandingPaise` depend on `bill.totalPaise`).
- **S20 builders' calls (for REV):** R14 — importing a new inactive item with opening stock is refused;
  S20-1 — "identifiable payment" = all live payments on the document used one account; N2–N5 — unknown
  fair gives 400 (app convention), strict cancel body now 400 on extra keys, audit actor null when no
  sign-in; F2 — one flag `confirmOpeningOverlap` for save and reverse, importers do NOT auto-confirm
  (row fails; Dhruv agreed S20), customer/supplier overlap counts every document of that party.
- **S20-1 rulings:** (4) settlement discount must be clearly shown + linked on the posted entry — check
  at REV; (6) opening entries never cash flows — unconfirmed; (8) F calls, (11) Q16-2 calls — check then ask.
- Older REV items: call C · bank-feed past-month preview 400 w/o confirm · test clocks before their docs. No real DB (S11-16).

## Last 3 sessions
- **Session 20 (23 Nov):** R14-2 finished; S20-1 ruled (refund account, return discount, rounding
  exception → PRD); S20-1 refund default, N2–N5, F2 built; 4 commits, not pushed. Cleanup scan (waiting).
- **Session 19 (23 Nov):** frontend report (recommendations only, S19-2); S19-1/2/3 ruled; xlsx + pdfkit
  installed; I-2, N1, Q16-2 built; v34–v36; R14-2 stopped half-built.
- **Session 18 (22 Nov):** G, P1, P2, S18-1 refusal built; rulings S18-1/S18-2; review pack.

<!-- END OF SUMMARY: session-start reads only above this line -->
## Working area (live briefs, one or two lines each)
- FE-REPORT (S19): `context/design/frontend-report/` awaits his review; PAUSED until REV/TST (S19-2); uncommitted.
- **REV (S21, live, read-only, range 87fb711..a4d6777):** R-A money core (engine, GST/round-off, discounts,
  returns/refunds, numbering) · R-B reports/cash flow/history/F2/R14 · R-C routes/import-export/PDF/dates/banking.
