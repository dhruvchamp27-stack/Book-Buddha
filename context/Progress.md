# Progress — Book Buddha
*Whole file ≤ 60 lines (S17-11). Test details → Testing.md; definitions → architecture.md; rules → decisions.md.*

## Start here next session
- **BUILD done (S20) · REV done (S21) · FIX in progress (plan S21-4).** Next: **FIX-4** (list in HOT.md
  "NEXT STEP") → his review → **TST** (gap map + e2e walk + workings for his hand check).
- Gates first: tsc 0 · **1,430 tests / 116 files** · vite OK · migration **v38**. **Branch** `autonomous/book-buddha-finish`,
  never `main`. Push only after asking Dhruv each time; origin has DIVERGED (see HOT). 13 commits unpushed at S21 close.

## Development — by slice
| Slice | What it does | Built | Tests | Accepted by Dhruv |
|---|---|---|---|---|
| R1, R2, R4, R4b, R5, R7 | not in plan files | ✅ | in gate | ✅ closed (S16-10) |
| R3, R4c | not in plan files | ✅ | in gate | ✅ hand-verified |
| R6 | not in plan files | not stated in sources | not stated | not stated |
| R8 | Purchase returns, refunds, bill discount (S8; S17-7, S17-10; FIX-1 sweep) | ✅ | in gate | ✅ closed (S16-10); S17+ parts reviewed |
| R9 | Document storage for invoices and bills (S9) | ✅ routes 2–5 | in gate | ✅ closed (S16-10) |
| R10 | CSV and JSON import/export; expenses import (Q17) and every report export (Q18) | ✅ (FIX-5) | in gate | ✅ closed (S16-10) |
| R11 | Offline backup, restore, integrity check (S11) | ✅ | in gate | ✅ closed (S16-10) |
| R12 | Banking 12a–12g | ✅ (FIX-6 preview warn) | in gate + 2 e2e | ✅ closed (S16-10) |
| S16 e2e / defects | October 2025 end to end; D1–D16 fixed | ✅ | 22 + in gate | ✅ (S16-5, S16-9) |
| S17 numbering | App numbers INV/QUO/CN/PR-001/25-26; quotation link; edit guard (S17-4/8/9) | ✅ (E) | in gate | reviewed S21, TST pending |
| S16 slice | Money account kept on edit, repeated payments, audit, FY lock, stock adjustment | ✅ (A, B) | in gate | reviewed S21, TST pending |
| F → S21-3 | History REPLACED: everything posts; on/before opening needs a confirm (FIX-2) | ✅ (da22a91) | in gate | TST pending |
| R13 | Cash Flow Statement, direct method (S17-6; v30) | ✅ (C) | 7 | reviewed S21, TST pending |
| G | Back-dating confirm on every dated entry + settable "today" (Q12, S17-13) | ✅ (S18) | 122 + in gate | RC-8 in FIX-4 |
| I | GST per line (Q24) + rupee round-off line (Q23); v34 | ✅ (S19) | 22 + 4 migration | reviewed S21, TST pending |
| Q16 | .xlsx import/export + PDF for 9 reports | ✅ (FIX-5) | 23 + | fonts waiting (S21-1 (10)) |
| R14 | Active / Inactive masters; imported items always active (FIX-4a) | ✅ | in gate | RB-3 guards in FIX-4 |
| Refunds | Refund account must be picked (S21-2, FIX-3a, 968fd0d) | ✅ | 11 | TST pending |
| Discounts | Settlement discount on receipts (Discount Allowed, v37) and payments; discount/still-owed (FIX-3b) | ✅ (320845e) | in gate | TST pending |
| Opening credits | Customer in credit / supplier owing at opening, with refunds (FIX-3c, v38) | ✅ (007aff4) | in gate | TST pending |
| N2–N5, F2 | Stored "today", audit verify, cancel reasons (bill/expense), fair get/edit, all-payments list; overlap confirm | ✅ | in gate | RC-6/RC-11 in FIX-4 |
| §13 reports 1–6, S10-4 | Customer, stock and profit reports; stock write-down | ✅ | in gate | ✅ closed (S16-10) |
| 7d, 8c | Cash-basis invoice, bill and P&L figures | ✅ | in gate | on trust |

## Known issues / review items
- **FIX-4 not done** (measured 24 Nov): RB-3 guards on 7 methods, #17 sign-in, RC-5/6/8/10/11 — detail in HOT.md.
- Stale "kept as history" comments remain (S21-3 clean-up, list in HOT.md).
- Open questions for him (from FIX-1 and FIX-3c) are in HOT.md "Waiting on him".
- Round-off GAP on purchase returns: FIXED in FIX-1 (repository.ts "RA-2 / round-off GAP").
- No real DB (S11-16).

## Last 3 sessions
- **Session 21 (24 Nov):** REV by 3 reviewers; rulings S21-1..S21-4 (QuickBooks-style posting replaces
  history); FIX-1, -2, -3a/b/c, -4a, -5, -6 built and committed (v37, v38; 1,430 green); not pushed.
- **Session 20 (23 Nov):** R14-2 finished; S20-1 ruled; S20-1 refund default (since undone), N2–N5, F2 built.
- **Session 19 (23 Nov):** frontend report (recommendations only, S19-2); I-2, N1, Q16-2 built; v34–v36.

<!-- END OF SUMMARY: session-start reads only above this line -->
## Working area (live briefs, one or two lines each)
- FE-REPORT (S19): `context/design/frontend-report/` awaits his review; PAUSED until REV/TST (S19-2); uncommitted.
- FIX (S21-4) done+committed: FIX-1 d42c0a5 · FIX-5 a6449b3 · FIX-6 ea63dae · FIX-2 da22a91 · FIX-4a 14917a5 ·
  FIX-3a 968fd0d · FIX-3b 320845e · FIX-3c 007aff4. **Next:** FIX-4 (brief to write; repository.ts serial).
