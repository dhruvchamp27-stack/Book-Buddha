# 02 — Component catalogue

Companion to `01-foundations.md`. Sources: the fixed component list; screens in the `10` to `15`, `20` and `21` files; the shadcn docs list at https://ui.shadcn.com/docs/components (checked: Accordion, Alert, Alert Dialog, Avatar, Badge, Breadcrumb, Button, Calendar, Card, Checkbox, Collapsible, Combobox, Command, Data Table, Date Picker, Dialog, Dropdown Menu, Hover Card, Input, Pagination, Popover, Progress, Radio Group, Scroll Area, Select, Separator, Sheet, Sidebar, Skeleton, Switch, Table, Tabs, Textarea, Toast, Tooltip, Empty and Field all appear; Sonner does not); 21st.dev is a shadcn-format registry (https://21st.dev, checked) whose exact items are picked at install time.

Reading notes: nothing here is installed (all installs need approval, see 01 section a). Tags: SPEC / BUILT / PROTO / PROPOSAL / OPEN. Each component has: source, variants, states, behaviour and animation, keyboard and accessibility, used on, demo, testing. Motion numbers come from 01 section b.

Coverage: this catalogue covers all twelve screen files, groups 10 to 15 and 20 to 25. New components listed at the end of each group file are included. The Used on rows and the cross-check table are built from the screen sections of those files.


---

## Group: Layout and navigation

### AppShell

| Item | Detail | Tag |
|---|---|---|
| Source | Composite; base shadcn Sidebar (https://ui.shadcn.com/docs/components/sidebar, in docs list) plus our TopBar. 21st.dev: dashboard-shell items, pick at install time. | PROPOSAL (component list; STATUS #2) |
| Variants and sizes | Expanded, collapsed (icons only), no-sidebar (login and setup) | PROPOSAL |
| States | default, collapsed, loading (skeleton page area), error (API unreachable banner) | SPEC DESIGN §8 state list; details PROPOSAL |
| Behaviour and animation | Sidebar collapse 200 ms ease-standard; page area fades 150 ms on route change (M1). Reduced motion: no movement, opacity change only or instant. | PROPOSAL (01 section b) |
| Keyboard and accessibility | Skip-to-content link first; landmarks (nav, main); focus moves to page title on route change | PROPOSAL (goal SPEC DESIGN §10) |
| Used on | S11.1 (frames all screens) | SPEC screen files 10-15, 20, 21 |
| How we will demonstrate it | A page with sidebar, top bar and a dummy list; toggle collapse; resize to laptop width | PROPOSAL (after install approval) |

| # | Check | Expected | Kind |
|---|---|---|---|
| 1 | Collapse sidebar | Icons stay, tooltips appear | action |
| 2 | Tab from page top | First stop is Skip to content | edge |
| 3 | Narrow window to 1100 px | Sidebar collapses, no sideways scroll | visual |

### SidebarNav

| Item | Detail | Tag |
|---|---|---|
| Source | shadcn Sidebar (https://ui.shadcn.com/docs/components/sidebar); 21st.dev grouped-nav items | PROPOSAL (component list; STATUS #2) |
| Variants and sizes | Item, group heading, nested item, with badge | PROPOSAL |
| States | default, hover, focus, active (current page), disabled (feature not built) | SPEC DESIGN §8 state list; details PROPOSAL |
| Behaviour and animation | Active highlight moves 150 ms; group expand 200 ms. Reduced motion: no movement, opacity change only or instant. | PROPOSAL (01 section b) |
| Keyboard and accessibility | Arrow keys move between items; Enter opens; aria-current on the current item | PROPOSAL (goal SPEC DESIGN §10) |
| Used on | S11.1 | SPEC screen files 10-15, 20, 21 |
| How we will demonstrate it | Menu with groups Sales, Money in, Purchases, Banking, Reports | PROPOSAL (after install approval) |

| # | Check | Expected | Kind |
|---|---|---|---|
| 1 | Click each item | Right page, item lit | action |
| 2 | Keyboard arrows | Move without mouse | edge |
| 3 | Screen reader | Announces current page | edge |

### TopBar

| Item | Detail | Tag |
|---|---|---|
| Source | Composite of shadcn Button, DropdownMenu, Avatar, Command | PROPOSAL (component list; STATUS #2) |
| Variants and sizes | Standard; with LockedPeriodBanner below | PROPOSAL |
| States | default, loading (switcher skeleton) | SPEC DESIGN §8 state list; details PROPOSAL |
| Behaviour and animation | None beyond children | PROPOSAL (01 section b) |
| Keyboard and accessibility | Tab order: switcher, search, TodayBadge, user menu | PROPOSAL (goal SPEC DESIGN §10) |
| Used on | S11.1 | SPEC screen files 10-15, 20, 21 |
| How we will demonstrate it | Bar with switcher, search, badge, user menu | PROPOSAL (after install approval) |

| # | Check | Expected | Kind |
|---|---|---|---|
| 1 | Open user menu | Sign out present | action |
| 2 | Long company name | Truncates with tooltip | visual |
| 3 | Tab order | Left to right | edge |

### CompanySwitcher

| Item | Detail | Tag |
|---|---|---|
| Source | Composite: shadcn Popover + Command (https://ui.shadcn.com/docs/components/popover, https://ui.shadcn.com/docs/components/command) | PROPOSAL (component list; STATUS #2) |
| Variants and sizes | One business, All businesses, single business (no menu) | PROPOSAL |
| States | default, hover, focus, open, disabled (while saving), loading | SPEC DESIGN §8 state list; details PROPOSAL |
| Behaviour and animation | Popover opens 150 ms ease-out. Reduced motion: no movement, opacity change only or instant. | PROPOSAL (01 section b) |
| Keyboard and accessibility | Enter opens; type to filter; Esc closes; selection announced | PROPOSAL (goal SPEC DESIGN §10) |
| Used on | S11.2 | SPEC screen files 10-15, 20, 21 |
| How we will demonstrate it | Switch between three businesses and All | PROPOSAL (after install approval) |

| # | Check | Expected | Kind |
|---|---|---|---|
| 1 | Pick a business | Lists reload, choice remembered | action |
| 2 | Pick All | Banner 'Showing all businesses' | edge |
| 3 | Type to filter | List narrows | action |

### PageHeader

| Item | Detail | Tag |
|---|---|---|
| Source | Composite: title, primary Button, DropdownMenu | PROPOSAL (component list; STATUS #2) |
| Variants and sizes | With breadcrumb, with status chip, with secondary menu | PROPOSAL |
| States | default, loading (title skeleton) | SPEC DESIGN §8 state list; details PROPOSAL |
| Behaviour and animation | None | PROPOSAL (01 section b) |
| Keyboard and accessibility | Primary action reachable by Tab; menu by Enter | PROPOSAL (goal SPEC DESIGN §10) |
| Used on | S12.1, S13.1, S14.1, S15.3, S20.x, S21.x and all list and detail screens | SPEC screen files 10-15, 20, 21 |
| How we will demonstrate it | Header in each combination | PROPOSAL (after install approval) |

| # | Check | Expected | Kind |
|---|---|---|---|
| 1 | One primary button only | Rule held | visual |
| 2 | Menu by keyboard | Works | action |
| 3 | Long title | Wraps or truncates cleanly | visual |

### Sidebar

| Item | Detail | Tag |
|---|---|---|
| Source | shadcn Sidebar (https://ui.shadcn.com/docs/components/sidebar) | PROPOSAL (component list; STATUS #2) |
| Variants and sizes | Collapsible, icon-only (mobile drawer not used in v1) | PROPOSAL |
| States | default, collapsed | SPEC DESIGN §8 state list; details PROPOSAL |
| Behaviour and animation | 200 ms width change. Reduced motion: no movement, opacity change only or instant. | PROPOSAL (01 section b) |
| Keyboard and accessibility | Keyboard toggle (shadcn default shortcut; confirm) | PROPOSAL (goal SPEC DESIGN §10) |
| Used on | S11.1 via AppShell | SPEC screen files 10-15, 20, 21 |
| How we will demonstrate it | See AppShell | PROPOSAL (after install approval) |

| # | Check | Expected | Kind |
|---|---|---|---|
| 1 | Toggle | Collapses | action |
| 2 | Reload | State remembered | edge |
| 3 | Focus ring | Visible | visual |

### Breadcrumb

| Item | Detail | Tag |
|---|---|---|
| Source | shadcn Breadcrumb (https://ui.shadcn.com/docs/components/breadcrumb) | PROPOSAL (component list; STATUS #2) |
| Variants and sizes | Default, with ellipsis for long trails | PROPOSAL |
| States | default, hover, focus, current | SPEC DESIGN §8 state list; details PROPOSAL |
| Behaviour and animation | None | PROPOSAL (01 section b) |
| Keyboard and accessibility | Links by Tab; current page is not a link | PROPOSAL (goal SPEC DESIGN §10) |
| Used on | S11.1 (deep pages such as statements and bill detail) | SPEC screen files 10-15, 20, 21 |
| How we will demonstrate it | Three-level trail | PROPOSAL (after install approval) |

| # | Check | Expected | Kind |
|---|---|---|---|
| 1 | Click parent | Goes there | action |
| 2 | Current item | Not clickable | edge |
| 3 | Long trail | Ellipsis menu | visual |

### Tabs

| Item | Detail | Tag |
|---|---|---|
| Source | shadcn Tabs (https://ui.shadcn.com/docs/components/tabs) | PROPOSAL (component list; STATUS #2) |
| Variants and sizes | Line style (detail pages), pill style (small switches) | PROPOSAL |
| States | default, hover, focus, active, disabled, loading (per-tab skeleton) | SPEC DESIGN §8 state list; details PROPOSAL |
| Behaviour and animation | Underline slides 150 ms ease-standard; content fades 100 ms. Reduced motion: no movement, opacity change only or instant. | PROPOSAL (01 section b) |
| Keyboard and accessibility | Arrow keys between tabs, Home/End; panel labelled | PROPOSAL (goal SPEC DESIGN §10) |
| Used on | S12.3 (5 tabs), S10.4, S10.7, S14.3, S21.4, S21.5 | SPEC screen files 10-15, 20, 21 |
| How we will demonstrate it | Customer-style five tabs with counts | PROPOSAL (after install approval) |

| # | Check | Expected | Kind |
|---|---|---|---|
| 1 | Arrow keys | Move and select | action |
| 2 | Reload on a tab | Same tab opens | edge |
| 3 | Empty tab | EmptyState shown | visual |

### Separator

| Item | Detail | Tag |
|---|---|---|
| Source | shadcn Separator (https://ui.shadcn.com/docs/components/separator) | PROPOSAL (component list; STATUS #2) |
| Variants and sizes | Horizontal, vertical | PROPOSAL |
| States | default | SPEC DESIGN §8 state list; details PROPOSAL |
| Behaviour and animation | None | PROPOSAL (01 section b) |
| Keyboard and accessibility | Decorative, hidden from screen readers | PROPOSAL (goal SPEC DESIGN §10) |
| Used on | Inside menus and cards (no screen uses it alone) | SPEC screen files 10-15, 20, 21 |
| How we will demonstrate it | Lines in a menu and a card | PROPOSAL (after install approval) |

| # | Check | Expected | Kind |
|---|---|---|---|
| 1 | Line contrast | Visible but quiet | visual |
| 2 | Dark mode | Still visible | visual |
| 3 | Screen reader | Ignored | edge |

### ScrollArea

| Item | Detail | Tag |
|---|---|---|
| Source | shadcn Scroll Area (https://ui.shadcn.com/docs/components/scroll-area) | PROPOSAL (component list; STATUS #2) |
| Variants and sizes | Vertical, horizontal | PROPOSAL |
| States | default, hover (scrollbar appears) | SPEC DESIGN §8 state list; details PROPOSAL |
| Behaviour and animation | Scrollbar fades 150 ms. Reduced motion: no movement, opacity change only or instant. | PROPOSAL (01 section b) |
| Keyboard and accessibility | Keyboard scroll works; focusable when scrollable | PROPOSAL (goal SPEC DESIGN §10) |
| Used on | Inside Sheet and wide DataTable (no screen names it) | SPEC screen files 10-15, 20, 21 |
| How we will demonstrate it | A long list in a Sheet | PROPOSAL (after install approval) |

| # | Check | Expected | Kind |
|---|---|---|---|
| 1 | Mouse wheel | Scrolls | action |
| 2 | Arrow keys | Scroll | edge |
| 3 | Scroll feel | Not hijacked | visual |


---

## Group: Buttons and menus

### Button

| Item | Detail | Tag |
|---|---|---|
| Source | shadcn Button (https://ui.shadcn.com/docs/components/button) | PROPOSAL (component list; STATUS #2) |
| Variants and sizes | Primary, secondary, ghost, destructive, link; sizes sm, md, lg; with icon | PROPOSAL |
| States | default, hover, focus, active, disabled, loading (spinner, width kept) | SPEC DESIGN §8 state list; details PROPOSAL |
| Behaviour and animation | Colour change 100 ms. Reduced motion: no movement, opacity change only or instant. | PROPOSAL (01 section b) |
| Keyboard and accessibility | Enter and Space; visible focus ring; loading sets aria-busy | PROPOSAL (goal SPEC DESIGN §10) |
| Used on | Every screen | SPEC screen files 10-15, 20, 21 |
| How we will demonstrate it | All variants, light and dark | PROPOSAL (after install approval) |

| # | Check | Expected | Kind |
|---|---|---|---|
| 1 | One primary per screen | Rule held | visual |
| 2 | Double-click Save | Second click ignored while loading | edge |
| 3 | Disabled button | Reason in tooltip | visual |

### IconButton

| Item | Detail | Tag |
|---|---|---|
| Source | shadcn Button, size icon | PROPOSAL (component list; STATUS #2) |
| Variants and sizes | Ghost, outline; 32 and 40 px | PROPOSAL |
| States | default, hover, focus, active, disabled | SPEC DESIGN §8 state list; details PROPOSAL |
| Behaviour and animation | As Button | PROPOSAL (01 section b) |
| Keyboard and accessibility | Must carry an accessible label | PROPOSAL (goal SPEC DESIGN §10) |
| Used on | Row menus, S13.1, S14.2 (remove line), S11.1 | SPEC screen files 10-15, 20, 21 |
| How we will demonstrate it | Row of icon buttons with tooltips | PROPOSAL (after install approval) |

| # | Check | Expected | Kind |
|---|---|---|---|
| 1 | Label for screen reader | Present | edge |
| 2 | Hit area | At least 24 px | visual |
| 3 | Tooltip on hover and focus | Shows | action |

### DropdownMenu

| Item | Detail | Tag |
|---|---|---|
| Source | shadcn Dropdown Menu (https://ui.shadcn.com/docs/components/dropdown-menu) | PROPOSAL (component list; STATUS #2) |
| Variants and sizes | Plain, with checkboxes (column show/hide), with destructive item, with submenu | PROPOSAL |
| States | default, hover, focus, open, disabled item | SPEC DESIGN §8 state list; details PROPOSAL |
| Behaviour and animation | Open 150 ms ease-out, scale 0.98 to 1 and fade. Reduced motion: no movement, opacity change only or instant. | PROPOSAL (01 section b) |
| Keyboard and accessibility | Arrows, type-ahead, Esc; focus returns to trigger | PROPOSAL (goal SPEC DESIGN §10) |
| Used on | S12.1, S13.1, S14.1, S14.3, S11.1 user menu, ExportMenu, ColumnPrefsMenu | SPEC screen files 10-15, 20, 21 |
| How we will demonstrate it | Menu with all item types | PROPOSAL (after install approval) |

| # | Check | Expected | Kind |
|---|---|---|---|
| 1 | Keyboard only | Reachable and closable | action |
| 2 | Destructive item | Looks different, asks to confirm | visual |
| 3 | Esc | Focus returns | edge |

### Command

| Item | Detail | Tag |
|---|---|---|
| Source | shadcn Command (https://ui.shadcn.com/docs/components/command); 21st.dev command-palette items | PROPOSAL (component list; STATUS #2) |
| Variants and sizes | Palette (Ctrl+K), inline list inside Combobox or Popover | PROPOSAL |
| States | default, empty (no results), loading | SPEC DESIGN §8 state list; details PROPOSAL |
| Behaviour and animation | Open 150 ms. Reduced motion: no movement, opacity change only or instant. | PROPOSAL (01 section b) |
| Keyboard and accessibility | Type to filter, arrows, Enter; announces result count | PROPOSAL (goal SPEC DESIGN §10) |
| Used on | S11.1 global search (OPEN O11.2), CompanySwitcher, PartyPicker, ItemPicker | SPEC screen files 10-15, 20, 21 |
| How we will demonstrate it | Palette finding customers and items | PROPOSAL (after install approval) |

| # | Check | Expected | Kind |
|---|---|---|---|
| 1 | Ctrl+K | Opens | action |
| 2 | No match | Plain empty message | edge |
| 3 | Result count | Read out | edge |

### Tooltip

| Item | Detail | Tag |
|---|---|---|
| Source | shadcn Tooltip (https://ui.shadcn.com/docs/components/tooltip) | PROPOSAL (component list; STATUS #2) |
| Variants and sizes | Default, with shortcut hint | PROPOSAL |
| States | hover, focus | SPEC DESIGN §8 state list; details PROPOSAL |
| Behaviour and animation | Delay 400 ms in, 100 ms out; fade 100 ms. Reduced motion: no movement, opacity change only or instant. | PROPOSAL (01 section b) |
| Keyboard and accessibility | Shows on keyboard focus; Esc hides | PROPOSAL (goal SPEC DESIGN §10) |
| Used on | IconButton, collapsed sidebar, disabled buttons | SPEC screen files 10-15, 20, 21 |
| How we will demonstrate it | Tooltips on an icon row | PROPOSAL (after install approval) |

| # | Check | Expected | Kind |
|---|---|---|---|
| 1 | Keyboard focus | Tooltip shows | edge |
| 2 | Essential info | Never only in a tooltip | edge |
| 3 | Delay | Not annoying | visual |

### HoverCard

| Item | Detail | Tag |
|---|---|---|
| Source | shadcn Hover Card (https://ui.shadcn.com/docs/components/hover-card) | PROPOSAL (component list; STATUS #2) |
| Variants and sizes | Default | PROPOSAL |
| States | hover, focus | SPEC DESIGN §8 state list; details PROPOSAL |
| Behaviour and animation | Open after 200 ms. Reduced motion: no movement, opacity change only or instant. | PROPOSAL (01 section b) |
| Keyboard and accessibility | Must not hold essential content (keyboard users) | PROPOSAL (goal SPEC DESIGN §10) |
| Used on |  | SPEC screen files 10-15, 20, 21 |
| How we will demonstrate it | Customer preview card | PROPOSAL (after install approval) |

| # | Check | Expected | Kind |
|---|---|---|---|
| 1 | Hover | Preview shows | action |
| 2 | Keyboard | Same info reachable another way | edge |
| 3 | Leave | Closes | action |


---

## Group: Forms and inputs

### Input

| Item | Detail | Tag |
|---|---|---|
| Source | shadcn Input (https://ui.shadcn.com/docs/components/input) | PROPOSAL (component list; STATUS #2) |
| Variants and sizes | Text, password (show/hide), search; sizes md, sm | PROPOSAL |
| States | default, hover, focus, disabled, error (message below), read-only | SPEC DESIGN §8 state list; details PROPOSAL |
| Behaviour and animation | Border colour 100 ms. Reduced motion: no movement, opacity change only or instant. | PROPOSAL (01 section b) |
| Keyboard and accessibility | Label linked; error linked by aria-describedby | PROPOSAL (goal SPEC DESIGN §10) |
| Used on | S10.x, S12.2, S13.2 and all forms | SPEC screen files 10-15, 20, 21 |
| How we will demonstrate it | All states | PROPOSAL (after install approval) |

| # | Check | Expected | Kind |
|---|---|---|---|
| 1 | Blank required field, submit | Error under field | error |
| 2 | Tab order | Natural | edge |
| 3 | Browser autofill | Works | action |

### Textarea

| Item | Detail | Tag |
|---|---|---|
| Source | shadcn Textarea (https://ui.shadcn.com/docs/components/textarea) | PROPOSAL (component list; STATUS #2) |
| Variants and sizes | Auto-grow, fixed | PROPOSAL |
| States | default, focus, disabled, error | SPEC DESIGN §8 state list; details PROPOSAL |
| Behaviour and animation | None | PROPOSAL (01 section b) |
| Keyboard and accessibility | Label linked | PROPOSAL (goal SPEC DESIGN §10) |
| Used on | S12.2 notes, S14.2 terms, S13.5 reason, S15.7 reason | SPEC screen files 10-15, 20, 21 |
| How we will demonstrate it | Auto-grow demo | PROPOSAL (after install approval) |

| # | Check | Expected | Kind |
|---|---|---|---|
| 1 | Long text | Grows then scrolls | edge |
| 2 | Error | Shown | error |
| 3 | Limit (500 chars) | Counter near limit | visual |

### Select

| Item | Detail | Tag |
|---|---|---|
| Source | shadcn Select (https://ui.shadcn.com/docs/components/select) | PROPOSAL (component list; STATUS #2) |
| Variants and sizes | Default, small | PROPOSAL |
| States | default, hover, focus, open, disabled, error | SPEC DESIGN §8 state list; details PROPOSAL |
| Behaviour and animation | Open 150 ms. Reduced motion: no movement, opacity change only or instant. | PROPOSAL (01 section b) |
| Keyboard and accessibility | Arrows, type-ahead, Esc | PROPOSAL (goal SPEC DESIGN §10) |
| Used on | S10.2, S12.2, S13.3, S14.x, S15.1, S21.x | SPEC screen files 10-15, 20, 21 |
| How we will demonstrate it | With 5 and 60 options | PROPOSAL (after install approval) |

| # | Check | Expected | Kind |
|---|---|---|---|
| 1 | Type a letter | Jumps | action |
| 2 | Disabled | Greyed with reason | visual |
| 3 | Error | Shown | error |

### Combobox

| Item | Detail | Tag |
|---|---|---|
| Source | shadcn Combobox (https://ui.shadcn.com/docs/components/combobox) | PROPOSAL (component list; STATUS #2) |
| Variants and sizes | Single, with create-new row | PROPOSAL |
| States | default, focus, open, loading (async), empty, error | SPEC DESIGN §8 state list; details PROPOSAL |
| Behaviour and animation | Open 150 ms. Reduced motion: no movement, opacity change only or instant. | PROPOSAL (01 section b) |
| Keyboard and accessibility | Type to filter; Enter selects; count announced | PROPOSAL (goal SPEC DESIGN §10) |
| Used on | S10.4 parent account, PartyPicker, ItemPicker | SPEC screen files 10-15, 20, 21 |
| How we will demonstrate it | Customer search with create new | PROPOSAL (after install approval) |

| # | Check | Expected | Kind |
|---|---|---|---|
| 1 | Type 2 letters | Filters | action |
| 2 | No match | Offers create new | edge |
| 3 | Keyboard only | Works | action |

### DatePicker

| Item | Detail | Tag |
|---|---|---|
| Source | shadcn Date Picker (https://ui.shadcn.com/docs/components/date-picker): Calendar inside Popover | PROPOSAL (component list; STATUS #2) |
| Variants and sizes | Single date | PROPOSAL |
| States | default, focus, open, disabled, error | SPEC DESIGN §8 state list; details PROPOSAL |
| Behaviour and animation | Popover 150 ms. Reduced motion: no movement, opacity change only or instant. | PROPOSAL (01 section b) |
| Keyboard and accessibility | Typing is primary; calendar is a helper | PROPOSAL (goal SPEC DESIGN §10) |
| Used on | Inside DateInput | SPEC screen files 10-15, 20, 21 |
| How we will demonstrate it | See DateInput | PROPOSAL (after install approval) |

| # | Check | Expected | Kind |
|---|---|---|---|
| 1 | Pick from calendar | Fills DD/MM/YY | action |
| 2 | Min or max | Blocked days greyed | edge |
| 3 | Today | Matches TodayBadge | visual |

### Calendar

| Item | Detail | Tag |
|---|---|---|
| Source | shadcn Calendar (https://ui.shadcn.com/docs/components/calendar); built on react-day-picker | PROPOSAL (component list; STATUS #2) |
| Variants and sizes | Month view; with min and max | PROPOSAL |
| States | default, hover, focus, selected, today, disabled day | SPEC DESIGN §8 state list; details PROPOSAL |
| Behaviour and animation | Month change 150 ms slide. Reduced motion: no movement, opacity change only or instant. | PROPOSAL (01 section b) |
| Keyboard and accessibility | Arrow keys by day, PageUp/PageDown by month | PROPOSAL (goal SPEC DESIGN §10) |
| Used on | S11.3 TodayBadge popover, DatePicker | SPEC screen files 10-15, 20, 21 |
| How we will demonstrate it | Month with today and selected | PROPOSAL (after install approval) |

| # | Check | Expected | Kind |
|---|---|---|---|
| 1 | Arrow keys | Move by day | action |
| 2 | Today marker | Follows TodayBadge | edge |
| 3 | Locked-year days | Disabled with reason | edge |

### Checkbox

| Item | Detail | Tag |
|---|---|---|
| Source | shadcn Checkbox (https://ui.shadcn.com/docs/components/checkbox) | PROPOSAL (component list; STATUS #2) |
| Variants and sizes | Default, indeterminate | PROPOSAL |
| States | default, hover, focus, checked, indeterminate, disabled, error | SPEC DESIGN §8 state list; details PROPOSAL |
| Behaviour and animation | Tick draws 100 ms. Reduced motion: no movement, opacity change only or instant. | PROPOSAL (01 section b) |
| Keyboard and accessibility | Space toggles; label clickable | PROPOSAL (goal SPEC DESIGN §10) |
| Used on | DataTable row select, S15.2, S21.6 ticks | SPEC screen files 10-15, 20, 21 |
| How we will demonstrate it | Row select with header indeterminate | PROPOSAL (after install approval) |

| # | Check | Expected | Kind |
|---|---|---|---|
| 1 | Header select all | Selects the page | action |
| 2 | Some selected | Indeterminate | visual |
| 3 | Space key | Toggles | action |

### RadioGroup

| Item | Detail | Tag |
|---|---|---|
| Source | shadcn Radio Group (https://ui.shadcn.com/docs/components/radio-group) | PROPOSAL (component list; STATUS #2) |
| Variants and sizes | Vertical, horizontal, card style | PROPOSAL |
| States | default, hover, focus, checked, disabled | SPEC DESIGN §8 state list; details PROPOSAL |
| Behaviour and animation | 100 ms. Reduced motion: no movement, opacity change only or instant. | PROPOSAL (01 section b) |
| Keyboard and accessibility | Arrows move and select | PROPOSAL (goal SPEC DESIGN §10) |
| Used on | S10.2, S13.3, S14.2, S14.6, S15.5 | SPEC screen files 10-15, 20, 21 |
| How we will demonstrate it | Accounting basis choice | PROPOSAL (after install approval) |

| # | Check | Expected | Kind |
|---|---|---|---|
| 1 | Arrows | Select next | action |
| 2 | Required and none chosen | Error | error |
| 3 | Labels | Clickable | visual |

### Switch

| Item | Detail | Tag |
|---|---|---|
| Source | shadcn Switch (https://ui.shadcn.com/docs/components/switch) | PROPOSAL (component list; STATUS #2) |
| Variants and sizes | Default | PROPOSAL |
| States | default, focus, on, off, disabled (with reason) | SPEC DESIGN §8 state list; details PROPOSAL |
| Behaviour and animation | Thumb slides 150 ms. Reduced motion: no movement, opacity change only or instant. | PROPOSAL (01 section b) |
| Keyboard and accessibility | Space toggles; role switch | PROPOSAL (goal SPEC DESIGN §10) |
| Used on | S13.2 Track stock, S14.2 Deliver over time (hidden until built) | SPEC screen files 10-15, 20, 21 |
| How we will demonstrate it | Track stock with a disabled reason | PROPOSAL (after install approval) |

| # | Check | Expected | Kind |
|---|---|---|---|
| 1 | Toggle | State changes | action |
| 2 | Disabled | Reason shown | edge |
| 3 | Label | Names the on state | visual |

### Form

| Item | Detail | Tag |
|---|---|---|
| Source | shadcn Field / Form (https://ui.shadcn.com/docs/components/field; Form wrapper uses react-hook-form and zod) | PROPOSAL (component list; STATUS #2) |
| Variants and sizes | Vertical (default), two-column section | PROPOSAL |
| States | default, error, disabled, read-only | SPEC DESIGN §8 state list; details PROPOSAL |
| Behaviour and animation | Error message fades 100 ms. Reduced motion: no movement, opacity change only or instant. | PROPOSAL (01 section b) |
| Keyboard and accessibility | On submit, errors summarised and focus moves to first error | PROPOSAL (goal SPEC DESIGN §10) |
| Used on | All forms | SPEC screen files 10-15, 20, 21 |
| How we will demonstrate it | Form with errors in three places | PROPOSAL (after install approval) |

| # | Check | Expected | Kind |
|---|---|---|---|
| 1 | Submit with 3 errors | Focus on first, all listed | error |
| 2 | Server error | Plain message, values kept | error |
| 3 | Leave with changes | Confirm | edge |

### MoneyInput

| Item | Detail | Tag |
|---|---|---|
| Source | Composite on Input: paise-safe, inline maths (12*250), grouping per Settings. 21st.dev currency-input items | SPEC PRD §5.5 inline maths; PROPOSAL (component) |
| Variants and sizes | Normal, compact in grid, read-only | PROPOSAL |
| States | default, focus, error, disabled | SPEC DESIGN §8 state list; details PROPOSAL |
| Behaviour and animation | None | PROPOSAL (01 section b) |
| Keyboard and accessibility | Numeric entry; Enter evaluates maths | PROPOSAL (goal SPEC DESIGN §10) |
| Used on | S10.7, S13.2, S13.3, S14.2, S15.1, S20.x | SPEC screen files 10-15, 20, 21 |
| How we will demonstrate it | Type 12*250 gives 3,000.00 | PROPOSAL (after install approval) |

| # | Check | Expected | Kind |
|---|---|---|---|
| 1 | 12*250 | Becomes 3000.00 | action |
| 2 | 0.005 | Rejected or rounded per rule | edge |
| 3 | Paste ₹1,23,456.00 | Parsed | action |

### DateInput

| Item | Detail | Tag |
|---|---|---|
| Source | Composite on Input plus DatePicker: DD/MM/YY, T = today, M = month start; back-date check | SPEC DESIGN §7; PROPOSAL (component) |
| Variants and sizes | Default, in grid, with range | PROPOSAL |
| States | default, focus, error, locked-year day disabled | SPEC DESIGN §8 state list; details PROPOSAL |
| Behaviour and animation | None | PROPOSAL (01 section b) |
| Keyboard and accessibility | Type-first; picker optional | PROPOSAL (goal SPEC DESIGN §10) |
| Used on | S10.5, S10.7, S13.3, S14.2, S15.1 | SPEC screen files 10-15, 20, 21 |
| How we will demonstrate it | Shortcuts T and M | PROPOSAL (after install approval) |

| # | Check | Expected | Kind |
|---|---|---|---|
| 1 | Type T | Today (badge date) | action |
| 2 | 31/02/26 | Error | error |
| 3 | Earlier month | BackdateConfirm | edge |

### PartyPicker

| Item | Detail | Tag |
|---|---|---|
| Source | Composite: Combobox plus Sheet for create-new | PROPOSAL (component list; STATUS #2) |
| Variants and sizes | Customer, supplier | PROPOSAL |
| States | default, focus, open, loading, empty, duplicate warning, Inactive hidden | SPEC DESIGN §8 state list; details PROPOSAL |
| Behaviour and animation | Sheet 200 ms. Reduced motion: no movement, opacity change only or instant. | PROPOSAL (01 section b) |
| Keyboard and accessibility | As Combobox | PROPOSAL (goal SPEC DESIGN §10) |
| Used on | S14.2, S14.4, S15.2, S12.5, S20.2, S20.7, S20.12, S20.14 | SPEC screen files 10-15, 20, 21 |
| How we will demonstrate it | Pick, search, create inline | PROPOSAL (after install approval) |

| # | Check | Expected | Kind |
|---|---|---|---|
| 1 | Search by phone | Finds | action |
| 2 | Create new | Sheet opens, returns selected | action |
| 3 | Inactive party | Not listed | edge |

### ItemPicker

| Item | Detail | Tag |
|---|---|---|
| Source | Composite: Combobox with price, stock and low-stock hint | PROPOSAL (component list; STATUS #2) |
| Variants and sizes | Tracked-only filter; free-text line allowed | PROPOSAL |
| States | default, open, loading, empty, out of stock | SPEC DESIGN §8 state list; details PROPOSAL |
| Behaviour and animation | As Combobox | PROPOSAL (01 section b) |
| Keyboard and accessibility | As Combobox | PROPOSAL (goal SPEC DESIGN §10) |
| Used on | S14.2, S13.3, S13.5, S20.5, S20.7, S20.9 | SPEC screen files 10-15, 20, 21 |
| How we will demonstrate it | Item with stock shown | PROPOSAL (after install approval) |

| # | Check | Expected | Kind |
|---|---|---|---|
| 1 | Pick item | Price fills | action |
| 2 | Untracked item in stock-in | Not listed | edge |
| 3 | Low stock | Chip shown | visual |

### ScheduleField

| Item | Detail | Tag |
|---|---|---|
| Source | NEW. Select + Input + DateInput with plain-words summary ('Every 3 months from 1/4/26 until 31/3/27') | PROPOSAL (new component, S14 file) |
| Variants and sizes | Recurring | PROPOSAL |
| States | default, error | SPEC DESIGN §8 state list; details PROPOSAL |
| Behaviour and animation | None | PROPOSAL (01 section b) |
| Keyboard and accessibility | Fields by Tab; summary read | PROPOSAL (goal SPEC DESIGN §10) |
| Used on | S14.7 | SPEC screen files 10-15, 20, 21 |
| How we will demonstrate it | Frequency demo | PROPOSAL (after install approval) |

| # | Check | Expected | Kind |
|---|---|---|---|
| 1 | Every 6 months | Summary correct | action |
| 2 | End before start | Error | error |
| 3 | Summary | Plain English | visual |

### SettingRow

| Item | Detail | Tag |
|---|---|---|
| Source | NEW. One setting: label, help text, control, saving state | PROPOSAL (new component, S24 file) |
| Variants and sizes | Switch, select, input, read-only | PROPOSAL |
| States | default, saving, saved, error | SPEC DESIGN §8 state list; details PROPOSAL |
| Behaviour and animation | Saved tick 150 ms. Reduced motion: no movement, opacity change only or instant. | PROPOSAL (01 section b) |
| Keyboard and accessibility | Label linked to control; help linked by aria-describedby | PROPOSAL (goal SPEC DESIGN §10) |
| Used on | S24.5 to S24.11 | SPEC screen files 10-15, 20, 21 |
| How we will demonstrate it | Three rows saving | PROPOSAL (after install approval) |

| # | Check | Expected | Kind |
|---|---|---|---|
| 1 | Change value | Saving then Saved | action |
| 2 | Failure | Error shown, old value restored | error |
| 3 | Same shape everywhere | Yes | visual |


---

## Group: Data display (tables, cards, chips)

### Table

| Item | Detail | Tag |
|---|---|---|
| Source | shadcn Table (https://ui.shadcn.com/docs/components/table) | PROPOSAL (component list; STATUS #2) |
| Variants and sizes | Compact 36 px, comfortable 40 px | PROPOSAL |
| States | default, hover row, selected row, empty | SPEC DESIGN §8 state list; details PROPOSAL |
| Behaviour and animation | None | PROPOSAL (01 section b) |
| Keyboard and accessibility | Real table semantics, scoped headers | PROPOSAL (goal SPEC DESIGN §10) |
| Used on | Small tables in dialogs, S10.4 preview | SPEC screen files 10-15, 20, 21 |
| How we will demonstrate it | Plain table | PROPOSAL (after install approval) |

| # | Check | Expected | Kind |
|---|---|---|---|
| 1 | Header cells | Marked for reader | edge |
| 2 | Money alignment | Right | visual |
| 3 | Row hover | Subtle | visual |

### DataTable

| Item | Detail | Tag |
|---|---|---|
| Source | shadcn Data Table (https://ui.shadcn.com/docs/components/data-table) on TanStack Table; 21st.dev table items | SPEC app-flow §3.1, DESIGN §8 (priority); PROPOSAL (mapping) |
| Variants and sizes | Bulk select, column prefs, saved layout, page size 25/50/100, sticky header | PROPOSAL |
| States | default, loading (skeleton rows), empty, error, row hover and selected | SPEC DESIGN §8 state list; details PROPOSAL |
| Behaviour and animation | Row insert 150 ms fade; no animation on sort. Reduced motion: no movement, opacity change only or instant. | PROPOSAL (01 section b) |
| Keyboard and accessibility | Sortable headers are buttons; bulk bar announced | PROPOSAL (goal SPEC DESIGN §10) |
| Used on | S12.1, S13.1, S14.1, S14.4, S14.5, S14.7, S15.3, S20.x, S21.x | SPEC screen files 10-15, 20, 21 |
| How we will demonstrate it | 1,000 rows: paging, sort, select, hide column | PROPOSAL (after install approval) |

| # | Check | Expected | Kind |
|---|---|---|---|
| 1 | Sort by Number | By sequence, not text | action |
| 2 | Hide column, reload | Stays hidden | action |
| 3 | Select 2 rows | Bulk bar shows count | action |
| 4 | Money column | Right-aligned, tabular | visual |

### ColumnPrefsMenu

| Item | Detail | Tag |
|---|---|---|
| Source | NEW. DropdownMenu with checkboxes, reorder, resize, Reset columns | PROPOSAL (new component, S12 file; SPEC app-flow §3.1) |
| Variants and sizes | Table toolbar | PROPOSAL |
| States | default, open | SPEC DESIGN §8 state list; details PROPOSAL |
| Behaviour and animation | 150 ms. Reduced motion: no movement, opacity change only or instant. | PROPOSAL (01 section b) |
| Keyboard and accessibility | Menu keys; reorder with keyboard buttons | PROPOSAL (goal SPEC DESIGN §10) |
| Used on | S12.1 and other DataTables | SPEC screen files 10-15, 20, 21 |
| How we will demonstrate it | Hide, reorder, reset | PROPOSAL (after install approval) |

| # | Check | Expected | Kind |
|---|---|---|---|
| 1 | Reset columns | Defaults back | action |
| 2 | Reload | Preferences kept | edge |
| 3 | Reorder by keyboard | Possible | edge |

### Pagination

| Item | Detail | Tag |
|---|---|---|
| Source | shadcn Pagination (https://ui.shadcn.com/docs/components/pagination) | PROPOSAL (component list; STATUS #2) |
| Variants and sizes | Numbers plus size select | PROPOSAL |
| States | default, hover, focus, current, disabled | SPEC DESIGN §8 state list; details PROPOSAL |
| Behaviour and animation | None | PROPOSAL (01 section b) |
| Keyboard and accessibility | Links labelled; current marked | PROPOSAL (goal SPEC DESIGN §10) |
| Used on | DataTable footers | SPEC screen files 10-15, 20, 21 |
| How we will demonstrate it | 25/50/100 sizes | PROPOSAL (after install approval) |

| # | Check | Expected | Kind |
|---|---|---|---|
| 1 | Last page | Next disabled | edge |
| 2 | Change size | Back to page 1 | action |
| 3 | Screen reader | Announces page | edge |

### Card

| Item | Detail | Tag |
|---|---|---|
| Source | shadcn Card (https://ui.shadcn.com/docs/components/card) | PROPOSAL (component list; STATUS #2) |
| Variants and sizes | Flat, raised; with header | PROPOSAL |
| States | default, hover (only if clickable), loading | SPEC DESIGN §8 state list; details PROPOSAL |
| Behaviour and animation | None | PROPOSAL (01 section b) |
| Keyboard and accessibility | Correct heading levels | PROPOSAL (goal SPEC DESIGN §10) |
| Used on | S10.x, S11.6, S12.3, S13.6 | SPEC screen files 10-15, 20, 21 |
| How we will demonstrate it | Card set | PROPOSAL (after install approval) |

| # | Check | Expected | Kind |
|---|---|---|---|
| 1 | Heading level | Correct | edge |
| 2 | Clickable card | Is a link or button | edge |
| 3 | Elevation | Only where meaningful | visual |

### Badge

| Item | Detail | Tag |
|---|---|---|
| Source | shadcn Badge (https://ui.shadcn.com/docs/components/badge) | PROPOSAL (component list; STATUS #2) |
| Variants and sizes | Neutral, success, warning, danger, info, outline | PROPOSAL |
| States | default | SPEC DESIGN §8 state list; details PROPOSAL |
| Behaviour and animation | None | PROPOSAL (01 section b) |
| Keyboard and accessibility | Text, not colour alone | PROPOSAL (goal SPEC DESIGN §10) |
| Used on | Base of StatusChip, Low-stock chip, counts | SPEC screen files 10-15, 20, 21 |
| How we will demonstrate it | All variants | PROPOSAL (after install approval) |

| # | Check | Expected | Kind |
|---|---|---|---|
| 1 | Colour-blind check | Text carries meaning | visual |
| 2 | Contrast | AA | visual |
| 3 | Dark mode | Readable | visual |

### StatusChip

| Item | Detail | Tag |
|---|---|---|
| Source | Composite on Badge: Draft, Issued/Finalised, Partly paid, Paid, Cancelled, Overdue, Locked, Inactive, Converted | SPEC DESIGN §8 status vocabulary; colours PROPOSAL |
| Variants and sizes | One per status; optional icon | PROPOSAL |
| States | default | SPEC DESIGN §8 state list; details PROPOSAL |
| Behaviour and animation | None | PROPOSAL (01 section b) |
| Keyboard and accessibility | Text always shown | PROPOSAL (goal SPEC DESIGN §10) |
| Used on | S14.x, S12.x, S13.1, S15.3, S20.x | SPEC screen files 10-15, 20, 21 |
| How we will demonstrate it | All statuses side by side | PROPOSAL (after install approval) |

| # | Check | Expected | Kind |
|---|---|---|---|
| 1 | Cancelled | Struck number, grey | visual |
| 2 | Overdue | Worked out, danger tone | edge |
| 3 | Issued vs Finalised | One word everywhere | visual |

### DocumentNumberTag

| Item | Detail | Tag |
|---|---|---|
| Source | Composite: read-only number with copy | SPEC S17-4, S17-9 |
| Variants and sizes | Default, struck (cancelled), history | PROPOSAL |
| States | default, copied | SPEC DESIGN §8 state list; details PROPOSAL |
| Behaviour and animation | Copy confirmation 150 ms. Reduced motion: no movement, opacity change only or instant. | PROPOSAL (01 section b) |
| Keyboard and accessibility | Copy button labelled | PROPOSAL (goal SPEC DESIGN §10) |
| Used on | S14.x, S15.x, S20.5, S20.9 | SPEC screen files 10-15, 20, 21 |
| How we will demonstrate it | INV-001/25-26 style numbers | PROPOSAL (after install approval) |

| # | Check | Expected | Kind |
|---|---|---|---|
| 1 | Edit attempt | Impossible | edge |
| 2 | Copy | Toast 'Copied' | action |
| 3 | Cancelled | Struck | visual |

### Avatar

| Item | Detail | Tag |
|---|---|---|
| Source | shadcn Avatar (https://ui.shadcn.com/docs/components/avatar) | PROPOSAL (component list; STATUS #2) |
| Variants and sizes | Initials, image | PROPOSAL |
| States | default | SPEC DESIGN §8 state list; details PROPOSAL |
| Behaviour and animation | None | PROPOSAL (01 section b) |
| Keyboard and accessibility | Alt text | PROPOSAL (goal SPEC DESIGN §10) |
| Used on | TopBar user menu (S11.1) | SPEC screen files 10-15, 20, 21 |
| How we will demonstrate it | Initials | PROPOSAL (after install approval) |

| # | Check | Expected | Kind |
|---|---|---|---|
| 1 | Fallback initials | Shown | visual |
| 2 | Alt text | Present | edge |
| 3 | Size | 24 and 32 | visual |

### StatTile

| Item | Detail | Tag |
|---|---|---|
| Source | NEW. Card with figure, label, link; sparkline only if the dataviz skill is used | PROPOSAL (new component, S11 and S12 files) |
| Variants and sizes | Figure; with trend (OPEN) | PROPOSAL |
| States | default, loading, error | SPEC DESIGN §8 state list; details PROPOSAL |
| Behaviour and animation | No count-up animation | PROPOSAL (01 section b) |
| Keyboard and accessibility | Whole tile is one link | PROPOSAL (goal SPEC DESIGN §10) |
| Used on | S11.6 (options B and D), S12.3 summary strip | SPEC screen files 10-15, 20, 21 |
| How we will demonstrate it | Four tiles | PROPOSAL (after install approval) |

| # | Check | Expected | Kind |
|---|---|---|---|
| 1 | Figure equals matching report | Same to the paise | action |
| 2 | Loading | Skeleton | visual |
| 3 | Click | Opens filtered list | action |

### CreditBalanceCard

| Item | Detail | Tag |
|---|---|---|
| Source | NEW. Card: credit note value, used, left, with Apply and Refund | PROPOSAL (new component, S15 file) |
| Variants and sizes | Per credit note, per customer | PROPOSAL |
| States | default, empty (No credit) | SPEC DESIGN §8 state list; details PROPOSAL |
| Behaviour and animation | None | PROPOSAL (01 section b) |
| Keyboard and accessibility | Buttons labelled | PROPOSAL (goal SPEC DESIGN §10) |
| Used on | S12.3, S14.5, S15.4 | SPEC screen files 10-15, 20, 21 |
| How we will demonstrate it | Two states | PROPOSAL (after install approval) |

| # | Check | Expected | Kind |
|---|---|---|---|
| 1 | Left equals /balance | Yes | action |
| 2 | No credit | Empty text | visual |
| 3 | Apply | Opens dialog | action |

### HistoryMarker

| Item | Detail | Tag |
|---|---|---|
| Source | NEW. Badge 'Before opening' on history items | PROPOSAL (new component, S20 and S25 files; SPEC Q13) |
| Variants and sizes | Small | PROPOSAL |
| States | default | SPEC DESIGN §8 state list; details PROPOSAL |
| Behaviour and animation | None | PROPOSAL (01 section b) |
| Keyboard and accessibility | Text | PROPOSAL (goal SPEC DESIGN §10) |
| Used on | S14.1, S12.4, S20.x, S25.10 and other lists | SPEC screen files 10-15, 20, 21 |
| How we will demonstrate it | Rows with marker | PROPOSAL (after install approval) |

| # | Check | Expected | Kind |
|---|---|---|---|
| 1 | Excluded from totals | Totals leave it out | edge |
| 2 | Tooltip explains | Yes | visual |
| 3 | Same look in all lists | Yes | visual |

### ReturnBadge

| Item | Detail | Tag |
|---|---|---|
| Source | NEW. Marker so returns are not mistaken for bills, credit notes for invoices | PROPOSAL (new component, S20 file; SPEC DESIGN §8) |
| Variants and sizes | Return, credit note | PROPOSAL |
| States | default | SPEC DESIGN §8 state list; details PROPOSAL |
| Behaviour and animation | None | PROPOSAL (01 section b) |
| Keyboard and accessibility | Text | PROPOSAL (goal SPEC DESIGN §10) |
| Used on | S20.9, S20.10, S14.5 | SPEC screen files 10-15, 20, 21 |
| How we will demonstrate it | Beside a bill | PROPOSAL (after install approval) |

| # | Check | Expected | Kind |
|---|---|---|---|
| 1 | Visible at list level | Yes | visual |
| 2 | Not colour only | Text present | edge |
| 3 | Matches credit-note style | Yes | visual |

### ReconcileDifferenceBar

| Item | Detail | Tag |
|---|---|---|
| Source | NEW. Live difference bar with plain hints | PROPOSAL (new component, S21 file) |
| Variants and sizes | Reconciliation | PROPOSAL |
| States | default, zero (done), over | SPEC DESIGN §8 state list; details PROPOSAL |
| Behaviour and animation | Number change instant, no count animation | PROPOSAL (01 section b) |
| Keyboard and accessibility | Live region announces difference | PROPOSAL (goal SPEC DESIGN §10) |
| Used on | S21.6 | SPEC screen files 10-15, 20, 21 |
| How we will demonstrate it | Difference going to zero | PROPOSAL (after install approval) |

| # | Check | Expected | Kind |
|---|---|---|---|
| 1 | Difference 0 | Finish enabled | action |
| 2 | Hint wording | Plain | visual |
| 3 | Screen reader | Announces | edge |

### RuleSuggestionChip

| Item | Detail | Tag |
|---|---|---|
| Source | NEW. Chip showing a bank rule's suggestion on a line | PROPOSAL (new component, S21 file) |
| Variants and sizes | Suggestion | PROPOSAL |
| States | default, hover | SPEC DESIGN §8 state list; details PROPOSAL |
| Behaviour and animation | None | PROPOSAL (01 section b) |
| Keyboard and accessibility | Button, labelled | PROPOSAL (goal SPEC DESIGN §10) |
| Used on | S21.4, S21.5 | SPEC screen files 10-15, 20, 21 |
| How we will demonstrate it | Line with chip | PROPOSAL (after install approval) |

| # | Check | Expected | Kind |
|---|---|---|---|
| 1 | Click chip | Applies suggestion, posts nothing | action |
| 2 | Auto-post | Never | edge |
| 3 | Remove | Possible | action |

### AllocationGrid

| Item | Detail | Tag |
|---|---|---|
| Source | NEW. Open invoices with tick, amount applied, Apply oldest first, left-over | PROPOSAL (new component, S15 file; SPEC app-flow §7.2) |
| Variants and sizes | Payment allocation | PROPOSAL |
| States | default, error (over-applied), loading | SPEC DESIGN §8 state list; details PROPOSAL |
| Behaviour and animation | None | PROPOSAL (01 section b) |
| Keyboard and accessibility | Tab to cells, Space to tick | PROPOSAL (goal SPEC DESIGN §10) |
| Used on | S15.2 | SPEC screen files 10-15, 20, 21 |
| How we will demonstrate it | Three invoices | PROPOSAL (after install approval) |

| # | Check | Expected | Kind |
|---|---|---|---|
| 1 | Tick fills balance | Yes | action |
| 2 | Oldest first | Date order | action |
| 3 | Left-over | Shown | visual |

### FastSaleBar

| Item | Detail | Tag |
|---|---|---|
| Source | NEW. Large UPI and Cash buttons plus Save and New for speed at a fair stall | PROPOSAL (new component, S22 file) |
| Variants and sizes | Fair invoicing | PROPOSAL |
| States | default, hover, focus, pressed, saving, disabled (no lines), error | SPEC DESIGN §8 state list; details PROPOSAL |
| Behaviour and animation | Press feedback 100 ms; after save the bar resets in 150 ms. Reduced motion: no movement, opacity change only or instant. | PROPOSAL (01 section b) |
| Keyboard and accessibility | Buttons reachable by Tab; shortcut keys OPEN (Part E 6); Enter saves with the highlighted mode | PROPOSAL (goal SPEC DESIGN §10) |
| Used on | S22.4 | SPEC screen files 10-15, 20, 21 |
| How we will demonstrate it | Three quick sales in a row | PROPOSAL (after install approval) |

| # | Check | Expected | Kind |
|---|---|---|---|
| 1 | Tap UPI | Saves as UPI, new blank sale ready | action |
| 2 | Tap Cash with no lines | Disabled, reason shown | error |
| 3 | Double tap | One sale only | edge |
| 4 | Button size | Large enough for a busy stall | visual |

### FairStatusChip

| Item | Detail | Tag |
|---|---|---|
| Source | NEW. Chip Upcoming, Ongoing, Ended worked out from the fair's dates (no stored status) | PROPOSAL (new component, S22 file; SPEC S17-2 context) |
| Variants and sizes | Three states | PROPOSAL |
| States | default | SPEC DESIGN §8 state list; details PROPOSAL |
| Behaviour and animation | None | PROPOSAL (01 section b) |
| Keyboard and accessibility | Text, not colour alone | PROPOSAL (goal SPEC DESIGN §10) |
| Used on | S22.1, S22.3 | SPEC screen files 10-15, 20, 21 |
| How we will demonstrate it | Fairs with each date situation | PROPOSAL (after install approval) |

| # | Check | Expected | Kind |
|---|---|---|---|
| 1 | Dates in future | Upcoming | action |
| 2 | Today within dates | Ongoing | action |
| 3 | Ended | Ended, list stays visible | edge |
| 4 | Badge text | Not colour only | visual |

### ReportDrillLink

| Item | Detail | Tag |
|---|---|---|
| Source | NEW. A figure or row in a report that opens the document or ledger behind it | PROPOSAL (new component, S23 file) |
| Variants and sizes | Row to document, row to ledger | PROPOSAL |
| States | default, hover (underline), focus, disabled (nothing behind it) | SPEC DESIGN §8 state list; details PROPOSAL |
| Behaviour and animation | None | PROPOSAL (01 section b) |
| Keyboard and accessibility | Real link; announces destination | PROPOSAL (goal SPEC DESIGN §10) |
| Used on | S23.2 and the report screens that use ReportViewer | SPEC screen files 10-15, 20, 21 |
| How we will demonstrate it | Click a receivable row to open its invoice | PROPOSAL (after install approval) |

| # | Check | Expected | Kind |
|---|---|---|---|
| 1 | Click a figure | Opens its document or ledger | action |
| 2 | Back | Returns to the same report state | edge |
| 3 | Link target text | Says where it goes | visual |

### TieCheckBadge

| Item | Detail | Tag |
|---|---|---|
| Source | NEW. Badge such as 'Ties to Balance Sheet' showing two reports agree | PROPOSAL (new component, S23 file) |
| Variants and sizes | Ties, differs | PROPOSAL |
| States | default, hover (explains) | SPEC DESIGN §8 state list; details PROPOSAL |
| Behaviour and animation | None | PROPOSAL (01 section b) |
| Keyboard and accessibility | Text plus tooltip detail | PROPOSAL (goal SPEC DESIGN §10) |
| Used on | S23.x reports with a tie-out (receivables, balance sheet, cash flow) | SPEC screen files 10-15, 20, 21 |
| How we will demonstrate it | Matching and mismatching figures | PROPOSAL (after install approval) |

| # | Check | Expected | Kind |
|---|---|---|---|
| 1 | Figures equal | Ties badge | visual |
| 2 | Figures differ | Differs badge with amount | error |
| 3 | Reader | Reads result | edge |

### KindCard

| Item | Detail | Tag |
|---|---|---|
| Source | NEW. Import kind card with its last-import line (when, how many created, skipped, failed) | PROPOSAL (new component, S25 file; BUILT GET /imports/last) |
| Variants and sizes | Import kind picker | PROPOSAL |
| States | default, hover, focus, selected | SPEC DESIGN §8 state list; details PROPOSAL |
| Behaviour and animation | 100 ms. Reduced motion: no movement, opacity change only or instant. | PROPOSAL (01 section b) |
| Keyboard and accessibility | Radio-card behaviour: arrows, Enter | PROPOSAL (goal SPEC DESIGN §10) |
| Used on | S25.4, S25.5 | SPEC screen files 10-15, 20, 21 |
| How we will demonstrate it | Kinds with and without a last import | PROPOSAL (after install approval) |

| # | Check | Expected | Kind |
|---|---|---|---|
| 1 | Pick a kind | Selected, wizard continues | action |
| 2 | Last import line | Matches /imports/last | action |
| 3 | No import yet | Says so | edge |


---

## Group: Overlays (dialog, sheet, popover, toast)

### Dialog

| Item | Detail | Tag |
|---|---|---|
| Source | shadcn Dialog (https://ui.shadcn.com/docs/components/dialog) | PROPOSAL (component list; STATUS #2) |
| Variants and sizes | Small, medium, large | PROPOSAL |
| States | default, open, loading (button), error (inline) | SPEC DESIGN §8 state list; details PROPOSAL |
| Behaviour and animation | Open 200 ms ease-out: fade and scale 0.98 to 1; close 150 ms. Reduced motion: no movement, opacity change only or instant. | PROPOSAL (01 section b) |
| Keyboard and accessibility | Focus trap, Esc closes, focus returns, title as label | PROPOSAL (goal SPEC DESIGN §10) |
| Used on | S15.1, S11.3, S12.5 and others | SPEC screen files 10-15, 20, 21 |
| How we will demonstrate it | Open, close, long content scroll | PROPOSAL (after install approval) |

| # | Check | Expected | Kind |
|---|---|---|---|
| 1 | Esc | Closes | action |
| 2 | Tab | Stays inside | edge |
| 3 | Background scroll | Locked | edge |

### AlertDialog

| Item | Detail | Tag |
|---|---|---|
| Source | shadcn Alert Dialog (https://ui.shadcn.com/docs/components/alert-dialog) | PROPOSAL (component list; STATUS #2) |
| Variants and sizes | Standard, destructive | PROPOSAL |
| States | default, open | SPEC DESIGN §8 state list; details PROPOSAL |
| Behaviour and animation | As Dialog; no outside-click close | PROPOSAL (01 section b) |
| Keyboard and accessibility | Focus on the safe button first | PROPOSAL (goal SPEC DESIGN §10) |
| Used on | S11.4, S12.5, S12.6, S15.6, S14.4 convert | SPEC screen files 10-15, 20, 21 |
| How we will demonstrate it | Confirm with two buttons | PROPOSAL (after install approval) |

| # | Check | Expected | Kind |
|---|---|---|---|
| 1 | Outside click | Does not close | edge |
| 2 | Default focus | Cancel | edge |
| 3 | Wording | Plain, says what happens | visual |

### Sheet

| Item | Detail | Tag |
|---|---|---|
| Source | shadcn Sheet (https://ui.shadcn.com/docs/components/sheet) | PROPOSAL (component list; STATUS #2) |
| Variants and sizes | Right (default), left | PROPOSAL |
| States | default, open, loading | SPEC DESIGN §8 state list; details PROPOSAL |
| Behaviour and animation | Slides 200 ms ease-out; close 150 ms. Reduced motion: no movement, opacity change only or instant. | PROPOSAL (01 section b) |
| Keyboard and accessibility | Focus trap, Esc | PROPOSAL (goal SPEC DESIGN §10) |
| Used on | S12.2 create-new, S13.3, S13.5, S21.4, S21.5 | SPEC screen files 10-15, 20, 21 |
| How we will demonstrate it | Side panel with form | PROPOSAL (after install approval) |

| # | Check | Expected | Kind |
|---|---|---|---|
| 1 | Esc | Closes | action |
| 2 | Close with unsaved text | Confirm | edge |
| 3 | Width | Fixed 480 px (PROPOSAL) | visual |

### Popover

| Item | Detail | Tag |
|---|---|---|
| Source | shadcn Popover (https://ui.shadcn.com/docs/components/popover) | PROPOSAL (component list; STATUS #2) |
| Variants and sizes | Default, with arrow | PROPOSAL |
| States | default, open | SPEC DESIGN §8 state list; details PROPOSAL |
| Behaviour and animation | 150 ms. Reduced motion: no movement, opacity change only or instant. | PROPOSAL (01 section b) |
| Keyboard and accessibility | Esc closes, focus returns | PROPOSAL (goal SPEC DESIGN §10) |
| Used on | S11.2, S11.3, DatePicker | SPEC screen files 10-15, 20, 21 |
| How we will demonstrate it | Popover with form | PROPOSAL (after install approval) |

| # | Check | Expected | Kind |
|---|---|---|---|
| 1 | Esc | Closes | action |
| 2 | Outside click | Closes | action |
| 3 | Near screen edge | Repositions | visual |

### Toast

| Item | Detail | Tag |
|---|---|---|
| Source | shadcn Toast / Sonner (https://ui.shadcn.com/docs/components). The docs list shows Toast; Sonner not found there (01 O-F1) | PROPOSAL (component list; STATUS #2) |
| Variants and sizes | Success, error, info, with action (Undo) | PROPOSAL |
| States | default, hover (pauses timer) | SPEC DESIGN §8 state list; details PROPOSAL |
| Behaviour and animation | Enter 200 ms slide and fade; exit 150 ms; 5 s (8 s with action); max 3. Reduced motion: no movement, opacity change only or instant. | PROPOSAL (01 section b) |
| Keyboard and accessibility | Polite live region; actions reachable by keyboard | PROPOSAL (goal SPEC DESIGN §10) |
| Used on | S11.5 and all saves | SPEC screen files 10-15, 20, 21 |
| How we will demonstrate it | Four toast types | PROPOSAL (after install approval) |

| # | Check | Expected | Kind |
|---|---|---|---|
| 1 | Success after save | Appears, then goes | visual |
| 2 | Undo action | Reachable by keyboard | edge |
| 3 | Errors | Stay until closed | edge |

### ConfirmDialog

| Item | Detail | Tag |
|---|---|---|
| Source | Composite on AlertDialog; strength matches risk; optional two-step 'will post' list | SPEC DESIGN §8 (confirm by risk); PROPOSAL (component) |
| Variants and sizes | Light, destructive, two-step | PROPOSAL |
| States | default, loading | SPEC DESIGN §8 state list; details PROPOSAL |
| Behaviour and animation | As AlertDialog | PROPOSAL (01 section b) |
| Keyboard and accessibility | As AlertDialog | PROPOSAL (goal SPEC DESIGN §10) |
| Used on | S12.6, S14.4, S14.8, S21.4 | SPEC screen files 10-15, 20, 21 |
| How we will demonstrate it | Three strengths | PROPOSAL (after install approval) |

| # | Check | Expected | Kind |
|---|---|---|---|
| 1 | Destructive | Red button, says what happens | visual |
| 2 | Two-step list | Lists entries that post | action |
| 3 | Overuse | Only where risk | edge |

### BackdateConfirm

| Item | Detail | Tag |
|---|---|---|
| Source | Composite on AlertDialog: dated in an earlier month than today | SPEC Q12; BUILT server flag confirmBackdatedMonth (server.ts) |
| Variants and sizes | Standard | PROPOSAL |
| States | default, open | SPEC DESIGN §8 state list; details PROPOSAL |
| Behaviour and animation | As AlertDialog | PROPOSAL (01 section b) |
| Keyboard and accessibility | Focus on 'Change the date' | PROPOSAL (goal SPEC DESIGN §10) |
| Used on | S11.4; used by S10.7, S13.3, S13.5, S14.2, S14.5, S15.1, S15.4, S20.7 to S20.16, S21.4, S21.8, S21.9 | SPEC screen files 10-15, 20, 21 |
| How we will demonstrate it | Date in earlier month | PROPOSAL (after install approval) |

| # | Check | Expected | Kind |
|---|---|---|---|
| 1 | Earlier month | Dialog | action |
| 2 | Current month | No dialog | edge |
| 3 | Wording | Same everywhere | visual |

### CancelWithReversalDialog

| Item | Detail | Tag |
|---|---|---|
| Source | Composite on AlertDialog: plain summary of what reverses; optional reason | SPEC fixed rule cancel-with-reversal |
| Variants and sizes | Reason optional or required | PROPOSAL |
| States | default, loading, refused (reason list) | SPEC DESIGN §8 state list; details PROPOSAL |
| Behaviour and animation | As AlertDialog | PROPOSAL (01 section b) |
| Keyboard and accessibility | As AlertDialog | PROPOSAL (goal SPEC DESIGN §10) |
| Used on | S13.5, S14.3, S14.5, S15.7, S20.8, S20.10, S20.12, S20.16, S21.7 to S21.9 | SPEC screen files 10-15, 20, 21 |
| How we will demonstrate it | Cancel with and without reason | PROPOSAL (after install approval) |

| # | Check | Expected | Kind |
|---|---|---|---|
| 1 | Refused case | Reason shown | error |
| 2 | Result | Original kept, reversal shown | action |
| 3 | Restore button | None exists | edge |

### RecoveryCodeCard

| Item | Detail | Tag |
|---|---|---|
| Source | NEW. Large monospace code, copy and print, tick to continue | PROPOSAL (new component, S10 file) |
| Variants and sizes | Setup, recover | PROPOSAL |
| States | default, copied | SPEC DESIGN §8 state list; details PROPOSAL |
| Behaviour and animation | None | PROPOSAL (01 section b) |
| Keyboard and accessibility | Characters distinguishable; copy labelled | PROPOSAL (goal SPEC DESIGN §10) |
| Used on | S10.8, S10.12 | SPEC screen files 10-15, 20, 21 |
| How we will demonstrate it | Sample code | PROPOSAL (after install approval) |

| # | Check | Expected | Kind |
|---|---|---|---|
| 1 | Letter O vs zero | Distinguishable | visual |
| 2 | Continue before ticking | Blocked | action |
| 3 | Revisit | Not retrievable | edge |


---

## Group: Feedback and states

### Alert

| Item | Detail | Tag |
|---|---|---|
| Source | shadcn Alert (https://ui.shadcn.com/docs/components/alert) | PROPOSAL (component list; STATUS #2) |
| Variants and sizes | Info, success, warning, danger; inline banner | PROPOSAL |
| States | default, dismissible | SPEC DESIGN §8 state list; details PROPOSAL |
| Behaviour and animation | Fade 150 ms. Reduced motion: no movement, opacity change only or instant. | PROPOSAL (01 section b) |
| Keyboard and accessibility | role alert for errors only | PROPOSAL (goal SPEC DESIGN §10) |
| Used on | S10.x, S11.5, S12.2, S13.x | SPEC screen files 10-15, 20, 21 |
| How we will demonstrate it | Four tones | PROPOSAL (after install approval) |

| # | Check | Expected | Kind |
|---|---|---|---|
| 1 | Error announced | Yes | edge |
| 2 | Contrast | AA | visual |
| 3 | Dismiss | Works | action |

### Skeleton

| Item | Detail | Tag |
|---|---|---|
| Source | shadcn Skeleton (https://ui.shadcn.com/docs/components/skeleton) | PROPOSAL (component list; STATUS #2) |
| Variants and sizes | Line, block, table rows | PROPOSAL |
| States | loading | SPEC DESIGN §8 state list; details PROPOSAL |
| Behaviour and animation | Shimmer 1.5 s loop. Reduced motion: no movement, opacity change only or instant. Static grey. | PROPOSAL (01 section b) |
| Keyboard and accessibility | Hidden from readers; aria-busy on region | PROPOSAL (goal SPEC DESIGN §10) |
| Used on | S11.5, DataTable, StatTile | SPEC screen files 10-15, 20, 21 |
| How we will demonstrate it | Table skeleton | PROPOSAL (after install approval) |

| # | Check | Expected | Kind |
|---|---|---|---|
| 1 | Layout jump on load | Minimal | visual |
| 2 | Reduced motion | Static | edge |
| 3 | Very short loads | No flash | edge |

### Progress

| Item | Detail | Tag |
|---|---|---|
| Source | shadcn Progress (https://ui.shadcn.com/docs/components/progress) | PROPOSAL (component list; STATUS #2) |
| Variants and sizes | Determinate, indeterminate | PROPOSAL |
| States | default | SPEC DESIGN §8 state list; details PROPOSAL |
| Behaviour and animation | Width change 200 ms. Reduced motion: no movement, opacity change only or instant. | PROPOSAL (01 section b) |
| Keyboard and accessibility | role progressbar with value | PROPOSAL (goal SPEC DESIGN §10) |
| Used on | S10.2 to S10.7 stepper, S10.7 import, S21.3 | SPEC screen files 10-15, 20, 21 |
| How we will demonstrate it | Import progress | PROPOSAL (after install approval) |

| # | Check | Expected | Kind |
|---|---|---|---|
| 1 | Value announced | Yes | edge |
| 2 | Unknown length | Indeterminate | visual |
| 3 | Complete | 100 percent | action |

### Accordion

| Item | Detail | Tag |
|---|---|---|
| Source | shadcn Accordion (https://ui.shadcn.com/docs/components/accordion) | PROPOSAL (component list; STATUS #2) |
| Variants and sizes | Single, multiple | PROPOSAL |
| States | default, hover, focus, open | SPEC DESIGN §8 state list; details PROPOSAL |
| Behaviour and animation | Height 200 ms. Reduced motion: no movement, opacity change only or instant. | PROPOSAL (01 section b) |
| Keyboard and accessibility | Enter/Space; arrows | PROPOSAL (goal SPEC DESIGN §10) |
| Used on |  | SPEC screen files 10-15, 20, 21 |
| How we will demonstrate it | Help-style list | PROPOSAL (after install approval) |

| # | Check | Expected | Kind |
|---|---|---|---|
| 1 | Keyboard | Works | action |
| 2 | Closed content | Out of tab order | edge |
| 3 | Reduced motion | Instant | edge |

### Collapsible

| Item | Detail | Tag |
|---|---|---|
| Source | shadcn Collapsible (https://ui.shadcn.com/docs/components/collapsible) | PROPOSAL (component list; STATUS #2) |
| Variants and sizes | Default | PROPOSAL |
| States | default, open | SPEC DESIGN §8 state list; details PROPOSAL |
| Behaviour and animation | Height 200 ms. Reduced motion: no movement, opacity change only or instant. | PROPOSAL (01 section b) |
| Keyboard and accessibility | Button controls region | PROPOSAL (goal SPEC DESIGN §10) |
| Used on |  | SPEC screen files 10-15, 20, 21 |
| How we will demonstrate it | Advanced section | PROPOSAL (after install approval) |

| # | Check | Expected | Kind |
|---|---|---|---|
| 1 | Toggle | Opens | action |
| 2 | Reader | Expanded state read | edge |
| 3 | Reduced motion | Instant | edge |

### EmptyState

| Item | Detail | Tag |
|---|---|---|
| Source | Composite; shadcn docs list an Empty component (https://ui.shadcn.com/docs/components/empty, to confirm). One sentence plus one action | SPEC app-flow per-screen empty states; PROPOSAL (component) |
| Variants and sizes | List empty, filtered empty, fresh company | PROPOSAL |
| States | default | SPEC DESIGN §8 state list; details PROPOSAL |
| Behaviour and animation | Fade 150 ms. Reduced motion: no movement, opacity change only or instant. | PROPOSAL (01 section b) |
| Keyboard and accessibility | Heading plus button | PROPOSAL (goal SPEC DESIGN §10) |
| Used on | All lists (S12.1, S13.1, S14.1, S15.3 and more) | SPEC screen files 10-15, 20, 21 |
| How we will demonstrate it | Three empties | PROPOSAL (after install approval) |

| # | Check | Expected | Kind |
|---|---|---|---|
| 1 | Wording | Plain | visual |
| 2 | Actions | One | visual |
| 3 | Filtered empty | Offers Clear filter | edge |

### ErrorState

| Item | Detail | Tag |
|---|---|---|
| Source | Composite on Alert: plain sentence, Try again, form values kept | SPEC app-flow Part D; PROPOSAL (component) |
| Variants and sizes | Page, tab, inline | PROPOSAL |
| States | default, retrying | SPEC DESIGN §8 state list; details PROPOSAL |
| Behaviour and animation | None | PROPOSAL (01 section b) |
| Keyboard and accessibility | role alert; focus on Try again | PROPOSAL (goal SPEC DESIGN §10) |
| Used on | All screens | SPEC screen files 10-15, 20, 21 |
| How we will demonstrate it | Forced failure | PROPOSAL (after install approval) |

| # | Check | Expected | Kind |
|---|---|---|---|
| 1 | Retry | Repeats | action |
| 2 | Typed values | Kept | edge |
| 3 | Jargon | None | visual |

### LoadingState

| Item | Detail | Tag |
|---|---|---|
| Source | Composite on Skeleton, matches the layout it replaces | SPEC app-flow Part D; PROPOSAL (component) |
| Variants and sizes | List, form, tile | PROPOSAL |
| States | loading | SPEC DESIGN §8 state list; details PROPOSAL |
| Behaviour and animation | As Skeleton | PROPOSAL (01 section b) |
| Keyboard and accessibility | aria-busy | PROPOSAL (goal SPEC DESIGN §10) |
| Used on | All screens | SPEC screen files 10-15, 20, 21 |
| How we will demonstrate it | Per layout | PROPOSAL (after install approval) |

| # | Check | Expected | Kind |
|---|---|---|---|
| 1 | Matches layout | Yes | visual |
| 2 | 5 s wait | Still calm | edge |
| 3 | Reader | Announces loading | edge |

### LockedPeriodBanner

| Item | Detail | Tag |
|---|---|---|
| Source | Composite on Alert: year locked, fields read-only | SPEC app-flow Part D; BUILT server refusal |
| Variants and sizes | Locked year, locked document | PROPOSAL |
| States | default | SPEC DESIGN §8 state list; details PROPOSAL |
| Behaviour and animation | None | PROPOSAL (01 section b) |
| Keyboard and accessibility | role status | PROPOSAL (goal SPEC DESIGN §10) |
| Used on | S11.1, S10.7, S13.x, S14.x, S15.x, S20.7 to S20.16 | SPEC screen files 10-15, 20, 21 |
| How we will demonstrate it | Locked year page | PROPOSAL (after install approval) |

| # | Check | Expected | Kind |
|---|---|---|---|
| 1 | Locked year | Fields read-only | action |
| 2 | Reason | Shown | visual |
| 3 | Post attempt | Refused plainly | error |

### DuplicateWarning

| Item | Detail | Tag |
|---|---|---|
| Source | NEW. Alert listing existing matches with Use existing and Continue anyway | PROPOSAL (new component, S12 and S13 files; SPEC app-flow §3.2) |
| Variants and sizes | Customers, items, suppliers | PROPOSAL |
| States | default | SPEC DESIGN §8 state list; details PROPOSAL |
| Behaviour and animation | Fade 150 ms. Reduced motion: no movement, opacity change only or instant. | PROPOSAL (01 section b) |
| Keyboard and accessibility | role alert | PROPOSAL (goal SPEC DESIGN §10) |
| Used on | S12.2, S13.2, S10.3 | SPEC screen files 10-15, 20, 21 |
| How we will demonstrate it | Two matches | PROPOSAL (after install approval) |

| # | Check | Expected | Kind |
|---|---|---|---|
| 1 | Continue anyway | Allowed | action |
| 2 | Use existing | Opens it | action |
| 3 | Match fields | Name, phone, email, GSTIN | visual |

### PostingPreview

| Item | Detail | Tag |
|---|---|---|
| Source | NEW. Plain-words line 'this will add 10 books worth ₹2,500' (prototype has one) | PROTO App.tsx stockPostingWords; PROPOSAL (component) |
| Variants and sizes | Stock, write-down, stock check | PROPOSAL |
| States | default | SPEC DESIGN §8 state list; details PROPOSAL |
| Behaviour and animation | Updates instantly | PROPOSAL (01 section b) |
| Keyboard and accessibility | Polite live region | PROPOSAL (goal SPEC DESIGN §10) |
| Used on | S13.3, S13.5, S13.6 | SPEC screen files 10-15, 20, 21 |
| How we will demonstrate it | Preview updating | PROPOSAL (after install approval) |

| # | Check | Expected | Kind |
|---|---|---|---|
| 1 | Updates while typing | Yes | action |
| 2 | Debit/credit words | None | visual |
| 3 | Matches saved result | Yes | action |

### WillPostList

| Item | Detail | Tag |
|---|---|---|
| Source | NEW. 'This will post' list in ConfirmDialog for review-queue actions | PROPOSAL (new component, S21 file) |
| Variants and sizes | Review queue | PROPOSAL |
| States | default | SPEC DESIGN §8 state list; details PROPOSAL |
| Behaviour and animation | None | PROPOSAL (01 section b) |
| Keyboard and accessibility | List labelled | PROPOSAL (goal SPEC DESIGN §10) |
| Used on | S21.4 | SPEC screen files 10-15, 20, 21 |
| How we will demonstrate it | Add-action preview | PROPOSAL (after install approval) |

| # | Check | Expected | Kind |
|---|---|---|---|
| 1 | Lists every entry | Yes | action |
| 2 | Cancel | Posts nothing | edge |
| 3 | Wording | Plain | visual |

### ApiProvider

| Item | Detail | Tag |
|---|---|---|
| Source | NEW. Non-visual: server errors to plain text, keeps form values, handles session expiry | PROPOSAL (new component, S11 file) |
| Variants and sizes | App-wide | PROPOSAL |
| States | n/a | SPEC DESIGN §8 state list; details PROPOSAL |
| Behaviour and animation | None | PROPOSAL (01 section b) |
| Keyboard and accessibility | Surfaces through Alert and Toast | PROPOSAL (goal SPEC DESIGN §10) |
| Used on | S11.5 (all screens) | SPEC screen files 10-15, 20, 21 |
| How we will demonstrate it | Forced 400 and 401 | PROPOSAL (after install approval) |

| # | Check | Expected | Kind |
|---|---|---|---|
| 1 | 400 message | Plain, from server | error |
| 2 | 401 | Login without losing work | edge |
| 3 | Network down | ErrorState | error |

### IdleTimerProvider

| Item | Detail | Tag |
|---|---|---|
| Source | NEW. Non-visual idle timer behind the expiry warning | PROPOSAL (new component, S10 file) |
| Variants and sizes | App-wide | PROPOSAL |
| States | n/a | SPEC DESIGN §8 state list; details PROPOSAL |
| Behaviour and animation | None | PROPOSAL (01 section b) |
| Keyboard and accessibility | Warning dialog accessible | PROPOSAL (goal SPEC DESIGN §10) |
| Used on | S10.11 | SPEC screen files 10-15, 20, 21 |
| How we will demonstrate it | Shortened timer in demo | PROPOSAL (after install approval) |

| # | Check | Expected | Kind |
|---|---|---|---|
| 1 | Warning at 59 minutes | Shows | action |
| 2 | Stay signed in | Resets | action |
| 3 | What counts as activity | As decided (O10.14) | edge |

### DraftIndicator

| Item | Detail | Tag |
|---|---|---|
| Source | NEW. 'Saved 10:42' autosave status and the every-time leave warning | PROPOSAL (new component, S14 file; SPEC app-flow §5.3) |
| Variants and sizes | Documents | PROPOSAL |
| States | default, saving, saved, error | SPEC DESIGN §8 state list; details PROPOSAL |
| Behaviour and animation | Text swap 100 ms | PROPOSAL (01 section b) |
| Keyboard and accessibility | Polite live region | PROPOSAL (goal SPEC DESIGN §10) |
| Used on | S14.2, S14.4, S20.7 | SPEC screen files 10-15, 20, 21 |
| How we will demonstrate it | Simulated saves | PROPOSAL (after install approval) |

| # | Check | Expected | Kind |
|---|---|---|---|
| 1 | Saving then Saved | Yes | action |
| 2 | Leave warning | Every time | edge |
| 3 | Error | Visible | error |

### SetupStepper

| Item | Detail | Tag |
|---|---|---|
| Source | NEW. Progress and step list for first run | PROPOSAL (new component, S10 file) |
| Variants and sizes | 7 steps | PROPOSAL |
| States | default, current, done, skipped | SPEC DESIGN §8 state list; details PROPOSAL |
| Behaviour and animation | Step change 150 ms. Reduced motion: no movement, opacity change only or instant. | PROPOSAL (01 section b) |
| Keyboard and accessibility | aria-current on current step | PROPOSAL (goal SPEC DESIGN §10) |
| Used on | S10.2 to S10.9 | SPEC screen files 10-15, 20, 21 |
| How we will demonstrate it | Seven steps | PROPOSAL (after install approval) |

| # | Check | Expected | Kind |
|---|---|---|---|
| 1 | Skipped step | Shown as skipped | visual |
| 2 | Back | Works | action |
| 3 | Reader | Announces current step | edge |

### ComingSoonCard

| Item | Detail | Tag |
|---|---|---|
| Source | NEW. Card that shows a not-built setting honestly instead of a dead control | PROPOSAL (new component, S24 file) |
| Variants and sizes | Settings | PROPOSAL |
| States | default | SPEC DESIGN §8 state list; details PROPOSAL |
| Behaviour and animation | None | PROPOSAL (01 section b) |
| Keyboard and accessibility | Text, no focus trap | PROPOSAL (goal SPEC DESIGN §10) |
| Used on | S24.x settings pages that have no backend | SPEC screen files 10-15, 20, 21 |
| How we will demonstrate it | Card for numbering prefix | PROPOSAL (after install approval) |

| # | Check | Expected | Kind |
|---|---|---|---|
| 1 | Not-built setting | Shows plainly it is not available yet | visual |
| 2 | Controls | None that do nothing | edge |
| 3 | Wording | Plain English | visual |

### ChainStatusBanner

| Item | Detail | Tag |
|---|---|---|
| Source | NEW. Alert showing the audit-chain check result (intact or broken, where) | PROPOSAL (new component, S25 file) |
| Variants and sizes | Intact, broken, checking | PROPOSAL |
| States | default, checking (progress), error | SPEC DESIGN §8 state list; details PROPOSAL |
| Behaviour and animation | Fade 150 ms. Reduced motion: no movement, opacity change only or instant. | PROPOSAL (01 section b) |
| Keyboard and accessibility | role status; role alert when broken | PROPOSAL (goal SPEC DESIGN §10) |
| Used on | S25.1, S25.9 | SPEC screen files 10-15, 20, 21 |
| How we will demonstrate it | Intact and broken examples | PROPOSAL (after install approval) |

| # | Check | Expected | Kind |
|---|---|---|---|
| 1 | Intact | Plain good message | visual |
| 2 | Broken | Says where, no jargon | error |
| 3 | Checking | Progress shown | action |


---

## Group: Motion and transitions

### M1 Page change

| Item | Detail | Tag |
|---|---|---|
| Source | Own CSS first (transition on opacity and transform); optional motion library (OPEN O-F2); 21st.dev motion items for mechanics only (glass, 3D and heavy motion are anti-patterns) | PROPOSAL (SPEC principle DESIGN §6) |
| Variants and sizes | Single pattern | PROPOSAL |
| States | n/a | SPEC DESIGN §8 state list; details PROPOSAL |
| Behaviour and animation | Opacity 0 to 1 over 150 ms; focus to page title. Reduced motion: no movement, opacity change only or instant. | PROPOSAL (01 section b) |
| Keyboard and accessibility | Never delays focus; no keyboard effect | PROPOSAL (goal SPEC DESIGN §10) |
| Used on | S11.1 all routes | SPEC screen files 10-15, 20, 21 |
| How we will demonstrate it | Content fades 150 ms ease-out; sidebar stays; no slide | PROPOSAL (after install approval) |

| # | Check | Expected | Kind |
|---|---|---|---|
| 1 | Normal motion | Plays as described | visual |
| 2 | Reduced-motion setting on | No movement | edge |
| 3 | Fast repeated use | Never feels slow | edge |

### M2 List insert

| Item | Detail | Tag |
|---|---|---|
| Source | Own CSS first (transition on opacity and transform); optional motion library (OPEN O-F2); 21st.dev motion items for mechanics only (glass, 3D and heavy motion are anti-patterns) | PROPOSAL (SPEC principle DESIGN §6) |
| Variants and sizes | Single pattern | PROPOSAL |
| States | n/a | SPEC DESIGN §8 state list; details PROPOSAL |
| Behaviour and animation | Opacity and height. Reduced motion: no movement, opacity change only or instant. | PROPOSAL (01 section b) |
| Keyboard and accessibility | Never delays focus; no keyboard effect | PROPOSAL (goal SPEC DESIGN §10) |
| Used on | S14.2 lines, S10.3 businesses, DataTable inserts | SPEC screen files 10-15, 20, 21 |
| How we will demonstrate it | New row fades and grows 150 ms; removed row fades 100 ms; no animation on sort | PROPOSAL (after install approval) |

| # | Check | Expected | Kind |
|---|---|---|---|
| 1 | Normal motion | Plays as described | visual |
| 2 | Reduced-motion setting on | No movement | edge |
| 3 | Fast repeated use | Never feels slow | edge |

### M3 Dialog and sheet open

| Item | Detail | Tag |
|---|---|---|
| Source | Own CSS first (transition on opacity and transform); optional motion library (OPEN O-F2); 21st.dev motion items for mechanics only (glass, 3D and heavy motion are anti-patterns) | PROPOSAL (SPEC principle DESIGN §6) |
| Variants and sizes | Single pattern | PROPOSAL |
| States | n/a | SPEC DESIGN §8 state list; details PROPOSAL |
| Behaviour and animation | Ease-out in, ease-in out. Reduced motion: no movement, opacity change only or instant. | PROPOSAL (01 section b) |
| Keyboard and accessibility | Never delays focus; no keyboard effect | PROPOSAL (goal SPEC DESIGN §10) |
| Used on | Dialog, AlertDialog, Sheet | SPEC screen files 10-15, 20, 21 |
| How we will demonstrate it | Dialog fade and scale 0.98 to 1 in 200 ms; sheet slides 200 ms; close 150 ms | PROPOSAL (after install approval) |

| # | Check | Expected | Kind |
|---|---|---|---|
| 1 | Normal motion | Plays as described | visual |
| 2 | Reduced-motion setting on | No movement | edge |
| 3 | Fast repeated use | Never feels slow | edge |

### M4 Skeleton shimmer

| Item | Detail | Tag |
|---|---|---|
| Source | Own CSS first (transition on opacity and transform); optional motion library (OPEN O-F2); 21st.dev motion items for mechanics only (glass, 3D and heavy motion are anti-patterns) | PROPOSAL (SPEC principle DESIGN §6) |
| Variants and sizes | Single pattern | PROPOSAL |
| States | n/a | SPEC DESIGN §8 state list; details PROPOSAL |
| Behaviour and animation | CSS gradient animation; static when reduced | PROPOSAL (01 section b) |
| Keyboard and accessibility | Never delays focus; no keyboard effect | PROPOSAL (goal SPEC DESIGN §10) |
| Used on | Skeleton, LoadingState | SPEC screen files 10-15, 20, 21 |
| How we will demonstrate it | 1.5 s low-contrast sweep; content replaces it with a 300 ms fade | PROPOSAL (after install approval) |

| # | Check | Expected | Kind |
|---|---|---|---|
| 1 | Normal motion | Plays as described | visual |
| 2 | Reduced-motion setting on | No movement | edge |
| 3 | Fast repeated use | Never feels slow | edge |

### M5 Toast

| Item | Detail | Tag |
|---|---|---|
| Source | Own CSS first (transition on opacity and transform); optional motion library (OPEN O-F2); 21st.dev motion items for mechanics only (glass, 3D and heavy motion are anti-patterns) | PROPOSAL (SPEC principle DESIGN §6) |
| Variants and sizes | Single pattern | PROPOSAL |
| States | n/a | SPEC DESIGN §8 state list; details PROPOSAL |
| Behaviour and animation | Timer pauses on hover. Reduced motion: no movement, opacity change only or instant. | PROPOSAL (01 section b) |
| Keyboard and accessibility | Never delays focus; no keyboard effect | PROPOSAL (goal SPEC DESIGN §10) |
| Used on | Toast | SPEC screen files 10-15, 20, 21 |
| How we will demonstrate it | Slide up and fade 200 ms; leave 150 ms; stack max 3 | PROPOSAL (after install approval) |

| # | Check | Expected | Kind |
|---|---|---|---|
| 1 | Normal motion | Plays as described | visual |
| 2 | Reduced-motion setting on | No movement | edge |
| 3 | Fast repeated use | Never feels slow | edge |


---

## Group: Accounting composites

### LineItemsGrid

| Item | Detail | Tag |
|---|---|---|
| Source | Composite on Table, ItemPicker, MoneyInput; keyboard-first line entry | SPEC app-flow §5.2; PROTO App.tsx line editor |
| Variants and sizes | Invoice, bill, credit note (quantity capped), challan; stock vs free-text lines | PROPOSAL |
| States | default, focus cell, error (incomplete row highlighted), read-only, locked | SPEC DESIGN §8 state list; details PROPOSAL |
| Behaviour and animation | Row add 150 ms; no animation on edit. Reduced motion: no movement, opacity change only or instant. | PROPOSAL (01 section b) |
| Keyboard and accessibility | Tab and Enter move cell to cell; Enter on last cell adds a line; remove button labelled | PROPOSAL (goal SPEC DESIGN §10) |
| Used on | S14.2, S14.4, S14.5, S14.6, S14.7, S20.5, S20.7, S20.9 | SPEC screen files 10-15, 20, 21 |
| How we will demonstrate it | Ten lines, keyboard only | PROPOSAL (after install approval) |

| # | Check | Expected | Kind |
|---|---|---|---|
| 1 | Enter on last cell | New line | action |
| 2 | Incomplete row | Blocks save, highlighted | error |
| 3 | Credit-note qty above returnable | Refused | error |
| 4 | Amount alignment | Right | visual |

### TotalsPanel

| Item | Detail | Tag |
|---|---|---|
| Source | Composite: Subtotal, discount, extra charge, tax, Amount before rounding, Round off, Total | SPEC PRD §5.5; Q23 not built |
| Variants and sizes | Sales, purchase (adds Bill discount), compact | PROPOSAL |
| States | default, read-only | SPEC DESIGN §8 state list; details PROPOSAL |
| Behaviour and animation | Figure change instant | PROPOSAL (01 section b) |
| Keyboard and accessibility | Total in polite live region | PROPOSAL (goal SPEC DESIGN §10) |
| Used on | S14.2, S14.3, S14.4, S14.5, S20.7, S20.8 | SPEC screen files 10-15, 20, 21 |
| How we will demonstrate it | Round-off example ₹1,234.50 | PROPOSAL (after install approval) |

| # | Check | Expected | Kind |
|---|---|---|---|
| 1 | Totals equal server | Yes | action |
| 2 | Round-off row (after Q23) | +0.50, total 1,235 | visual |
| 3 | Alignment | Right | visual |

### StatementView

| Item | Detail | Tag |
|---|---|---|
| Source | Composite: dated list with running balance, plain 'Billed / Received / Balance' wording | SPEC app-flow §3.4; PROPOSAL (component) |
| Variants and sizes | Customer, supplier, bank register | PROPOSAL |
| States | default, loading, empty | SPEC DESIGN §8 state list; details PROPOSAL |
| Behaviour and animation | None | PROPOSAL (01 section b) |
| Keyboard and accessibility | Table semantics | PROPOSAL (goal SPEC DESIGN §10) |
| Used on | S12.4, S20.4, S21.2, S21.7 | SPEC screen files 10-15, 20, 21 |
| How we will demonstrate it | Customer statement | PROPOSAL (after install approval) |

| # | Check | Expected | Kind |
|---|---|---|---|
| 1 | Closing balance | Equals report | action |
| 2 | Wording | No debit or credit | visual |
| 3 | Print | Same figures | action |

### ReportViewer

| Item | Detail | Tag |
|---|---|---|
| Source | Composite: report table with header (period, business), Customize panel, ExportMenu | PROPOSAL (component list; STATUS #2) |
| Variants and sizes | Table; with chart (dataviz skill) | PROPOSAL |
| States | default, loading, empty, error | SPEC DESIGN §8 state list; details PROPOSAL |
| Behaviour and animation | None | PROPOSAL (01 section b) |
| Keyboard and accessibility | Table semantics; charts have text alternative | PROPOSAL (goal SPEC DESIGN §10) |
| Used on | S21.7, S23.x | SPEC screen files 10-15, 20, 21 |
| How we will demonstrate it | Profit and Loss | PROPOSAL (after install approval) |

| # | Check | Expected | Kind |
|---|---|---|---|
| 1 | Figures match API | Yes | action |
| 2 | Period filter | Applies | action |
| 3 | Export | Same as screen | action |

### ReportCustomizePanel

| Item | Detail | Tag |
|---|---|---|
| Source | Composite on Sheet: columns, grouping, filters | PROPOSAL (component list; STATUS #2) |
| Variants and sizes | Reports | PROPOSAL |
| States | default, open | SPEC DESIGN §8 state list; details PROPOSAL |
| Behaviour and animation | Sheet 200 ms. Reduced motion: no movement, opacity change only or instant. | PROPOSAL (01 section b) |
| Keyboard and accessibility | As Sheet | PROPOSAL (goal SPEC DESIGN §10) |
| Used on | S23.3 | SPEC screen files 10-15, 20, 21 |
| How we will demonstrate it | Column toggles | PROPOSAL (after install approval) |

| # | Check | Expected | Kind |
|---|---|---|---|
| 1 | Hide column | Gone | action |
| 2 | Reset | Defaults | action |
| 3 | Saved | Per report | edge |

### ExportMenu

| Item | Detail | Tag |
|---|---|---|
| Source | Composite on DropdownMenu: PDF, Excel, CSV (CSV and JSON only until Q16) | SPEC app-flow §3.4; BUILT export-routes.ts (CSV/JSON) |
| Variants and sizes | Per screen | PROPOSAL |
| States | default, loading, error | SPEC DESIGN §8 state list; details PROPOSAL |
| Behaviour and animation | Spinner on item | PROPOSAL (01 section b) |
| Keyboard and accessibility | Menu keys | PROPOSAL (goal SPEC DESIGN §10) |
| Used on | S12.1, S12.4, S14.1, S20.1, S20.4, S20.6, S20.11, S20.15 | SPEC screen files 10-15, 20, 21 |
| How we will demonstrate it | Menu with formats | PROPOSAL (after install approval) |

| # | Check | Expected | Kind |
|---|---|---|---|
| 1 | Download | File opens | action |
| 2 | Failure | Retry message | error |
| 3 | Data | Same as screen | edge |

### AttachmentDropzone

| Item | Detail | Tag |
|---|---|---|
| Source | Composite: drop or choose; list, download, remove; type and 10 MiB messages | BUILT attachment-routes.ts; PROPOSAL (component) |
| Variants and sizes | Single list, with preview | PROPOSAL |
| States | default, drag-over, uploading (progress), error | SPEC DESIGN §8 state list; details PROPOSAL |
| Behaviour and animation | Drag-over highlight 100 ms. Reduced motion: no movement, opacity change only or instant. | PROPOSAL (01 section b) |
| Keyboard and accessibility | Choose-file button works without drag | PROPOSAL (goal SPEC DESIGN §10) |
| Used on | S14.8, S12.3, S20.3, S20.7, S20.8, S20.12, S21.10, S13.2 (image) | SPEC screen files 10-15, 20, 21 |
| How we will demonstrate it | Upload valid and invalid files | PROPOSAL (after install approval) |

| # | Check | Expected | Kind |
|---|---|---|---|
| 1 | 11 MB | Refused with reason | error |
| 2 | Wrong type | Refused | error |
| 3 | Keyboard choose | Works | action |

### AuditTrailPanel

| Item | Detail | Tag |
|---|---|---|
| Source | Composite: 'When / What happened' list from audit events | BUILT GET /audit-events; PROPOSAL (component) |
| Variants and sizes | Per entity, global (Admin) | PROPOSAL |
| States | default, loading, empty | SPEC DESIGN §8 state list; details PROPOSAL |
| Behaviour and animation | None | PROPOSAL (01 section b) |
| Keyboard and accessibility | List semantics | PROPOSAL (goal SPEC DESIGN §10) |
| Used on | S12.3 History, S14.3, S20.x | SPEC screen files 10-15, 20, 21 |
| How we will demonstrate it | Entity history | PROPOSAL (after install approval) |

| # | Check | Expected | Kind |
|---|---|---|---|
| 1 | After an edit | Event listed | action |
| 2 | Wording | Plain | visual |
| 3 | Order | Newest first | edge |

### ImportWizard

| Item | Detail | Tag |
|---|---|---|
| Source | Composite: Upload, Preview (bad rows listed), Confirm, Result | BUILT /imports/preview and /imports/commit; PROPOSAL (component) |
| Variants and sizes | Opening balances, expenses, bank statements | PROPOSAL |
| States | step 1 to 4, error, importing (progress) | SPEC DESIGN §8 state list; details PROPOSAL |
| Behaviour and animation | Step change 150 ms. Reduced motion: no movement, opacity change only or instant. | PROPOSAL (01 section b) |
| Keyboard and accessibility | aria-current on step; file choose by button | PROPOSAL (goal SPEC DESIGN §10) |
| Used on | S10.7, S20.13, S21.3 | SPEC screen files 10-15, 20, 21 |
| How we will demonstrate it | Sample file with one bad row | PROPOSAL (after install approval) |

| # | Check | Expected | Kind |
|---|---|---|---|
| 1 | Bad row | Listed with reason, skipped | error |
| 2 | Preview | Writes nothing | edge |
| 3 | Repeat import | Rule shown | edge |

### FilterBar

| Item | Detail | Tag |
|---|---|---|
| Source | Composite: search, selects, date range, chips | PROPOSAL (component list; STATUS #2) |
| Variants and sizes | Lists, reports | PROPOSAL |
| States | default, active filters, clear | SPEC DESIGN §8 state list; details PROPOSAL |
| Behaviour and animation | None | PROPOSAL (01 section b) |
| Keyboard and accessibility | Fields labelled; Clear button | PROPOSAL (goal SPEC DESIGN §10) |
| Used on | S12.1, S13.1, S14.1, S15.3, S11.6, S20.x | SPEC screen files 10-15, 20, 21 |
| How we will demonstrate it | Status chips and date range | PROPOSAL (after install approval) |

| # | Check | Expected | Kind |
|---|---|---|---|
| 1 | Clear filters | Back to default | action |
| 2 | Combined filters | Narrow correctly | edge |
| 3 | Reader | Announces result count | edge |

### TodayBadge

| Item | Detail | Tag |
|---|---|---|
| Source | Composite: shows the settable 'today'; amber when not the real date | SPEC S17-13; backend route OPEN (O11.4) |
| Variants and sizes | Normal, overridden | PROPOSAL |
| States | default, hover, open | SPEC DESIGN §8 state list; details PROPOSAL |
| Behaviour and animation | Popover 150 ms. Reduced motion: no movement, opacity change only or instant. | PROPOSAL (01 section b) |
| Keyboard and accessibility | Button opens Calendar popover | PROPOSAL (goal SPEC DESIGN §10) |
| Used on | S11.3 (read by every dated editor) | SPEC screen files 10-15, 20, 21 |
| How we will demonstrate it | Normal and overridden | PROPOSAL (after install approval) |

| # | Check | Expected | Kind |
|---|---|---|---|
| 1 | Overridden | Amber | visual |
| 2 | Default dates | Follow it | action |
| 3 | Not-real-date warning | Visible | edge |

### MoneyText

| Item | Detail | Tag |
|---|---|---|
| Source | Composite: right-aligned tabular figures, grouping and ₹ per Settings; negative rule OPEN | SPEC DESIGN §7 |
| Variants and sizes | Normal, bold total, muted, large (StatTile) | PROPOSAL |
| States | default | SPEC DESIGN §8 state list; details PROPOSAL |
| Behaviour and animation | None | PROPOSAL (01 section b) |
| Keyboard and accessibility | Negative read as 'minus' | PROPOSAL (goal SPEC DESIGN §10) |
| Used on | All money displays | SPEC screen files 10-15, 20, 21 |
| How we will demonstrate it | Samples 0, 1,234.50, 10,00,000.00, negative | PROPOSAL (after install approval) |

| # | Check | Expected | Kind |
|---|---|---|---|
| 1 | Indian grouping | 10,00,000.00 | visual |
| 2 | Decimals in a column | Line up | visual |
| 3 | Negative | Per decision (O-F5) | edge |

### DocumentView

| Item | Detail | Tag |
|---|---|---|
| Source | NEW. Read-only printable layout for invoice, quotation, credit note (distinct), challan (no prices) | PROPOSAL (new component, S14 file; SPEC DESIGN §8 print layout) |
| Variants and sizes | Invoice, quotation, credit note, challan | PROPOSAL |
| States | default, cancelled (struck), history | SPEC DESIGN §8 state list; details PROPOSAL |
| Behaviour and animation | None | PROPOSAL (01 section b) |
| Keyboard and accessibility | Print button | PROPOSAL (goal SPEC DESIGN §10) |
| Used on | S14.3, S14.4, S14.5, S14.6 | SPEC screen files 10-15, 20, 21 |
| How we will demonstrate it | Same invoice on screen and in print preview | PROPOSAL (after install approval) |

| # | Check | Expected | Kind |
|---|---|---|---|
| 1 | Credit note vs invoice | Clearly different | visual |
| 2 | Challan print | No prices | visual |
| 3 | Print preview | Fits A4 | visual |


---

## Cross-check: component to screens (all 12 group files, 10-15 and 20-25)

The Screens column is built by scanning every screen section of the twelve files for the component name. Components a screen reaches only through another component are noted in the Flag column.

| Component | Screens using it | Group files | Flag |
|---|---|---|---|
| AppShell | S10.11; S11.1 | 10, 11 |  |
| SidebarNav | S11.1 | 11 |  |
| TopBar | S11.1, S11.2, S11.3; S24.4 | 11, 24 |  |
| CompanySwitcher | S11.1, S11.2 | 11 |  |
| PageHeader | S10.4; S12.1, S12.2, S12.3, S12.4; S13.1, S13.2; S14.1, S14.2, S14.3, S14.4, S14.5; S15.3; S20.1, S20.3, S20.5, S20.6, S20.7, S20.8, S20.9, S20.10, S20.11, S20.12, S20.14, S20.15; S21.1, S21.2, S21.4, S21.5, S21.6, S21.8, S21.9; S22.1, S22.3, S22.4, S22.8, S22.9; S23.1, S23.2; S24.1, S24.3, S24.6; S25.1 | 10, 12, 13, 14, 15, 20, 21, 22, 23, 24, 25 |  |
| Sidebar | S11.1; S12.1; S13.1; S14.1, S14.4, S14.5, S14.6, S14.7; S15.3; S20.1, S20.5, S20.6, S20.11; S21.1; S22.1; S23.1; S24.1 | 11, 12, 13, 14, 15, 20, 21, 22, 23, 24 | Reached through AppShell (S11.1) |
| Breadcrumb | S11.1; S23.9 | 11, 23 |  |
| Tabs | S10.4, S10.7; S12.3; S14.3, S14.7; S20.3, S20.15; S21.4; S22.3; S23.3, S23.8; S24.5 | 10, 12, 14, 20, 21, 22, 23, 24 |  |
| Separator | Inside menus and cards (no screen uses it alone) |  | Used inside menus and cards; Named only in the group files' component tables or inside other components; list from the catalogue section |
| ScrollArea | Inside Sheet and wide DataTable (no screen names it) |  | Used inside Sheet and wide tables; Named only in the group files' component tables or inside other components; list from the catalogue section |
| Button | S10.1, S10.2, S10.3, S10.4, S10.5, S10.6, S10.7, S10.8, S10.9, S10.10; S11.4; S12.2, S12.5; S13.3, S13.6; S15.1, S15.2; S20.2, S20.5, S20.15; S21.4, S21.6; S22.2, S22.4, S22.8; S23.1, S23.2, S23.3; S24.4; S25.6, S25.7, S25.8, S25.9, S25.11 | 10, 11, 12, 13, 15, 20, 21, 22, 23, 24, 25 |  |
| IconButton | Row menus, S13.1, S14.2 (remove line), S11.1 |  | Named only in the group files' component tables or inside other components; list from the catalogue section |
| DropdownMenu | S12.1, S12.3; S20.8, S20.14; S22.5; S23.15 | 12, 20, 22, 23 |  |
| Command | S11.1, S11.2; S12.1 | 11, 12 | Also inside Combobox and CompanySwitcher |
| Tooltip | IconButton, collapsed sidebar, disabled buttons |  | Also on IconButton and disabled buttons; Named only in the group files' component tables or inside other components; list from the catalogue section |
| HoverCard | none |  | Used by no screen |
| Input | S10.2, S10.3, S10.4, S10.6, S10.8, S10.10, S10.12; S12.1, S12.2; S13.2, S13.3, S13.5; S14.2, S14.5, S14.7; S15.1, S15.4; S20.1, S20.2, S20.7, S20.10, S20.12, S20.16; S21.1, S21.8, S21.9; S22.2, S22.4; S23.1; S24.5, S24.6, S24.9, S24.10; S25.7 | 10, 12, 13, 14, 15, 20, 21, 22, 23, 24, 25 |  |
| Textarea | S12.2, S12.6; S13.2, S13.5; S14.2, S14.3; S15.1, S15.6, S15.7; S20.2, S20.9; S24.9, S24.10; S25.3 | 12, 13, 14, 15, 20, 24, 25 |  |
| Select | S10.4, S10.6; S11.6; S12.1, S12.2; S13.3; S14.2, S14.7; S15.1, S15.4; S20.2, S20.6, S20.7, S20.10, S20.12, S20.13, S20.15, S20.16; S21.1, S21.3, S21.4, S21.5, S21.8, S21.9; S22.3; S23.3, S23.16; S24.3, S24.6, S24.7, S24.11; S25.4, S25.6, S25.8 | 10, 11, 12, 13, 14, 15, 20, 21, 22, 23, 24, 25 |  |
| Combobox | S10.4, S10.7; S13.2; S14.6; S15.4; S20.9; S21.4, S21.5; S23.3, S23.10; S24.6 | 10, 13, 14, 15, 20, 21, 23, 24 |  |
| DatePicker | Inside DateInput |  | Also inside DateInput; Named only in the group files' component tables or inside other components; list from the catalogue section |
| Calendar | S11.3 | 11 | Also inside DatePicker |
| Checkbox | S15.2; S21.6; S24.7; S25.5, S25.8 | 15, 21, 24, 25 |  |
| RadioGroup | S10.2; S12.5; S13.3; S14.2, S14.6; S15.5; S20.7, S20.12; S21.3; S22.4, S22.9; S23.3; S24.11; S25.6, S25.7 | 10, 12, 13, 14, 15, 20, 21, 22, 23, 24, 25 |  |
| Switch | S11.2, S11.6; S13.2; S14.1, S14.2; S20.1; S21.1, S21.5; S22.3, S22.6, S22.7; S24.5, S24.6, S24.7, S24.8, S24.11; S25.10, S25.11 | 11, 13, 14, 20, 21, 22, 24, 25 |  |
| Form | S10.2, S10.3, S10.4, S10.8, S10.10, S10.12; S11.5; S12.2, S12.6; S13.2, S13.3, S13.5; S14.2; S15.1; S20.2, S20.12, S20.16; S21.1, S21.5, S21.8, S21.9; S22.2, S22.4, S22.5; S24.2, S24.8, S24.9, S24.10, S24.11 | 10, 11, 12, 13, 14, 15, 20, 21, 22, 24 |  |
| DateInput | S10.5, S10.7; S12.4; S13.3, S13.5; S14.2, S14.4, S14.5, S14.7; S15.1, S15.4, S15.6; S20.4, S20.7, S20.9, S20.10, S20.12, S20.14, S20.15, S20.16; S21.6; S22.2, S22.7, S22.9; S23.2, S23.3; S24.3, S24.4, S24.11 | 10, 12, 13, 14, 15, 20, 21, 22, 23, 24 |  |
| PartyPicker | S10.7; S12.2, S12.5; S14.2; S15.2; S20.1, S20.2, S20.5, S20.6, S20.7, S20.12, S20.14; S22.2; S23.10; S25.11 | 10, 12, 14, 15, 20, 22, 23, 25 |  |
| ItemPicker | S13.1, S13.2, S13.3, S13.5; S14.2; S20.7; S22.4; S25.11 | 13, 14, 20, 22, 25 |  |
| ScheduleField | S14.7 |  | Named only in the group files' component tables or inside other components; list from the catalogue section |
| SettingRow | S24.5 to S24.11 |  | Named only in the group files' component tables or inside other components; list from the catalogue section |
| Table | S10.3, S10.6; S12.1, S12.4, S12.5; S13.1, S13.4; S14.1, S14.8; S15.3; S20.1, S20.4, S20.6, S20.8, S20.10, S20.11, S20.13, S20.14; S21.2, S21.3, S21.4, S21.5, S21.6, S21.7, S21.8, S21.9; S22.1; S23.4, S23.5, S23.7, S23.8, S23.11, S23.16; S24.2, S24.3, S24.5, S24.7; S25.1, S25.2, S25.3, S25.4, S25.7 | 10, 12, 13, 14, 15, 20, 21, 22, 23, 24, 25 |  |
| DataTable | S10.4, S10.7; S12.1, S12.3; S13.1, S13.4, S13.5, S13.6; S14.1, S14.4, S14.6, S14.7; S15.2, S15.3; S20.1, S20.3, S20.5, S20.6, S20.9, S20.11, S20.14, S20.15, S20.16; S21.1, S21.2, S21.4, S21.5, S21.7, S21.8, S21.9; S22.1, S22.3; S24.2, S24.3, S24.5, S24.6, S24.7; S25.1, S25.2, S25.3, S25.7 | 10, 12, 13, 14, 15, 20, 21, 22, 24, 25 |  |
| ColumnPrefsMenu | S12.1 and other DataTables |  | Named only in the group files' component tables or inside other components; list from the catalogue section |
| Pagination | S12.1 | 12 |  |
| Card | S10.1, S10.5, S10.8, S10.9, S10.10, S10.12; S11.6; S12.3, S12.5; S13.6; S14.3, S14.5; S15.4; S20.3, S20.10, S20.13, S20.15; S21.6; S22.3; S23.1, S23.5; S24.1, S24.4; S25.4, S25.7, S25.9 | 10, 11, 12, 13, 14, 15, 20, 21, 22, 23, 24, 25 |  |
| Badge | S11.2, S11.3; S20.8; S23.5, S23.6, S23.7, S23.8, S23.12; S24.4; S25.9, S25.10 | 11, 20, 23, 24, 25 | Base of StatusChip, FairStatusChip, HistoryMarker |
| StatusChip | S10.9; S11.5; S12.1, S12.3; S13.1; S14.1, S14.2, S14.3, S14.5, S14.6; S15.3; S20.1, S20.3, S20.5, S20.6, S20.8, S20.9, S20.10, S20.11; S21.1; S22.1; S24.3; S25.11 | 10, 11, 12, 13, 14, 15, 20, 21, 22, 24, 25 |  |
| DocumentNumberTag | S14.1, S14.2, S14.5; S15.1; S20.5, S20.9; S21.8; S22.4 | 14, 15, 20, 21, 22 |  |
| Avatar | TopBar user menu (S11.1) |  | Named only in the group files' component tables or inside other components; list from the catalogue section |
| StatTile | S12.3 | 12 |  |
| CreditBalanceCard | S12.3, S14.5, S15.4 |  | Named only in the group files' component tables or inside other components; list from the catalogue section |
| HistoryMarker | S25.10 | 25 |  |
| ReturnBadge | S20.9, S20.10, S14.5 |  | Named only in the group files' component tables or inside other components; list from the catalogue section |
| ReconcileDifferenceBar | S21.6 |  | Named only in the group files' component tables or inside other components; list from the catalogue section |
| RuleSuggestionChip | S21.4, S21.5 |  | Named only in the group files' component tables or inside other components; list from the catalogue section |
| AllocationGrid | S15.2 |  | Named only in the group files' component tables or inside other components; list from the catalogue section |
| FastSaleBar | S22.4 |  | Named only in the group files' component tables or inside other components; list from the catalogue section |
| FairStatusChip | S22.1, S22.3 |  | Named only in the group files' component tables or inside other components; list from the catalogue section |
| ReportDrillLink | S23.2 and the report screens that use ReportViewer |  | Named only in the group files' component tables or inside other components; list from the catalogue section |
| TieCheckBadge | S23.x reports with a tie-out (receivables, balance sheet, cash flow) |  | Named only in the group files' component tables or inside other components; list from the catalogue section |
| KindCard | S25.4, S25.5 |  | Named only in the group files' component tables or inside other components; list from the catalogue section |
| Dialog | S10.4, S10.11; S11.4; S12.6; S13.3; S14.1, S14.2; S15.1, S15.4, S15.5, S15.6, S15.7; S20.3, S20.10, S20.12, S20.14, S20.16; S21.4, S21.8, S21.9; S24.3, S24.5, S24.6; S25.3, S25.7, S25.8, S25.10, S25.11 | 10, 11, 12, 13, 14, 15, 20, 21, 24, 25 |  |
| AlertDialog | S10.11; S11.4; S12.6; S15.6; S20.2, S20.8; S21.5, S21.10; S25.8, S25.11 | 10, 11, 12, 15, 20, 21, 25 |  |
| Sheet | S11.6; S12.2; S13.2, S13.3, S13.5; S14.2; S15.1; S20.2, S20.3, S20.15; S21.1, S21.4, S21.5; S22.1, S22.2, S22.3, S22.7; S23.1, S23.2, S23.3, S23.6, S23.8; S24.7 | 11, 12, 13, 14, 15, 20, 21, 22, 23, 24 |  |
| Popover | S11.2, S11.3 | 11 | Also inside CompanySwitcher and DatePicker |
| Toast | S10.3, S10.4, S10.5, S10.6, S10.7; S11.1, S11.3, S11.4, S11.5; S12.1, S12.2, S12.3, S12.4, S12.5, S12.6; S13.2, S13.5; S14.1, S14.2, S14.3, S14.4, S14.5, S14.6, S14.8; S15.1, S15.2, S15.4, S15.6, S15.7; S20.1, S20.2, S20.3, S20.5, S20.7, S20.8, S20.13, S20.14, S20.16; S21.1, S21.3, S21.4, S21.5, S21.6, S21.7, S21.8, S21.9, S21.10; S22.2, S22.4, S22.6, S22.7, S22.8; S23.3, S23.16; S24.3, S24.5, S24.6, S24.7, S24.9, S24.10; S25.2, S25.10, S25.11 | 10, 11, 12, 13, 14, 15, 20, 21, 22, 23, 24, 25 |  |
| ConfirmDialog | S12.2, S12.6; S14.8; S24.3; S25.3, S25.10 | 12, 14, 24, 25 |  |
| BackdateConfirm | S10.7; S11.4; S13.3; S15.1; S20.7, S20.8, S20.10, S20.16; S21.4; S22.5; S24.4 | 10, 11, 13, 15, 20, 21, 22, 24 |  |
| CancelWithReversalDialog | S13.5; S14.3, S14.5; S15.7; S20.5, S20.8; S21.8 | 13, 14, 15, 20, 21 |  |
| RecoveryCodeCard | S10.8, S10.12 |  | Named only in the group files' component tables or inside other components; list from the catalogue section |
| Alert | S10.1, S10.3, S10.5, S10.8, S10.10, S10.11; S11.1, S11.5; S12.2, S12.6; S13.2, S13.3, S13.4; S14.2, S14.3, S14.4, S14.7; S15.7; S20.1, S20.2, S20.7, S20.8, S20.9, S20.13, S20.16; S21.3, S21.4, S21.10; S22.2; S23.2, S23.15; S24.2, S24.4, S24.6; S25.1, S25.4, S25.5, S25.7, S25.8, S25.11 | 10, 11, 12, 13, 14, 15, 20, 21, 22, 23, 24, 25 |  |
| Skeleton | S11.2, S11.5, S11.6; S20.1, S20.3, S20.6, S20.11, S20.15; S21.2, S21.7; S22.1, S22.3; S23.2, S23.3, S23.5, S23.6, S23.8, S23.10, S23.12 | 11, 20, 21, 22, 23 | Also inside LoadingState |
| Progress | S10.2; S20.13; S21.3, S21.4, S21.10; S25.4, S25.5, S25.7, S25.8, S25.9 | 10, 20, 21, 25 |  |
| Accordion | S23.7 | 23 |  |
| Collapsible | none |  | Used by no screen |
| EmptyState | S11.5, S11.6; S20.1, S20.3 | 11, 20 |  |
| ErrorState | S10.10; S11.5; S20.1, S20.7 | 10, 11, 20 |  |
| LoadingState | S11.5 | 11 |  |
| LockedPeriodBanner | S10.5, S10.7; S11.1, S11.3, S11.4, S11.5; S13.3; S14.2, S14.3; S15.1; S20.7, S20.8; S25.3 | 10, 11, 13, 14, 15, 20, 25 |  |
| DuplicateWarning | S13.2 | 13 |  |
| PostingPreview | S13.3, S13.5, S13.6 |  | Named only in the group files' component tables or inside other components; list from the catalogue section |
| WillPostList | S21.4 |  | Named only in the group files' component tables or inside other components; list from the catalogue section |
| ApiProvider | S11.5 (all screens) |  | Named only in the group files' component tables or inside other components; list from the catalogue section |
| IdleTimerProvider | S10.11 |  | Named only in the group files' component tables or inside other components; list from the catalogue section |
| DraftIndicator | S14.2, S14.4, S20.7 |  | Named only in the group files' component tables or inside other components; list from the catalogue section |
| SetupStepper | S10.2 to S10.9 |  | Named only in the group files' component tables or inside other components; list from the catalogue section |
| ComingSoonCard | S24.x settings pages that have no backend |  | Named only in the group files' component tables or inside other components; list from the catalogue section |
| ChainStatusBanner | S25.1, S25.9 |  | Named only in the group files' component tables or inside other components; list from the catalogue section |
| LineItemsGrid | S14.2, S14.4, S14.5, S14.6, S14.7; S20.5, S20.7, S20.9; S21.9; S22.4, S22.8 | 14, 20, 21, 22 |  |
| TotalsPanel | S14.2, S14.3, S14.4, S14.5; S20.4, S20.7, S20.8, S20.10; S21.2; S22.4; S23.4 | 14, 20, 21, 22, 23 |  |
| StatementView | S12.4; S20.4; S22.9; S23.13 | 12, 20, 22, 23 |  |
| ReportViewer | S21.7; S22.3; S23.1, S23.2, S23.3, S23.4, S23.5, S23.6, S23.7, S23.8, S23.9, S23.11, S23.12, S23.13, S23.14 | 21, 22, 23 |  |
| ReportCustomizePanel | S23.3 |  | Named only in the group files' component tables or inside other components; list from the catalogue section |
| ExportMenu | S12.4; S20.1, S20.4, S20.6; S22.9; S23.2, S23.15; S25.1, S25.6 | 12, 20, 22, 23, 25 |  |
| AttachmentDropzone | S10.2; S12.3; S13.2; S14.2, S14.8; S20.3, S20.7, S20.8, S20.12, S20.13; S21.3, S21.10; S24.10 | 10, 12, 13, 14, 20, 21, 24 |  |
| AuditTrailPanel | S12.3; S14.3; S20.8, S20.12; S25.1 | 12, 14, 20, 25 |  |
| ImportWizard | S10.7; S20.13; S21.3; S23.16; S25.4, S25.5 | 10, 20, 21, 23, 25 |  |
| FilterBar | S11.6; S12.1; S13.1; S14.1; S15.3; S20.1, S20.6, S20.11; S21.2; S22.1; S23.7; S25.1, S25.6 | 11, 12, 13, 14, 15, 20, 21, 22, 23, 25 |  |
| TodayBadge | S11.1, S11.3, S11.4; S13.3, S13.5; S14.2; S15.1; S20.7; S23.2; S24.4 | 11, 13, 14, 15, 20, 23, 24 |  |
| DocumentView | S14.3, S14.4, S14.5, S14.6 |  | Named only in the group files' component tables or inside other components; list from the catalogue section |

### Components named by screens that were not in the fixed vocabulary (all have a section above)

| Component | Named in | Handling |
|---|---|---|
| SetupStepper, RecoveryCodeCard, IdleTimerProvider | 10 file | Section above, PROPOSAL awaiting approval |
| StatTile, ApiProvider | 11 file | Section above, PROPOSAL awaiting approval |
| ColumnPrefsMenu, DuplicateWarning | 12 file | Section above, PROPOSAL awaiting approval |
| PostingPreview | 13 file | Section above, PROPOSAL awaiting approval |
| DraftIndicator, DocumentView, ScheduleField | 14 file | Section above, PROPOSAL awaiting approval |
| AllocationGrid, CreditBalanceCard | 15 file | Section above, PROPOSAL awaiting approval |
| ReturnBadge, HistoryMarker | 20 file | Section above, PROPOSAL awaiting approval |
| ReconcileDifferenceBar, WillPostList, RuleSuggestionChip | 21 file | Section above, PROPOSAL awaiting approval |
| FastSaleBar, FairStatusChip | 22 file | Section above, PROPOSAL awaiting approval |
| ReportDrillLink, TieCheckBadge | 23 file | Section above, PROPOSAL awaiting approval |
| ComingSoonCard, SettingRow | 24 file | Section above, PROPOSAL awaiting approval |
| HistoryMarker, ChainStatusBanner, KindCard | 25 file | Section above, PROPOSAL awaiting approval |

### Summary

Sections: 98. Components found in no screen section of the twelve files: HoverCard, Collapsible. Every component in a 'New components needed' table of the twelve files has a section.

---

## Appendix — 21st.dev candidates (first pass, 23 Nov 2026)

This list comes from one pass over 21st.dev's search listings. No component page was opened, so each
entry is just the listing's title and author. **Nothing is chosen yet:** we pick at install time, after
the install is approved. Every row is a `PROPOSAL`.

| Need | Used by (our component) | Candidate 1 | Candidate 2 |
|---|---|---|---|
| App sidebar / dashboard shell | AppShell, SidebarNav | [Sidebar — shadcn](https://21st.dev/@shadcn/components/sidebar) | [Dashboard Shell — Isaiah](https://21st.dev/@isaiahbjork/components/app-dashboard-shell) |
| Data table (sort, filter, bulk select) | DataTable | [Data Table — shadcn](https://21st.dev/@shadcn/components/data-table) | [Data Table with bulk actions — M. Uvaish](https://21st.dev/@uvain/components/data-table-bulk-actions) |
| Stepper / wizard | SetupStepper, ImportWizard | [Stepper with labels — Origin UI](https://21st.dev/@originui/components/stepper/with-labels) | [Multistep Form — Arihant Jain](https://21st.dev/@arihantcodes_1f7b8c4d/components/multistep-form) |
| File upload dropzone | AttachmentDropzone | [File Upload — Ruixen](https://21st.dev/@ruixen.ui/components/file-upload) | [Dropzone — Hayden Bleasel](https://21st.dev/@haydenbleasel/components/dropzone) |
| Date picker | DatePicker, DateInput | [Date picker — shadcn](https://21st.dev/@shadcn/components/date-picker) | [DatePicker format options — HeroUI](https://21st.dev/@hero_ui/components/heroui-date-picker/format-options) |
| Command palette | Command | [Command — shadcn](https://21st.dev/@shadcn/components/command) | [Command Menu — Preet Suthar](https://21st.dev/@preetsuthar17/components/command-menu) |
| Toast / notification | Toast (O-F1) | [Sonner — shadcn](https://21st.dev/@shadcn/components/sonner) | [Toast with action button — Bundui](https://21st.dev/@bundui/components/toast11) |
| Stat / KPI card | StatTile | [Card — Wensity Labs](https://21st.dev/@wensity/components/card) | [Data Card — lailai0916](https://21st.dev/@lailai0916/components/data-card) |
| Number input | MoneyInput (base only: none of them is currency- or paise-aware, so the money logic stays ours) | [Number Stepper — alexisroe](https://21st.dev/@alexisroe/components/number-input) | [Number Field — HeroUI](https://21st.dev/@hero_ui/components/heroui-number-field) |
| Animated tabs / transitions | Tabs, page-change motion | [Animated Tabs — Build UI](https://21st.dev/@builduilabs/components/animated-tabs) | [Transition Panel with tabs — ibelick](https://21st.dev/@ibelick/components/transition-panel/with-tabs) |

What to check when choosing:
- It looks right with our tokens (no default generic-shadcn look, DESIGN §12).
- It works by keyboard and screen reader.
- Its motion honours "reduce motion".
- Its licence allows our use.
- It adds no extra dependency without approval.
