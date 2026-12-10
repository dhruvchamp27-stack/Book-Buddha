# Frontend — Phase 7 (Bank): build plan (10 Dec 2026)

Builds on `plan/UI plan B - Upcoming phases, QBO research and blueprints (8 Dec 2026).md` §1 (P7-01..10) and §4,
the QBO notes `context/design/qbo-review/06-banking-and-reconciliation.md`, and the Phase 6 method. Branch `Prototype`.
Sonnet workers on folders that never overlap; every result checked by the orchestrator in the browser at 1280 and 1024
before Dhruv sees it; one local commit per checked slice; push only on his yes. Where a design call is unclear, QBO
decides (S42-1). **APPROVED by Dhruv 10 Dec 2026 (S45): all six questions as recommended (Q1–Q6).**

## Facts checked in this folder (10 Dec, read from the code)
- **Every Phase 7 screen has its backend** (gap list 9 Dec, re-read today). Routes:
  `GET/POST/PATCH /bank-accounts` (+ deactivate, reactivate, `/:code/register?fromDate&toDate&businessId`) ·
  `POST /bank-statements/inspect | preview | commit`, `GET /bank-statements/imports` ·
  `GET /bank-feed/lines`, `PATCH /:id` (business, fair), `GET /:id/matches`, `POST /:id/add | match | transfer |
  exclude | undo | uncategorise` (add/match/transfer take `confirm` + `confirmBackdatedMonth`) ·
  `GET/POST/PATCH/DELETE /bank-rules`, `POST /bank-rules/reorder | test` ·
  `GET/POST /reconciliations`, `GET/PATCH /:id`, `POST /:id/ticks | finish | undo (reason required) | discard`,
  `GET /:id/report` · `GET/POST /internal-transfers`, `/vouchers`, each with `/:id/cancel` (reason) · `/attachments`.
- `GET /bank-accounts` gives each account's **books balance**. It does **not** give a "bank says" balance (imports
  store lines, not a closing balance) or a "to review" count. The count can be had by listing pending lines (a count of
  rows, not money). The only stored statement balance is a reconciliation's ending balance.
- No bank web screens exist yet (`web/src/screens/` has no banking folder). The bank account *setup* screen is Phase 2.
- **Slice 4 is not built** (bank line → customer/supplier refund, excess kept as credit), so the review queue offers
  no "Customer / Supplier refund" category in this phase.

## Before Phase 7: two Phase 6 fixes (found in the 10 Dec recheck)
| Slice | What | Files | Done when |
|---|---|---|---|
| 6.10 | Bills list fits at 1280 with the menu open (now 63 px too wide; View hidden) | `web/src/screens/bills/list/*` | no sideways scroll at 1280 and 1024 |
| 6.11 | Bill view tab "Returns" → "Debit notes" (R12 full rename, S44-2) | `web/src/screens/bills/view/*` | tab reads "Debit notes (1)" on PB-001 |

## Design principles for Phase 7 (from the QBO sample company, 10 Dec; S45)
Full notes and screenshots: `context/design/qbo-review/06-banking-and-reconciliation.md` §7–§10 (pass 2). Ten lessons,
applied to every Phase 7 screen:
1. **The account is the room you stand in**: cards on top, everything below is about the chosen account; register and
   reconcile one click away and linking back.
2. **One decision per line, and the line says which**: a "Suggestion" column (Match pill, rule's category) and the
   row's own verb (Post / Match). The app proposes; the person confirms.
3. **Complexity is opened, never shown**: row → inline panel (common case) → Split or Find other matches dialog (rare).
4. **One model, taught three times: bring the difference to zero** (Split, Match, Reconcile): the target pinned large,
   the difference live and in the warning colour, the finishing button waiting for zero. Figures from the server.
5. **It explains itself** in one sentence where a surprise could happen ("We found 2 entries of ₹75.00 between …").
6. **Workflow as tabs, nothing lost**: To review → Posted (Undo) → Excluded (Restore); empty states say what will arrive.
7. **Money facts where the eye lands**: big amount top right on every form; an account's balance shown beside it when picked.
8. **Forms read as sentences** (rules, reconcile setup).
9. **Money out and Money in are two columns**: nobody reads a minus sign.
10. **Money forms are full pages with a sticky footer**, not cramped pop-ups.
11. **Show the arithmetic, not only the answer** (reconcile header: beginning − money out + money in = cleared; statement − cleared = difference).
12. **Every tick moves the figures at once** (server reply per tick).
13. **A wrong exit is guarded by one plain sentence, with the safe button as primary.**
14. **Undo feels like one click**: for us it posts a reversal, so the confirm sits in place and a toast follows.

**Where we differ from QBO (fixed parts and rulings):** no editing or deleting a posted entry from the register
(cancel-with-reversal; a row opens its document); rules never auto-post; no AI suggestions; reconcile finishes only at
zero (the gap is posted on purpose, R12); every total and difference from the server.

## Questions for Dhruv (my recommendation first) — revised after the QBO study
- **P7-Q1 Sidebar.** A new group **"Banking"**: *Bank accounts* (home, one card per account), *Reconcile*, *Bank rules*,
  *Transfers and vouchers*. Register, import and review open from an account card, as in QBO. Rec: **yes**.
- **P7-Q2 Account card figures.** *In your books ₹X* (server), *Last reconciled ₹Y on DD/MM/YY*, *N to review*.
  **No live "bank says" figure** (needs a backend change). Rec: **yes, no backend change**.
- **P7-Q3 Review queue layout (CHANGED).** Follow QBO: the row **opens inline** under itself with a
  *Match | Categorise* toggle and Post · Split · Create rule · Exclude; **Split** and **Find other matches** are full
  dialogs with the difference footer. (Before the study I recommended a side panel.) Rec: **QBO's inline row**.
- **P7-Q4 Register row.** **One 36 px row** (date, type chip, no., party, memo, money out, money in, ✓, running
  balance), clicking opens the document read-only; QBO uses two 34 px lines (68 px) and edits in place, which our
  fixed parts forbid. Rec: **one row, no in-place edit**.
- **P7-Q5 Voucher words and form.** "**Receipt voucher**" / "**Payment voucher**" (server numbers RV-, PV-), laid out
  like QBO's Bank deposit / Expense: account with its balance and date on the left, **amount large top right**, lines,
  sticky footer. Rec: **yes**.
- **P7-Q6 Live difference in Split (new).** The server previews any posting (`confirm: false` returns what it would
  post). If its reply does not already carry "split total" and "difference", add them to that read-only preview reply
  (no migration, like S42-2a), so the Split footer never adds up in the browser. Rec: **yes, if 7.0 finds it missing**.
- **Held from QBO:** "resolve the difference" lines inside Match (our match route takes documents only; a bank fee is
  posted as its own line, as in R12).

## Slices (order and parallel)

| Slice | What | Files (owner) | Waits on | Done when |
|---|---|---|---|---|
| 7.0 Contract | Read every zod body and reply shape above, incl. what the `confirm: false` preview returns (Q6). QBO study DONE 10 Dec (pass 2 + live pass with his OK: reconcile workspace, Post and Undo). Test data: HDFC October CSV from the R12 fixtures | orchestrator | his OK | contract table written into this plan |
| 7.1 Bank accounts home | `/banking`: one card per account (Q2 figures), actions Import · Review · Register · Reconcile; empty state links to the Phase 2 setup | `web/src/screens/banking/accounts/*` | 7.0 | HDFC card's books figure = the Trial Balance's HDFC figure; "to review" = pending lines in the queue |
| 7.2 Register | `/banking/:code/register`: date range and business filter, one-row grid (Q4), type chip, ✓ reconciled, running balance from the server | `web/src/screens/banking/register/*` | 7.0 | register ending balance = the card's books figure; once 7.4 and 7.6 are done on the October data, HDFC ends at **71,966** |
| 7.3 Statement import | `/banking/:code/import`: upload → inspect → map columns → preview (money in and out totals, sign check) → import → result | `web/src/screens/banking/import/*` | 7.0 | HDFC CSV: **4 lines, in 35,600, out 1,534**; importing again: **0 added, 4 already imported** |
| 7.4 Review queue | `/banking/:code/review`: tabs To review · Posted · Excluded; columns Date · Bank text · Money out · Money in · Suggestion · action verb; row opens inline (Q3): Categorise (type, party, category, memo, file) or Match (explained candidates); Split dialog and Find other matches dialog with the server difference (Q6); Transfer; Exclude; Undo / Restore; PostingConfirm for back-dated months | `web/src/screens/banking/review/*` | 7.3 data | NEFT 23,600 matched to the invoice; UPI 1,180 added as Printing 1,000 + GST 180 (PV-001); queue at zero |
| 7.5 Bank rules | `/banking/rules`: ordered list, builder panel with live match count (`/bank-rules/test`), reorder, delete; rules pre-fill only, never post | `web/src/screens/banking/rules/*` | 7.0 | a rule on "UPI" pre-fills Printing on import; nothing posts by itself |
| 7.6 Reconcile | `/banking/:code/reconcile`: setup that reads as QBO's ("Which account do you want to reconcile?", beginning shown read-only, statement end date and ending balance) → workspace with a sticky header written as QBO's equation (statement ending − cleared; cleared = beginning − N money out + N money in; **difference large and apart, live from the server**, `aria-live`), Edit info drawer, filter Money out | Money in | All, one 36 px tick list with a round tick at the right, Finish only at 0 (a "Your difference isn't ₹0.00 yet" dialog with **Go back** as primary and no adjust-and-finish), Save for later, Close without saving (one sentence on what is lost); History and report; Undo latest with a reason | `web/src/screens/banking/reconcile/*` | 7.4 | R12: difference **−354**, finish refused; bank charge 354 posted from the queue → **0**, finish; November beginning **84,066** |
| 7.7 Transfers and vouchers | Lists + small forms (Q5) + view + cancel with reason; same-account transfer blocked; PostingConfirm for back-dating | `web/src/screens/banking/money-movements/*` | 7.0 | a transfer shows on both registers; a cancelled voucher leaves both registers as before |
| 7.8 Files | `AttachmentPanel` (Phase 4) on voucher and transfer views, if the attachment allow-list takes them (checked in 7.0; if not, held like debit notes) | same folders as 7.7 | 7.7 | upload and remove on a voucher |
| 7.9 Wiring | Routes, the Banking sidebar group (Q1), "Bank accounts" link from Phase 2 setup | `web/src/app/router.tsx`, `Sidebar.tsx` (ONE owner, last: orchestrator) | 7.1–7.8 | every link leads somewhere real |

**Parallel:** 6.10 ‖ 6.11 → 7.0 → 7.1 ‖ 7.2 ‖ 7.3 ‖ 7.5 ‖ 7.7 → 7.4 → 7.6 ‖ 7.8 → 7.9. Router and sidebar are
touched only in 7.9.

## Contract (slice 7.0, read from the code 10 Dec)

All money is integer paise. Files are under `book-buddha/src/`. Every route is behind sign-in. Errors are always `{ error, code, issues?, details? }` (`api/error-envelope.ts:14-21`); a refusal is HTTP 400, code `VALIDATION` unless noted; a missing id in the path is 404 `NOT_FOUND`. Only code `CONFIRMATION_REQUIRED` + `details.needs:["BACKDATED_MONTH"]` (`database/ist-date.ts:70`) is a special code: re-send with `confirmBackdatedMonth: true`. `companyId` is required on most routes.

**Bank accounts** (`api/bank-account-routes.ts`; view `banking/bank-accounts.ts:10-25`). No ledger posting.
| Route | In | Reply |
|---|---|---|
| GET /bank-accounts | q: companyId | `{bankAccounts: [{code,name,type ASSET/LIABILITY,kind CURRENT/SAVINGS/OVERDRAFT/CASH_CREDIT or null,bankName,branch,accountNumberLast4,ifsc,partOfCashManagement,sanctionedLimitPaise,active,isSystem,balancePaise}]}` (BANK seeded: kind null, isSystem true) |
| POST /bank-accounts | companyId, name, kind, code?, bankName?, branch?, accountNumberLast4?, ifsc?, partOfCashManagement?, sanctionedLimitPaise? | 201 `{bankAccount}` |
| PATCH /bank-accounts/:code | companyId + any of name, bankName, branch, accountNumberLast4, ifsc, partOfCashManagement, sanctionedLimitPaise (null clears); kind/code never change | `{bankAccount}` |
| POST /:code/deactivate, /reactivate | body companyId | `{bankAccount}` |
| GET /:code/register | q: companyId, fromDate?, toDate?, businessId? | `{account:{code,name,type,role}, openingBalancePaise, rows:[{journalLineId,journalEntryId,entryDate,sourceType,sourceId,description,businessId,isReversal,inPaise,outPaise,runningBalancePaise,reconciliationStatus null/"C"/"R"}], closingBalancePaise}` (`banking/register.ts:6-33`) |

**Statement import** (`api/statement-import-routes.ts`; 20 MB body; file is base64). Posts nothing; lines land FOR_REVIEW.
| Route | In | Reply |
|---|---|---|
| POST /bank-statements/inspect | fileName, contentBase64 | `{format CSV/JSON/XLSX, encoding, delimiter, headers[], rowCount, sampleRows:[{rowNumber,cells[]}], suggestedMap}` (`statement-import.ts:51-59`) |
| POST /preview, POST /commit | companyId, accountCode, businessId?, fileName, contentBase64, columnMap{date,description,amount?,direction?,withdrawal?,deposit?,reference?,balance?}, dateFormat YYYY-MM-DD/DD/MM/YYYY/DD-MM-YYYY | `{mode PREVIEW/COMMIT, rowsInFile, added, duplicates, failed, outcomes:[{rowNumber,status ADDED/DUPLICATE/FAILED,message?,txnDate?,amountPaise?,description?}], totalInPaise, totalOutPaise, order, balanceBreaks[], importId or null}` (`:154-178`). Preview = commit path, rolled back |
| GET /bank-statements/imports | q: companyId, accountCode | `{imports:[{id,companyId,accountCode,fileName,defaultBusinessId,rowsInFile,linesAdded,linesSkipped,importedAt}]}` |
Refusals: "The file is empty.", "contentBase64 is not valid base64.", bad column map. Sign: withdrawal = negative.

**Review queue** (`api/review-queue-routes.ts`; shapes `banking/review-queue.ts:49-137`, `statement-lines.ts:25-71`).
| Route | In | Reply / posts? |
|---|---|---|
| GET /bank-feed/lines | q: companyId, accountCode, status? (FOR_REVIEW default, ADDED, MATCHED, TRANSFERRED, EXCLUDED) | `{lines:[{line:{id,companyId,accountCode,importId,rowNumber,txnDate,description,reference,amountPaise(+in/-out),balancePaise,fingerprint,businessId,fairId,status,resolvedAt,createdAt}, links:[{lineId,journalLineId,journalEntryId,linkKind VOUCHER/PAYMENT/SUPPLIER_PAYMENT/INTERNAL_TRANSFER/EXISTING,documentId,postedByFeed,createdAt}], suggestion:{ruleId,ruleName,action ADD/TRANSFER,accountCode,businessId,fairId,partyName,memo} or null}]}`. Oldest first. No post |
| PATCH /lines/:id | businessId?, fairId? (null clears); FOR_REVIEW only | `{line}`. No post |
| GET /lines/:id/matches | - | `{documents:[{kind INVOICE/BILL,id,number,partyName,date,businessId,businessName,outstandingPaise}], postedLines:[{journalLineId,journalEntryId,entryDate,description,sourceType,businessId,amountPaise signed}]}` |
| POST /:id/add | splits[{accountCode,amountPaise>0,description?}], partyName?, narration?, paymentMode?, confirmBackdatedMonth?, confirm (required bool) | confirm false: `{confirmed:false, willPost:[{description,entryDate,lines:[{account,accountName,debitPaise,creditPaise}]}], backdated?, message?}`; true: `{confirmed:true,line,links}`. POSTS one voucher (RECEIPT if in, PAYMENT if out) |
| POST /:id/uncategorise | confirm, confirmBackdatedMonth? | same as add; posts to UNCATEGORIZED (out) / UNCATEGORIZED_INCOME (in) |
| POST /:id/transfer | otherAccountCode, paymentMode?, confirm, confirmBackdatedMonth? | same; posts an internal transfer |
| POST /:id/match | documents[{kind,id,amountPaise}] OR journalLineIds[] (exactly one, non-empty), paymentMode?, confirm?, confirmBackdatedMonth? | documents: preview/confirm as add, POSTS payments. journalLineIds: links at once, ignores `confirm`, posts nothing (status MATCHED, or TRANSFERRED if all are transfers) |
| POST /:id/exclude | reason? | `{confirmed:true,line}`. No post |
| POST /:id/undo | reason?, confirm? | preview/confirm as add; cancels what the feed posted, or just unlinks |
Refusals (message text, code VALIDATION): "This bank line is X, not FOR_REVIEW. Undo it first..." / "Choose a business for this line first." / "The splits add up to Rs A but the bank line is Rs B. They must add up to the same amount." / "Split n: the amount must be a whole number of paise above zero." / "The documents add up to ... Over-payment is not supported..." / "Money coming in can only be matched to invoices..." / "...is more than the Rs X still outstanding on it." / "Journal line n is already matched to another bank line." Cancelling a document that is linked to a bank line is refused by name (`statement-lines.ts:232`).

**Bank rules** (`api/bank-rules-routes.ts`; `banking/bank-rules.ts:15-66`). No post (pre-fill only).
| Route | In | Reply |
|---|---|---|
| GET /bank-rules | q: companyId | `{rules:[{id,companyId,name,priority,active,accountScope,direction ANY/IN/OUT,matchMode ALL/ANY,action ADD/TRANSFER,targetAccount,businessId,fairId,partyName,memo,conditions:[{field DESCRIPTION/REFERENCE/AMOUNT,operator CONTAINS/NOT_CONTAINS/EQUALS/GREATER_THAN/LESS_THAN,valueText,valuePaise}],createdAt,updatedAt}]}` |
| POST /bank-rules | companyId, name, action, targetAccount, conditions[], accountScope?, direction?, matchMode?, businessId?, fairId?, partyName?, memo? | 201 `{rule}` |
| PATCH /bank-rules/:id | companyId + any field + active? (at least one) | `{rule}` |
| DELETE /bank-rules/:id | q: companyId | `{deleted:true}` |
| POST /bank-rules/reorder | companyId, orderedIds[] | `{rules}` |
| POST /bank-rules/test | companyId, accountCode, and exactly one of ruleId / rule (draft) | `{lines:[StatementLine]}` (FOR_REVIEW lines it fits) |

**Reconciliation** (`api/reconciliation-routes.ts`; `banking/reconciliation.ts:21-79`). Posts nothing. Sign: balances are debit minus credit; an overdraft is negative.
| Route | In | Reply |
|---|---|---|
| GET /reconciliations | q: companyId, accountCode | a BARE ARRAY of headers, newest first (not wrapped) |
| POST /reconciliations | companyId, accountCode, statementEndDate (YYYY-MM-DD), statementEndingBalancePaise | 201 Detail |
| GET /:id | - | Detail |
| POST /:id/ticks | journalLineIds[] (min 1), ticked bool | Detail |
| PATCH /:id | statementEndDate?, statementEndingBalancePaise? (one required) | Detail |
| POST /:id/finish, /undo (reason required) | - | Detail |
| POST /:id/discard | - | `{discarded:true}` |
| GET /:id/report | FINISHED only | `{header, beginningBalancePaise, clearedInPaise, clearedOutPaise, endingBalancePaise, clearedLines[], unclearedLines[], changedAfterFinishing:[line+change ADDED/CANCELLED]}` |
Header = `{id,companyId,accountCode,statementEndDate,statementEndingBalancePaise,beginningBalancePaise,status IN_PROGRESS/FINISHED/UNDONE,startedAt,finishedAt,undoneAt,undoReason}`. Line = `{journalLineId,journalEntryId,entryDate,description,businessId,sourceType,sourceId,isReversal,inPaise,outPaise,ticked}`. Detail = `{header, candidates[line], clearedInPaise, clearedOutPaise, clearedBalancePaise, differencePaise}`.
Refusals: second start "X already has a reconciliation in progress..."; end date not after the last finished one; tick of a line "cannot be ticked here: ... dated after ... or is already reconciled"; undo only the latest finished one.

**Money movement** (`api/money-movement-routes.ts`; shapes `banking/vouchers.ts:30-51`, `internal-transfers.ts:19-38`). Both POST to the ledger at once (no preview).
| Route | In | Reply |
|---|---|---|
| GET /internal-transfers | q: companyId, businessId?, fromDate?, toDate? | bare array of `{id,companyId,businessId,fairId,number,transferDate,fromAccount,toAccount,amountPaise,paymentMode,paymentReference,memo,status POSTED/CANCELLED,journalEntryId,reversalEntryId,createdAt,cancelledAt,cancellationReason}` |
| POST /internal-transfers | businessId, date, fromAccount, toAccount, amountPaise, paymentMode?, paymentReference?, memo?, fairId?, confirmBackdatedMonth? | 201 transfer. Never send `number` (refused: "The app numbers this document...") |
| POST /internal-transfers/:id/cancel | reason (required) | transfer (CANCELLED); posts a reversal |
| GET /vouchers | q: companyId, kind? RECEIPT/PAYMENT, businessId?, fromDate?, toDate? | bare array of `{id,companyId,businessId,fairId,kind,number,voucherDate,moneyAccount,paymentMode,paymentReference,partyName,narration,totalPaise,status,journalEntryId,reversalEntryId,createdAt,cancelledAt,cancellationReason,lines:[{lineNo,account,amountPaise,description}]}` |
| POST /vouchers | kind, businessId, date, moneyAccount, lines[{account,amountPaise,description?}], paymentMode?, paymentReference?, partyName?, narration?, fairId?, confirmBackdatedMonth? | 201 voucher. Lines may not use CASH/BANK/RECEIVABLES/PAYABLES/CUSTOMER_CREDITS/INVENTORY/SUPPLIER_CREDITS accounts (`vouchers.ts:81-91`) |
| POST /vouchers/:id/cancel | reason | voucher; reversal |
Attachments (`attachments/attachments.ts:7-15`): allowed entityType = INVOICE, CREDIT_NOTE, PURCHASE_BILL, EXPENSE, CUSTOMER, SUPPLIER, FAIR. VOUCHER and INTERNAL_TRANSFER are NOT allowed ("Unknown attachment entity type: X.", `attachment-routes.ts:122`).

**Answers**
- Q6 (add/match preview): the reply holds only `willPost` (+ `backdated`, `message`), no split total and no difference (`review-queue.ts:66-72`, built `:199-221`). A split total that differs from the bank line is not a preview field: it is a refusal thrown inside the preview, `"The splits add up to Rs A but the bank line is Rs B..."` (`:363-367`), HTTP 400 `VALIDATION`, with no `willPost`. Match to documents likewise throws `:668-674`. Where to add a read-only `splitTotalPaise` / `differencePaise`, no migration: in `addLine` (`:409-412`) compute `sum(splits)` against `abs(line.amountPaise)` BEFORE `execute`; when `confirm !== true` and they differ, return `{confirmed:false, willPost:[], splitTotalPaise, differencePaise, message}` instead of throwing (add the two optional fields to `PreviewResult`, `:66`); when equal, merge the same two fields into the normal preview (difference 0). Same idea for `matchDocuments` (`:667`). Until then the screen can do the sum itself: it already has `line.amountPaise` from the list.
- Q-recon: GET /:id and POST /:id/ticks return the same Detail (`reconciliation.ts:361-377`, `:380-404`): `header.beginningBalancePaise`, `header.statementEndingBalancePaise`, `clearedBalancePaise` (= beginning + clearedIn - clearedOut), `differencePaise` (= statement ending - cleared, `:375`), `clearedInPaise` (sum of ticked money in), `clearedOutPaise` (ticked money out). Counts are NOT given: count ticked = `candidates.filter(l => l.ticked).length`, and per-line `inPaise`/`outPaise` are there for any other sum. Finish at a non-zero difference is NOT a special code: plain 400 `VALIDATION` (`:480-486`), message `The difference is Rs X, not zero, so this reconciliation cannot be finished. Statement Rs A against cleared Rs B. Tick the missing lines, or post the missing entry and tick it. Balances are debit minus credit...`. The screen should disable Finish when `differencePaise !== 0` and show this text on refusal.
- Q-count: no count field anywhere. Count = `GET /bank-feed/lines?companyId&accountCode` (default status FOR_REVIEW, `review-queue.ts:849`) then `.lines.length`; one call per account, each returns full lines and links. `GET /bank-accounts` has NO last-reconciled date; it has `balancePaise` (book balance) only (`bank-accounts.ts:10-25`). Last reconciled = `GET /reconciliations?...` first item with `status === "FINISHED"` (list is newest first by statementEndDate): its `statementEndDate` and `statementEndingBalancePaise`.

**Decided from the gaps (orchestrator, 10 Dec):** gap 2 → new slice **7.0b** (backend, no migration, Q6 approved): the
add/match preview returns `splitTotalPaise` and `differencePaise` instead of throwing on a mismatch while `confirm` is
false; posting still refuses a mismatch. **DONE 10 Dec** (`banking/review-queue.ts`, 5 tests): every Add and
Match-to-documents preview now carries `balanced`, `bankAmountPaise`, `allocatedPaise`, `differencePaise`
(= bank − allocated; above 0 still to split, below 0 too much); unbalanced → `willPost: []` plus the refusal words in
`message`. Same names serve the Split footer and the Find other matches footer. Gaps 1, 3 (counts of rows, not money), 4, 5, 7, 8 are handled in the screens.

**Gaps for the screens**
1. No per-account to-review count and no last-reconciled date/balance on `/bank-accounts`: the Banking home needs N+1 calls (one lines call and one reconciliations call per account) unless a read-only field set is added to `listBankAccounts`.
2. No split total / difference in the add preview (see Q6); a mismatch is an error, not a preview, so a split screen must compute the live "Left to split" itself.
3. No ticked counts in reconciliation Detail; derive from `candidates`.
4. `GET /reconciliations`, `/internal-transfers` and `/vouchers` return bare arrays; the others wrap (`bankAccounts`, `lines`, `rules`, `imports`).
5. `match` with `journalLineIds` links immediately and ignores `confirm`: the screen must confirm in its own dialog first.
6. Vouchers and internal transfers cannot take attachments (not in the allowed entity types).
7. Finish refusal and every other refusal here share code `VALIDATION`: show `error` text; only back-dating has a code to branch on.
8. Bank line list has no date or text filter or paging; filter on the client.

## Held (not in this plan)
- **7.8 Files**: vouchers and transfers are not in the attachment allow-list (7.0, `attachments.ts:7-15`); held like debit notes.
- **Slice 4**: bank line → customer or supplier refund, and excess kept as credit (needs slice 3 first).
- A live "bank says" balance on the account card (backend change; see Q2).
- Reconciliation report export (no backend export for it yet; the report can be printed).

## Every slice follows
Contract first → layout (UI plan B + QBO) → states → words (`design:ux-copy`) → build → tests (component, integration
against the real API, browser 1280/1024, keyboard only) → orchestrator browser check with screenshots → his acceptance
against his hand figures (red = stop) → local commit announced by explicit paths. Standards: UI-BUILD-GUIDE §17,
Impeccable and Unslop signs, WCAG 2.2 AA, S19-1 (₹ Indian grouping, brackets for negatives), money only from the server.
Worker briefs restate: CBM first, no new context files, never touch secrets, only the folder named.
