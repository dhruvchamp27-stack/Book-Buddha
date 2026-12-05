# AppFolio — public pages raw notes (2 Dec 2026)
Scope: public marketing pages only (no login). The product UI is seen only as marketing mock-ups,
so treat it as "how they want it to look", not as tested behaviour.

## Site shell (marketing)
- Top strip: one promo line + bold link ("Explore the model.") · right: Login · Contact Us.
- Main nav: Products ▾ · Why AppFolio ▾ · Resources ▾ · Pricing · search icon · dark pill CTA "Book a Free Demo".
- Footer: 5 columns (Product / Solutions / Pricing / Our Company / Resources / Why AppFolio / Login). Login column lists
  SIX separate portals (Property Manager, Investment Manager, FolioSpace resident, Owner, Vendor, Investor) ⇒ one
  product, a portal per audience.
- External links marked with a ↗ icon and "(opens in a new tab)" screen-reader text — good accessibility habit.
- 404 page: "Page not found" + one plain sentence + "Try searching here" box + full footer ⇒ a dead end still offers a way on.
- Sticky in-page section tabs (Features · Our Customers · Partners · Value · Service) that stick under the header while scrolling.

## Accounting & Reporting page (product mock-ups)
- Budget forecast card: filters Property · Fiscal Year · Forecast; "Original / Current" versions; rows by GL Account.
  ⇒ a budget has versions; compare original vs current.
- Payables BILL DETAILS (Realm-X "Accounting Performer"): header with status pill "Pending Approval"; fields Payee,
  Reference, Cash Account "1150-1 Operating Cash" (number + name), Approval Step, Last Approved, Invoice Date, Total;
  an INLINE AUDIT LOG on the same card: "Created by Accounting Performer on 06/01/26 · Pending Approval / Accountant".
  ⇒ STRONG idea for us: every document shows its own short history (who / what / when) right on the page,
  fed from our tamper-evident audit log.
- Reimbursables dashboard: big total "$2,650 total reimbursable", "7 bills to create" as an action count,
  Due From / Due To split. ⇒ count-as-action pattern (same as QBO "24 to review").
- Owners & Financials: owner percentage splits per property, Distributions, Reporting.
- Credit Card Accounts: card list with Active / Inactive pills; Account Information block shows the linked
  Liability GL Account ⇒ show the ledger account behind every money account.
- Feature list worth noting: bank reconciliation via bank feed, late fees, CAM, eCheck, unified chart of accounts,
  reimbursable expenses, corporate accounting.

## /ai (Realm-X)
- Chat mock: user bubble "Email box score" → assistant "Review and submit" (a form card "Email Box Score Report":
  Property or Group, Date Range *) → confirmation bubble "✓ Box Score Report Submitted".
  ⇒ AI never acts silently: it prepares a pre-filled form, the human reviews and submits.
- Three-tab explainer (Realm-X · Flows · Performers) with left-side vertical tab list, active tab underlined.
- Five stated AI principles: Fairness, Reliability, Privacy & Security, Transparency, Accountability.
- Testimonials carousel with "Slide 1 of 3" and ‹ › controls; big stat ring "56%".

## /investment-manager
- Dashboard mock: icon-only left rail (collapsed sidebar), avatar top-right, title "Dashboard".
  Cards: Portfolio Summary (6 big counts, label under each), Portfolio Value (two donut rings with $180M / $260M
  in the centre — abbreviated millions), Distributions (bar chart), Tasks (Due · Assigned To · Actions table).
- Distributions History chart: stacked bars + hover tooltip "Distributions: $300K · Return of Capital: $25K".
- Waterfall Distributions card: currency input "$ 1,000,000" (prefix symbol, thousands separators while typing) + [Calculate].
- Signature Tracking card: "Agreement 2 of 2" + green tick / pending ring ⇒ progress as "n of m".
- Investor Portal: on-demand documents (K-1s, reports), contributions & distributions, ACH, mobile app.

## Lessons for Book Buddha (AppFolio)
1. Inline per-document audit trail (who/when/status) — we already have the audit log; surface it on each document.
2. Status pills for lifecycle (Pending Approval, Active/Inactive) — short, coloured, consistent.
3. Show account number + name together for ledger accounts ("1150-1 Operating Cash").
4. Action counts as entry points ("7 bills to create").
5. AI / automation = suggest + pre-fill, human confirms. Never silent posting.
6. Amount inputs: currency prefix outside the digits, thousands separators as you type.
7. Large summaries abbreviate ($180M, $300K) only on dashboards/charts, never in ledgers or reports.
8. One product, separate audience views (owner/vendor/investor portals) ⇒ for us later: a fair-organiser or
   customer statement view, not now.
9. Friendly 404 / empty state that offers a next step.
