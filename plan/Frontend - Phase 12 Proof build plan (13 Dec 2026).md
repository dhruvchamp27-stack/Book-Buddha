# Frontend — Phase 12 Proof: build plan (13 Dec 2026)

**STATUS: APPROVED (S52-1, 13 Dec): "Yes, as recommended"** — all six calls as recommended.

## 1. What Phase 12 is (from the Master build plan, Part 1 and Part 3)
- **L5 Storyline:** October 2025 entered **only through the screens**, from first run to reports, in one
  automated browser test (Playwright). It then reads the figures **on screen** and checks them against the
  hand-worked figures in `context/Testing.md`.
- **L6 Your acceptance:** every user test point (TST, Testing.md Part B and the 125-card workbook) worked by you.
- **Done when:** every figure in "Hand-worked figures" matches on screen, and you sign off TST.
- Phase 12 builds no new screens, **except** the two gaps below, which October needs.

## 2. What I found before writing this (checked in the code, 13 Dec)
| Check | Result |
|---|---|
| Playwright | Package 1.65.2 installed; its Chromium (1255) is already on this PC. **No install needed.** No config and no browser test exist yet (0 tests). |
| Servers for the test | The API does not serve the web pages; the Vite proxy is fixed to port 3000. The test needs its own ports and a fresh database each run. |
| Financial year 2025-26 | The setup wizard asks "the date your books start", so 1 Apr 2025 works. Settings → Today sets 31 Oct 2025 after setup. |
| Paid-at-once sales | Invoice editor has a "paid into" block (Cash). Bill "paid now" posts to Cash (no account picker; fine for October). |
| GST at 18% | Bill editor, expense form, and the bank-line split picker all offer it (INPUT_CGST / INPUT_SGST are allowed). |
| Backend gap list (9 Dec) | "Phase 12 needs no backend." Still true: every server route October uses exists. |
| **Gap G1** | **Receive money against a customer's opening balance** (event 21: Raman pays 5,900 by cheque into HDFC). The server route exists (`/opening-customer-balances/:id/receipts`), **no screen calls it**. The payments list only *shows* such receipts. |
| **Gap G2** | **Pay a supplier's opening balance** (event 7: Om paid 3,000 from Cash). Server route exists (`/opening-supplier-balances/:id/settlements`), **no screen calls it**. Bank matching takes invoices and bills only. |
| Likely snags | The new-customer form's two drop-downs ("Select…") have no proper names; a test finds things by their names, so small label fixes will turn up. |

## 3. October through the screens — event by event
| # | What | Screen | Status |
|---|---|---|---|
| — | First run: password, company "Demo Books" (accrual), business "Book Fairs", books start 1 Apr 2025, chart | Setup wizard | exists |
| — | Today = 31 Oct 2025 | Settings → Today | exists |
| — | Customers Raman Books, Sunrise School; suppliers Om Publishers, Print Hub; items Novel A, Notebook (stock tracked); accounts Printing, Bank Charges; bank HDFC Current; project "Pune Book Fair" (Sunrise, 20–22 Oct) | Customers, Suppliers, Items, Settings → Accounts, Banking → Add account, Projects | exists |
| 1 | Opening HDFC 50,000 + Cash 20,000 at 1 Oct | Opening balances | exists |
| 2 | Raman owed 5,900 at opening | Opening balances → Customers | exists |
| 3 | We owed Om 3,000 at opening | Opening balances → Suppliers | exists |
| 4 | Opening stock 150 Novel A @ 100 (before any bill: stock cost goes in entry order) | Opening balances → Stock | exists |
| 5 | INV-001 Raman 118 × 200 = 23,600 | Invoice editor | exists |
| 6 | Cash → HDFC 12,000 "Fair cash banked" | Banking → Transfer | exists |
| 7 | Pay Om's opening 3,000 from Cash | **none** | **Gap G2** |
| — | Import HDFC October CSV (4 lines); rule "Bank charges" (contains "chgs") | Banking → Import, Rules | exists |
| 6b | Match the 12,000 deposit to the transfer | Banking → Review | exists |
| 8 | Match the 23,600 NEFT to INV-001 | Banking → Review | exists |
| 9–10 | PB-001 Om 120 × 150; pay 18,000 by cheque from HDFC | Bill editor, Pay bill | exists |
| 11 | PB-002 Print Hub 100 Notebook × 25 + 18% GST, paid now in cash | Bill editor | exists |
| 12 | PR-001 return 10 Novel A on PB-001 | Bill → Return | exists |
| 13 | UPI 1,180 line → Printing 1,000 + CGST 90 + SGST 90 | Banking → Review (add, split) | exists |
| 14–15 | INV-002 (30 Novel, cash, walk-in, project) and INV-003 (50 Notebook @ 40 + GST, cash, project) | Invoice editor | exists |
| 16 | EXP-001 stall rent 2,000 + GST, cash, project | Expense form | exists |
| 17 | Return 5 Novel from INV-002 and refund in cash | Credit note "Return and refund" | exists |
| 18 | INV-004 Sunrise 20 × 250, on credit, project | Invoice editor | exists |
| 19 | Om refunds 1,500 in cash on PR-001 | Supplier return page | exists |
| 20 | Payment 5,000 cash on INV-004 | Invoice → Receive payment | exists |
| 21 | Raman pays his opening 5,900 by cheque into HDFC | **none** | **Gap G1** |
| 22 | Cancel the 5,000 payment, "Recorded in error" | Payments list | exists |
| 23 | 354 charges line → Bank Charges 300 + CGST 27 + SGST 27 | Banking → Review | exists |
| — | Reconcile HDFC: statement ends 84,066; leave the 18,000 and 5,900 cheques unticked → difference 0 → finish | Banking → Reconcile | exists |

## 4. Figures the test reads on screen (literal hand-worked figures, never asked from the API)
| Where | Expect |
|---|---|
| Profit and Loss, accrual, Oct | income 35,600 · cost of sales 18,450 · gross 17,150 · other expenses 3,300 · net 13,850 |
| Profit and Loss, cash basis | income 30,600 · cost of goods sold 15,550 · net 11,750 |
| Balance Sheet 31 Oct | assets 1,02,110 = liabilities 360 + equity 1,01,750 |
| Trial Balance | totals 1,23,860 each side |
| Cash Flow 1–31 Oct | customers +36,860 · suppliers −22,450 · expenses −3,894 · net 10,516 · 70,000 → 80,516 |
| HDFC register | 50,000 / 62,000 / 85,600 / 67,600 / 66,420 / 72,320 … ends 71,966 |
| Reconcile | difference 0, finished; book 71,966 = 84,066 − 18,000 + 5,900 |
| Inventory Valuation | total 15,550 |
| Home | owed 5,000 · overdue 5,000 (INV-004, 9 days; S53-1) · cash 80,516 (HDFC 71,966, Cash 8,550) · this month net 13,850 |
| Sales ledger | closes at 35,600 |

## 5. Slices
| Slice | What | Who | Done when |
|---|---|---|---|
| **12.0 Harness** | `playwright.config.ts`; test files named `*.story.ts` in `web/e2e/` so the normal test run never picks them up; each run: rebuild, fresh database in a temp folder, API + web on their own ports (Vite proxy reads the port from a setting, default stays 3000); a smoke test opens the first-run page. The test sets its own first-run password, so it reads no secret. | Sonnet worker | `npx playwright test` → 1 passed; normal web tests still 1,015 / 96 |
| **12.1 Dry walk** | I enter October by hand through the screens on a fresh database, event by event, and list every snag (missing names, confusing steps, wrong figures) | me | a snag list for you, with figures checked at the end |
| **12.2 Gap screens + snags** | G1 and G2 (frontend only; server exists), plus the small fixes you approve from 12.1. I look at how QuickBooks shows an opening balance being paid before building. | Sonnet worker, checked by me in the browser | both payments enter on screen and show on the statements; tests green |
| **12.3 Storyline test** | The whole of section 3 as one Playwright file in chapters (setup · masters · openings · sales and bank · buying · the fair · late October · reconcile · figures), run in order on one database, so a failure names its chapter | Sonnet worker, I run it myself | the test passes and every figure in section 4 is read off the screen |
| **12.4 Gate** | Add `npx playwright test` to the gates list (it takes minutes) | me | Testing.md and HOT updated |
| **12.5 Your TST walk** | I prepare a fresh database per area where needed and a checklist from the workbook (`plan/Acceptance tests - Book Buddha (2 Dec 2026).html`), marking which cards are now built and which are still "not built yet" (e.g. corner D4 "cancel refund / undo bank match") | you, by hand; me preparing | your sign-off |

## 6. Your calls
1. **G1 and G2:** build the two missing screens inside Phase 12 *(recommended: October cannot be "only through the screens" without them)*, or let the test enter just these two events without the screens.
2. **Where they live:** a "Receive payment" / "Pay" button on the customer's or supplier's row in **Opening balances** *(recommended: one place, next to where the balance was entered)*, or also on the party's statement.
3. **When the storyline runs:** before every push and at the end of each phase *(recommended: it takes minutes)*, or on every commit.
4. **Your pending Phase 9 and 11 walks:** fixes from them may change screens; the test is then updated in the same commit. OK?
5. **TST:** your hand walk only for now *(recommended)*; I automate the accounting-corners table later only if you ask.
6. **Order:** recorded as "Phase 12 before 13 and 14" (you said begin with 12).

## 12.3 brief notes — from the S53 dry walk (13 Dec)
Use ids, roles and labels only, never explanatory text (S53-2 removed most of it). Every post may open a confirm
("Post now" / "Post"); date boxes select on focus, so `fill()` replaces. Fold `smoke.story.ts` into chapter 1 and move
`STORY_ADMIN_PASSWORD` into a helper (one DB per run).
- First run: "Password", "Confirm password", button "Create and sign in", button "I have written it down". Setup: "Company
  name" (accrual default) → "Business name" → "When do your books start?" (date 2025-04-01) → chart "Continue" → "Bank
  account name" + "Add bank account" (HDFC Current) → "Finish". Settings → /settings/today: date "31/10/25" + reason, "Save".
- Masters: /customers/new "Name", #customer-classification, #customer-numbering (Raman Business/RET, Sunrise Business/SCH);
  /suppliers/new "Name"; /items/new "Name", "Selling price", "Cost price", Track stock (now ON by default); accounts via
  Settings → Chart (PRINTING, BANK_CHARGES); project panel (Pune Book Fair, Sunrise, 20–22/10/25).
- Opening balances (/opening-balances, tabs Accounts/Customers/Suppliers/Opening stock): G1 "Receive payment from Raman
  Books", G2 "Pay Om Publishers" → #opmoney-amount #opmoney-date #opmoney-account #opmoney-mode, "Record payment received".
- Invoice: #inv-project (fills + locks customer) #inv-customer #inv-date #inv-terms #inv-tax-type ("Default GST %")
  #inv-buyer-name; lines aria "Item, line 1" / "Quantity, line 1" / label "Rate, line 1"; radios "On credit"/"Paid now";
  #inv-pay-account; "Issue invoice". Receive payment: #receive-amount #receive-date #receive-account (now must be chosen),
  "Save payment"; "Cancel payment…" → Reason → "Cancel payment". Return: "Return goods and refund now" → #rr-reason
  #rr-date, aria "Return quantity for Novel A", #rr-account, "Return and refund".
- Purchases: bill #bill-tax-rate (18 fills on GST pick); pay supplier panel account now must be chosen; debit-note
  refund "Refund" → #sref-amount #sref-date #sref-account "Record refund". Expense: #exp-number #exp-date #exp-description
  #exp-project #exp-amount #exp-tax-type "GST %" #exp-pay-account "Save and post".
- Bank: import file input (CSV `seed-october.ts` lines), rule (Money out, text "chgs", Bank Charges), review row "Post",
  line panel Match tab, "Split…" → #split-account-N #split-amount-N "Add line" "Post" → confirm "Post". Reconcile:
  #rec-account #rec-end-date #rec-ending "Start reconciling", tick the opening line, "Finish".
- Expected figures: section 4 (Home overdue 5,000, S53-1). All matched on screen in the S53 walk (Testing.md, 13 Dec row).
