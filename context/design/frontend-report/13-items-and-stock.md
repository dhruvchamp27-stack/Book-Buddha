# Group 13 — Items and stock

Source: app-flow §4.1–4.4; PRD §5.4; rulings S10-4 (stock write-down and reversal), Q15 (how stock may come in), R4c (stock posts to the books), S18-2 (Inactive). "server.ts" = `book-buddha/src/api/server.ts`. Current prototype = `App.tsx`: an "Item" dropdown, an "Add stock" card with a stock table, and an "Inventory & the ledger" tie-out card. There is no item list or item form.

## Group intro

| Id | Screen | Purpose | Backend status |
|---|---|---|---|
| S13.1 | Item list | Browse the catalogue with stock and low-stock flag | built (`GET /items`, `GET /inventory/stock`) |
| S13.2 | Create / edit item | Add or change an item | partial (core fields built; image, custom fields, supplier price list, duplicate-key warning not built) |
| S13.3 | Stock in / adjustment | Add opening stock or correct stock upward | built (OPENING, ADJUSTMENT only) |
| S13.4 | Low-stock alerts | Show items at or below their reorder level | built (`GET /reports/low-stock`) |
| S13.5 | Stock write-down and reversal | Take stock out by hand (shrinkage, breakage) and undo a hand entry | built (S10-4) |
| S13.6 | Stock vs accounts check | Tie-out of stock value to the Inventory account, with backfill | built; screen placement OPEN |

Cross-cutting facts:
- Stock enters only by a purchase bill (groups 20–25), opening stock, or a stock adjustment (Q15). The prototype's "Purchase without a bill" option is not accepted by the server (`stockMovementInput.movementType` is OPENING or ADJUSTMENT only, server.ts); it must be dropped.
- Stock leaves by a sale (finalised invoice, FIFO cost), a write-down, or a purchase return.
- Negative stock is blocked. A draft reserves stock (app-flow §4 note).
- Money is integer paise in the API; screens show rupees. Unit cost may carry paise.

---

## S13.1 — Item list
> The catalogue: every item with price and, for tracked items, the stock on hand.

### 1. Where it sits
| Item | Detail | Tag |
|---|---|---|
| Nav | Sidebar → Items | SPEC §2.3; PROPOSAL (label) |
| Route | `/items` | PROPOSAL |
| Entry | Sidebar; ItemPicker "see all"; low-stock link | SPEC §4.1 |
| Exit | Row opens S13.2; "New item" opens S13.2; "Stock" actions open S13.3 / S13.5 | SPEC §4.1 |

### 2. Backend reality
| Need | Route (file) | Status | Tag |
|---|---|---|---|
| Items | `GET /items?companyId=&activeOnly=` (server.ts) | built | BUILT |
| Stock quantity and value | `GET /inventory/stock` (server.ts) | built | BUILT |
| Low-stock flag | `GET /reports/low-stock` | built | BUILT |
| Search / filter | none; in browser | partial | PROPOSAL |
| Export | export-routes.ts | groups 20–25 | covered in groups 20–25 |
Current prototype: "Item" dropdown in App.tsx and a stock table (Item, Quantity, Value) under "Add stock".

### 3. Layout
| Region | Contents | Components | Tag |
|---|---|---|---|
| Header | "Items", New item, menu: Export, Stock adjustment, Write down stock | PageHeader | SPEC §4.1 |
| Filters | Search, Tracked/Not tracked, Low stock only, Active/Inactive | FilterBar | SPEC §4.1; S18-2 |
| Table | Name, Unit, Selling price, MRP, Stock qty, Stock value, Low-stock chip, Status | DataTable, MoneyText, StatusChip | SPEC §4.1; BUILT |

### 4. Build steps
| Step | What we build | Done when | Tag |
|---|---|---|---|
| 1 | Header, empty state "No items yet — add your first" | Fresh company shows it | SPEC §4.1 |
| 2 | Table from `GET /items` joined with `GET /inventory/stock` by item id | Qty and value show for tracked items | BUILT |
| 3 | Low-stock chip using `GET /reports/low-stock` | Chip on items at or below threshold | BUILT |
| 4 | Search and filters | Narrowing works | PROPOSAL |
| 5 | Row menu: Edit, Add stock, Write down, Make inactive | Opens right screen | SPEC §4.1 |

### 5. Columns
| Column | Component | Rules | Tag |
|---|---|---|---|
| Name | link | | BUILT |
| Unit | text | from user list (Settings) | BUILT (`unit` free text) |
| Selling price | MoneyText | optional | BUILT |
| MRP | MoneyText | optional | BUILT |
| Stock qty | number | blank for untracked | BUILT |
| Stock value | MoneyText | FIFO value | BUILT |
| Low stock | StatusChip | at or below reorder level | BUILT |
| Status | StatusChip | Active/Inactive | SPEC S18-2 |

### 6. Interactions
| Action | What happens | Feedback | Tag |
|---|---|---|---|
| Click name | Edit | none | SPEC |
| Add stock | Opens S13.3 with item preset | none | SPEC §4.1 |
| Make inactive | Refused while stock on hand, draft or quotation uses it | reason list | SPEC S18-2(a) |

### 7. States
| State | What shows | Tag |
|---|---|---|
| Loading | skeleton | SPEC |
| Empty | "No items yet — add your first" | SPEC |
| Error | retry | SPEC |

### 8. Testing checklist
| # | Check | Expected | Kind |
|---|---|---|---|
| 1 | Fresh company | Empty message | visual |
| 2 | Tracked item with 10 in stock | Qty 10 and value shown | action |
| 3 | Untracked item | No qty, no value | edge |
| 4 | Item at reorder level | Low-stock chip | edge |
| 5 | Sell some, reload | Qty drops | action |
| 6 | Search by partial name | Matches | action |
| 7 | Stock value total vs Inventory Valuation report | Same | action |
| 8 | Price alignment right, decimals two | Consistent | visual |

### 9. Open questions
| # | Question | Why | Options |
|---|---|---|---|
| O13.1 | Show stock value column to every user? | Cost is sensitive | always / hidden by default |

---

## S13.2 — Create / edit item
> Adds a book/magazine/product, or edits one. Only the name is required.

### 1. Where it sits
| Item | Detail | Tag |
|---|---|---|
| Route | `/items/new`, `/items/:id` | PROPOSAL |
| Entry | S13.1; ItemPicker "create new" (Sheet) inside invoice lines | SPEC §4.2 |
| Exit | Save; "Save and add another" | SPEC §4.2 |

### 2. Backend reality
| Need | Route (file) | Status | Tag |
|---|---|---|---|
| Create | `POST /items` (`itemInput`: name, unit, trackStock, description, sellingPricePaise, costPricePaise, mrpPaise, reorderThreshold) | built | BUILT |
| Edit | `PATCH /items/:id` (null clears; name, unit, description, prices, reorderThreshold) | built | BUILT |
| Activate/deactivate | `POST /items/:id/active` | built as a flag (R14 not built) | BUILT; S18-2 |
| Track stock Yes to No blocked while stock remains | not seen; `trackStock` is not in the patch schema | not built | OPEN (O13.3) |
| Duplicate-key warning (e.g. ISBN) | none | not built | OPEN |
| Image, custom fields, linked accounts, per-supplier price list | none | not built | OPEN |
Current prototype: item created by name only inside `submitSetup`.

### 3. Layout
| Region | Contents | Components | Tag |
|---|---|---|---|
| Header | Title, Save, Save and add another, Cancel, gear icon | PageHeader | SPEC §4.2 |
| Basics | Name, Description, Unit | Form | SPEC §4.2; BUILT |
| Prices | Selling price, Cost, MRP | MoneyInput | SPEC §4.2; BUILT |
| Stock | Track stock switch, Reorder level | Switch, Input | SPEC §4.2; BUILT |
| Extras | Image, custom fields (ISBN), supplier prices | AttachmentDropzone, Form | SPEC §4.2; not built |

### 4. Build steps
| Step | What we build | Done when | Tag |
|---|---|---|---|
| 1 | Name required; rest optional | Name only saves | SPEC §4.2 |
| 2 | Wire create and edit | Item shows in S13.1 | BUILT |
| 3 | Track-stock switch with plain help text | Choice saved at create | BUILT |
| 4 | Lock the switch when stock exists | Switch disabled with reason | SPEC §4.2; OPEN backend |
| 5 | Duplicate warning on name | Suggest existing, allow override | SPEC §4.2; OPEN backend |
| 6 | Save and add another | Form clears | SPEC §4.2 |

### 5. Fields
| Field | Component | Rules | Tag |
|---|---|---|---|
| Name | Input | Required | SPEC; BUILT |
| Unit | Combobox | Required by server (`unit`); list from Settings | BUILT; OPEN default (O13.2) |
| Description | Textarea | optional | BUILT |
| Selling price | MoneyInput | not negative | BUILT |
| Cost price | MoneyInput | not negative | BUILT |
| MRP | MoneyInput | not negative; shown on invoice lines | SPEC §5.2; BUILT |
| Track stock | Switch | Yes or No | SPEC; BUILT (create only) |
| Reorder level | Input | whole number; business-wide fallback in spec | SPEC §4.4; BUILT (per item only) |

### 6. Interactions
| Action | What happens | Feedback | Tag |
|---|---|---|---|
| Save | Create/update | Toast | BUILT |
| Duplicate name | Warn, allow | DuplicateWarning | SPEC §4.2 |
| Track stock off with stock | Blocked "Reduce stock to 0 first" | Alert | SPEC §4.2 |

### 7. States
| State | What shows | Tag |
|---|---|---|
| Saving | "Saving…" | SPEC |
| Error | retry | SPEC |
| Inactive | read-only banner | SPEC S18-2 |

### 8. Testing checklist
| # | Check | Expected | Kind |
|---|---|---|---|
| 1 | Save with name only | Saved, unit default applied (check) | action |
| 2 | Blank name | Blocked | error |
| 3 | Negative price | Refused | error |
| 4 | Track stock Yes, add opening stock, switch to No | Blocked | edge |
| 5 | Same name as existing | Warning, allowed | edge |
| 6 | Price 10.5 | Saved as 10.50 | edge |
| 7 | Edit price, old invoices | Unchanged | edge |
| 8 | Save and add another | Fresh form | action |

### 9. Open questions
| # | Question | Why | Options |
|---|---|---|---|
| O13.2 | Unit is required by the server but app-flow lists it as optional | Form default | default "Nos" / force choice |
| O13.3 | Track stock change rule needs backend | Server patch ignores it | add rule / leave fixed at create |
| O13.4 | Which custom fields and duplicate keys (ISBN) first? | Not built | defer |

---

## S13.3 — Stock in / adjustment
> Records stock held at the start (opening) or a recount that found more. Purchases come in through a purchase bill, not here.

### 1. Where it sits
| Item | Detail | Tag |
|---|---|---|
| Route | `/stock/add` or Sheet from S13.1 | PROPOSAL |
| Entry | S13.1 row menu / header menu | SPEC §4.3 |
| Exit | Back to S13.1 | PROPOSAL |

### 2. Backend reality
| Need | Route (file) | Status | Tag |
|---|---|---|---|
| Add stock | `POST /inventory/movements` {itemId, quantity, unitCostPaise, movementType OPENING/ADJUSTMENT, fairId?, businessId?, occurredOn?, confirmBackdatedMonth?} (server.ts) | built | BUILT |
| History | `GET /inventory/movements?itemId=` | built | BUILT |
| Purchase stock-in | purchase bill routes (`POST /purchase-bills`) | groups 20–25 | covered in groups 20–25 |
| Supplier on a stock entry | none on this route | not built | OPEN |
Current prototype: "Add stock" card with Item, Why (Opening, Adjustment, Purchase without a bill), Quantity, Unit cost, Dated, a line saying what it will post, and the result (`submitStockMovement`).

### 3. Layout
| Region | Contents | Components | Tag |
|---|---|---|---|
| Form | Item (tracked only), Why, Quantity, Unit cost, Date, Business, Fair tag | ItemPicker, Select, MoneyInput, DateInput | SPEC §4.3; PROTO |
| Preview line | "This will add 10 books worth ₹2,500 to Inventory" in plain words | Alert | PROTO (`stockPostingWords`) |
| Footer | Save, Cancel | Button | SPEC §4.3 |

### 4. Build steps
| Step | What we build | Done when | Tag |
|---|---|---|---|
| 1 | Form and live preview line | Preview updates | PROTO |
| 2 | Wire to `POST /inventory/movements` | Stock table changes | BUILT |
| 3 | BackdateConfirm when date is an earlier month | Dialog appears | BUILT; Q12 |
| 4 | Remove "Purchase without a bill" option; add link "Bought stock? Use a purchase bill" | Option gone | SPEC Q15 |
| 5 | Business chooser when more than one business | Required if ambiguous | BUILT (`businessId` optional only when one) |

### 5. Fields
| Field | Component | Rules | Tag |
|---|---|---|---|
| Item | ItemPicker | tracked items only | PROTO |
| Why | RadioGroup | Opening stock, Adjustment (recount found more) | BUILT |
| Quantity | Input | whole number, more than 0 | BUILT |
| Unit cost | MoneyInput | 0 or more | BUILT |
| Date | DateInput | defaults to TodayBadge date | BUILT; S17-13 |
| Fair | Select | optional tag | SPEC §4.3; BUILT |

### 6. Interactions
| Action | What happens | Feedback | Tag |
|---|---|---|---|
| Save | Adds stock layer, posts entry | "Stock added and posted: ₹x" | BUILT; PROTO |
| Date in locked year | Refused | LockedPeriodBanner | BUILT |
| Zero quantity | Blocked | field error | SPEC §4.3 |

### 7. States
| State | What shows | Tag |
|---|---|---|
| Saving | "Saving…" | SPEC |
| Incomplete row | blocked | SPEC §4.3 |

### 8. Testing checklist
| # | Check | Expected | Kind |
|---|---|---|---|
| 1 | Opening 10 at ₹250 | Stock 10, value ₹2,500 | action |
| 2 | Compare Inventory account (S13.6) | Agrees | action |
| 3 | Quantity 0 or negative | Blocked | error |
| 4 | Untracked item not selectable | Not in list | edge |
| 5 | Earlier-month date | Back-date confirm | edge |
| 6 | Locked year date | Refused | error |
| 7 | Two businesses, no business chosen | Asked | edge |
| 8 | Preview wording uses no debit/credit | Plain words | visual |

### 9. Open questions
| # | Question | Why | Options |
|---|---|---|---|
| O13.5 | Supplier and lot on a manual stock entry (app-flow §4.3 lists supplier optional) | Backend has no field | add / bill only |
| O13.6 | Can an Adjustment reduce stock? Today only upward; downward is S13.5 | One screen or two | keep two |

---

## S13.4 — Low-stock alerts
> Lists items at or below their reorder level so the owner can restock before a fair.

### 1. Where it sits
| Item | Detail | Tag |
|---|---|---|
| Route | `/items?filter=low` and Dashboard list | PROPOSAL |
| Entry | Dashboard (option C), S13.1 chip | SPEC §4.4 |
| Exit | Open item to restock | SPEC §4.4 |

### 2. Backend reality
| Need | Route (file) | Status | Tag |
|---|---|---|---|
| Items at or below level | `GET /reports/low-stock` (server.ts) | built | BUILT |
| Per-item level | `reorderThreshold` on item | built | BUILT |
| Business-wide fallback and on/off setting | Settings | not built | OPEN (groups 20–25 settings) |
Current prototype: none.

### 3. Layout
| Region | Contents | Components | Tag |
|---|---|---|---|
| Table | Item, Stock, Level, Shortfall, "Restock" | DataTable | SPEC §4.4 |
| Banner on S13.1 | "5 items are low" | Alert | PROPOSAL |

### 4. Build steps
| Step | What we build | Done when | Tag |
|---|---|---|---|
| 1 | Table bound to report | Low items appear | BUILT |
| 2 | Restock button opens S13.3 | Item preset | SPEC §4.4 |
| 3 | Empty state "Nothing low" | Shown when none | SPEC §4.4 |

### 5. Columns
| Column | Component | Rules | Tag |
|---|---|---|---|
| Item, Stock, Level | text | | BUILT |

### 6. Interactions
| Action | What happens | Feedback | Tag |
|---|---|---|---|
| Restock | Opens stock-in or new purchase bill | none | SPEC §4.4 |

### 7. States
| State | What shows | Tag |
|---|---|---|
| Empty | "Nothing low" | SPEC |
| Loading/Error | standard | SPEC |

### 8. Testing checklist
| # | Check | Expected | Kind |
|---|---|---|---|
| 1 | Level 5, stock 5 | Listed (at or below) | edge |
| 2 | Level 5, stock 6 | Not listed | edge |
| 3 | Item with no level | Never listed | edge |
| 4 | Untracked item | Never listed | edge |
| 5 | Sell down below level | Appears | action |
| 6 | Restock above level | Disappears | action |

### 9. Open questions
| # | Question | Why | Options |
|---|---|---|---|
| O13.7 | Is the alert setting global or per item, and where is the business-wide fallback set? | Backend has per-item only | Settings (B) |

---

## S13.5 — Stock write-down and reversal
> Takes stock out by hand (breakage, shrinkage) and lets a hand-entered movement or a whole write-down be reversed.

### 1. Where it sits
| Item | Detail | Tag |
|---|---|---|
| Route | Sheet from S13.1 and from the stock history | PROPOSAL |
| Entry | S13.1 menu "Write down stock" | SPEC S10-4 |
| Exit | back to list | PROPOSAL |
Note: app-flow has no screen for this; it exists because of ruling S10-4 and the built routes.

### 2. Backend reality
| Need | Route (file) | Status | Tag |
|---|---|---|---|
| Write down | `POST /inventory/write-downs` {itemId, quantity, occurredOn?, reason?, businessId?, fairId?, confirmBackdatedMonth?} (strict body) | built | BUILT |
| Reverse a hand entry or write-down | `POST /inventory/movements/:id/reverse` {reason?} | built | BUILT |
| Movement history to pick from | `GET /inventory/movements?itemId=` | built | BUILT |
Current prototype: none.

### 3. Layout
| Region | Contents | Components | Tag |
|---|---|---|---|
| Sheet | Item, Quantity, Reason, Date, Fair, preview "Removes 2 books costing ₹500 (oldest cost first)" | Sheet, Form | SPEC S10-4 |
| History tab | Movements with "Reverse" on hand-entered ones | DataTable | BUILT |

### 4. Build steps
| Step | What we build | Done when | Tag |
|---|---|---|---|
| 1 | Write-down form wired | Stock falls | BUILT |
| 2 | Refusal when more than on hand | Plain message | BUILT (S10-4) |
| 3 | Movement history with Reverse (CancelWithReversalDialog) | Reversal appears, original stays | BUILT |

### 5. Fields
| Field | Component | Rules | Tag |
|---|---|---|---|
| Item | ItemPicker | tracked | BUILT |
| Quantity | Input | more than 0, not more than on hand | BUILT |
| Reason | Textarea | up to 500 chars | BUILT |
| Date | DateInput | TodayBadge default; confirm if earlier month; FY lock checked | BUILT (Q14) |

### 6. Interactions
| Action | What happens | Feedback | Tag |
|---|---|---|---|
| Write down | One posted entry, FIFO cost | Toast "Stock reduced, ₹500 written off" | BUILT |
| Reverse | Undo with reason, nothing deleted | Toast | BUILT |

### 7. States
| State | What shows | Tag |
|---|---|---|
| Too much | refusal | BUILT |
| Locked year | banner | BUILT |
| Already reversed | button hidden | OPEN (assumed) |

### 8. Testing checklist
| # | Check | Expected | Kind |
|---|---|---|---|
| 1 | Write down 2 of 10 | Stock 8; value drops by oldest cost | action |
| 2 | Write down 11 of 10 | Refused | error |
| 3 | Reverse it | Stock back to 10; history shows both | action |
| 4 | Reverse a sale movement | Not offered (only hand entries) | edge |
| 5 | Locked year date | Refused | error |
| 6 | Profit and Loss shows the loss | Yes | action |
| 7 | Reverse twice | Second refused | error |

### 9. Open questions
| # | Question | Why | Options |
|---|---|---|---|
| O13.8 | Where does this live in the menu (item row only, or Stock page)? | Not in spec | row menu |

---

## S13.6 — Stock vs accounts check
> Shows whether the stock the app counts equals the Inventory figure in the books, and posts any missing entries.

### 1. Where it sits
| Item | Detail | Tag |
|---|---|---|
| Route | `/admin/stock-check` | PROPOSAL |
| Entry | Admin menu or Items menu | OPEN (O13.9) |
Note: not in app-flow; it is the prototype's R4c card.

### 2. Backend reality
| Need | Route (file) | Status | Tag |
|---|---|---|---|
| Stock value | `GET /reports/inventory-valuation` | built | BUILT |
| Inventory account figure | `GET /reports/trial-balance` | built | BUILT |
| Check and post missing entries | `POST /inventory/journal-backfill` {businessId, apply} (dry run unless `apply: true`) | built | BUILT |
Current prototype: card "Does the stock agree with the accounts?" with "Check only" and "Post these N entries" (`runBackfill`).

### 3. Layout
| Region | Contents | Components | Tag |
|---|---|---|---|
| Summary | Accounts say, App says, Difference | Card, MoneyText | PROTO |
| Lists | Would post / Refused and why | DataTable | PROTO |
| Buttons | Check only, Post these entries | Button | PROTO |

### 4. Build steps
| Step | What we build | Done when | Tag |
|---|---|---|---|
| 1 | Summary and Check only | Dry run lists items | PROTO; BUILT |
| 2 | Post with confirm dialog showing count and total | Entries posted once | BUILT |
| 3 | Plain wording (no debit/credit) | check | PRODUCT §9 |

### 5. Columns
| Column | Component | Tag |
|---|---|---|
| Item, Why, Dated, Qty, Value | table | PROTO |

### 6. Interactions
| Action | What happens | Feedback | Tag |
|---|---|---|---|
| Check only | Writes nothing | "Checked only" | BUILT |
| Post | Posts; locked-year ones refused and listed | Result line | BUILT |

### 7. States
| State | What shows | Tag |
|---|---|---|
| Agrees | "They agree to the paise" | PROTO |
| Differs | difference highlighted | PROTO |

### 8. Testing checklist
| # | Check | Expected | Kind |
|---|---|---|---|
| 1 | Fresh data | Agrees | visual |
| 2 | Run Check twice | Same result, nothing written | edge |
| 3 | Post, then Check | Nothing left | action |
| 4 | Entry in locked year | Refused and listed | error |
| 5 | Wording | No jargon | visual |

### 9. Open questions
| # | Question | Why | Options |
|---|---|---|---|
| O13.9 | Keep this as a user screen or retire it after data is clean? | It is a repair tool | admin only / drop |

---

## Components used
| Component | Screens | Variant |
|---|---|---|
| PageHeader, DataTable, FilterBar | S13.1, S13.4, S13.5 | |
| Form, Input, Textarea, Switch, Select, Combobox | S13.2, S13.3, S13.5 | |
| MoneyInput, MoneyText | all | |
| ItemPicker | S13.3, S13.5 | tracked-only filter |
| DateInput, BackdateConfirm | S13.3, S13.5 | |
| Sheet | S13.3, S13.5 | |
| StatusChip, Alert, Toast | all | Low-stock chip |
| CancelWithReversalDialog | S13.5 | |
| AttachmentDropzone | S13.2 | image (not built) |
| EmptyState, ErrorState, LoadingState, LockedPeriodBanner | all | |

## New components needed
| Component | Why | Tag |
|---|---|---|
| PostingPreview (plain-words "this will add X worth ₹Y") | Prototype already has one; reuse on S13.3, S13.5, S13.6 | PROPOSAL |
| DuplicateWarning | Shared with S12.2 | PROPOSAL |
