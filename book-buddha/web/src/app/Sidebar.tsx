import { Fragment, useEffect, type ReactElement } from "react";
import { Link, matchPath, useLocation, useMatch, useResolvedPath } from "react-router";
import { Tip } from "../components/ui/tooltip.js";
import { ComingSoon } from "../ui/ComingSoon.js";
import {
  BankAccountsIcon,
  BankRulesIcon,
  BillsIcon,
  ChallansIcon,
  CreditNotesIcon,
  CustomersIcon,
  ExpensesIcon,
  HomeIcon,
  InvoicesIcon,
  OpeningBalancesIcon,
  PaymentsIcon,
  ProjectsIcon,
  PurchaseOrdersIcon,
  QuotationsIcon,
  ReconcileIcon,
  RecurringIcon,
  ReportsIcon,
  SettingsIcon,
  SidebarIcon,
  StockIcon,
  SuppliersIcon,
  SupplierPaymentsIcon,
  TransfersIcon,
} from "../ui/icons.js";
import { FOCUS_RING } from "./BusinessSwitcher.js";

interface Item {
  label: string;
  /** Route. none = greyed "Coming soon". */
  to?: string;
  icon: ReactElement;
  /** When the page path alone decides (one route is a prefix of another's), the pages this item stands for. */
  activeOn?: RegExp;
}
interface Group {
  title?: string;
  items: Item[];
}

const GROUPS: Group[] = [
  { items: [{ label: "Home", to: "/home", icon: <HomeIcon motion="lift" /> }] },
  {
    title: "Sales",
    items: [
      { label: "Customers", to: "/customers", icon: <CustomersIcon motion="lift" /> },
      { label: "Invoices", to: "/invoices", icon: <InvoicesIcon motion="draw" /> },
      { label: "Quotations", to: "/quotations", icon: <QuotationsIcon motion="quote" /> },
      { label: "Credit notes", to: "/credit-notes", icon: <CreditNotesIcon motion="draw" /> },
      { label: "Challans", to: "/challans", icon: <ChallansIcon motion="lorry" /> },
      { label: "Recurring", to: "/recurring", icon: <RecurringIcon motion="turn" /> },
      { label: "Payments", to: "/payments", icon: <PaymentsIcon motion="lift" /> },
    ],
  },
  {
    title: "Stock",
    items: [
      { label: "Items & stock", to: "/items", icon: <StockIcon motion="lift" /> },
      { label: "Projects", to: "/projects", icon: <ProjectsIcon motion="lift" /> },
    ],
  },
  {
    title: "Purchases",
    items: [
      { label: "Suppliers", to: "/suppliers", icon: <SuppliersIcon motion="lift" /> },
      { label: "Bills", to: "/bills", icon: <BillsIcon motion="draw" /> },
      { label: "Expenses", to: "/expenses", icon: <ExpensesIcon motion="rock" /> },
      { label: "Supplier payments", to: "/supplier-payments", icon: <SupplierPaymentsIcon motion="lift" /> },
      { label: "Purchase orders", icon: <PurchaseOrdersIcon motion="draw" /> },
    ],
  },
  {
    title: "Banking",
    items: [
      // "/banking" is a prefix of every bank page: Bank accounts stands for the home and one account's own pages.
      { label: "Bank accounts", to: "/banking", icon: <BankAccountsIcon motion="lift" />, activeOn: /^\/banking(\/[^/]+\/(register|import|review)|\/accounts\/(new|[^/]+\/edit))?\/?$/ },
      { label: "Reconcile", to: "/banking/reconcile", icon: <ReconcileIcon motion="rock" />, activeOn: /^\/banking\/(reconcile|reconciliations\/[^/]+|[^/]+\/reconcile)\/?$/ },
      { label: "Bank rules", to: "/banking/rules", icon: <BankRulesIcon motion="bankrules" /> },
      { label: "Transfers and vouchers", to: "/banking/movements", icon: <TransfersIcon motion="transfer" />, activeOn: /^\/banking\/(movements|vouchers|transfers)(\/|$)/ },
    ],
  },
  { title: "Insights", items: [{ label: "Reports", to: "/reports", icon: <ReportsIcon motion="reports" /> }] },
];

const FOOTER: Item[] = [
  { label: "Opening balances", to: "/opening-balances", icon: <OpeningBalancesIcon motion="book" /> },
  { label: "Settings", to: "/settings", icon: <SettingsIcon motion="turn" /> },
];

/** The menu entry that stands for this address, by the same rule the menu uses to highlight it. */
export function sectionFor(pathname: string): string | undefined {
  for (const item of [...GROUPS.flatMap((g) => g.items), ...FOOTER]) {
    if (!item.to) continue;
    const hit = item.activeOn ? item.activeOn.test(pathname) : matchPath({ path: item.to, end: false }, pathname) !== null;
    if (hit) return item.label;
  }
  // Pages the menu has no entry for still say what they are.
  if (/^\/supplier-returns(\/|$)/.test(pathname)) return "Debit notes";
  if (/^\/supplier-credits(\/|$)/.test(pathname)) return "Supplier credits";
  return undefined;
}

/**
 * 11.3: the browser tab and history say where you are ("Reconcile · Book Buddha"), not just the app's name. Lives
 * outside the menu so it also works when the menu is folded into a drawer on a narrow window.
 */
export function useSectionTitle(): void {
  const { pathname } = useLocation();
  useEffect(() => {
    const section = sectionFor(pathname);
    document.title = section === undefined ? "Book Buddha" : `${section} · Book Buddha`;
  }, [pathname]);
}

const itemBase = `flex h-9 items-center gap-3 rounded-md px-3 ${FOCUS_RING}`;
/** Collapsed icon rail, after shadcn's sidebar in icon mode: 32px square buttons with 16px icons. */
const railItem = `flex size-8 shrink-0 items-center justify-center rounded-md [&>svg]:size-4 ${FOCUS_RING}`;

function NavItem({ item, collapsed }: { item: Item; collapsed: boolean }): ReactElement {
  // Active state is worked out here, not through NavLink's className function: in the collapsed rail the
  // tooltip trigger (asChild) merges className as text, which turned that function into junk and dropped every style.
  const resolved = useResolvedPath(item.to ?? "");
  const prefixMatch = useMatch({ path: resolved.pathname, end: false }) !== null;
  const { pathname } = useLocation();
  const isActive = item.activeOn ? item.activeOn.test(pathname) : prefixMatch;
  if (!item.to) return <ComingSoon label={item.label} icon={item.icon} compact={collapsed} />;
  const state = isActive ? "bg-primary-tint text-body-medium text-primary" : "text-body text-text hover:bg-hover-tint";
  return (
    <Tip label={collapsed ? item.label : undefined} side="right">
      {/* A plain Link with aria-current set from isActive: NavLink marked "/banking" current on every bank page too,
          so screen readers heard two current pages on Reconcile, Bank rules and Transfers. */}
      <Link
        to={item.to}
        data-icon-host
        aria-current={isActive ? "page" : undefined}
        aria-label={collapsed ? item.label : undefined}
        className={`${collapsed ? railItem : itemBase} ${state}`}
      >
        {item.icon}
        {!collapsed && <span className="truncate">{item.label}</span>}
      </Link>
    </Tip>
  );
}

export function Sidebar({
  collapsed,
  onToggle,
  canToggle = true,
}: {
  collapsed: boolean;
  onToggle: () => void;
  /** False when the window is too narrow for the full menu: the icon rail is then fixed. */
  canToggle?: boolean;
}): ReactElement {
  const toggleLabel = collapsed ? "Expand menu" : "Collapse menu";
  return (
    <aside
      aria-label="Main menu"
      className={`sticky top-0 flex h-screen shrink-0 flex-col gap-1 overflow-y-auto border-r border-border bg-surface px-2 transition-[width] duration-150 motion-reduce:transition-none ${
        collapsed
          ? "w-12 items-center py-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          : "w-60 py-4"
      }`}
    >
      <div className={`flex items-center gap-3 ${collapsed ? "justify-center pb-1" : "px-2 pb-3 pt-1"}`}>
        <img src="/brand/bookbuddha-lotus.svg" alt={collapsed ? "Book Buddha" : ""} className="size-8 shrink-0" />
        {!collapsed && (
          <Tip whenTruncated label="Book Buddha">
            <span className="min-w-0 truncate text-[18px] font-bold leading-6 text-text">Book Buddha</span>
          </Tip>
        )}
      </div>
      <nav
        aria-label="Sections"
        className={`mt-2 flex flex-1 flex-col ${collapsed ? "items-center gap-1" : "gap-0.5"}`}
      >
        {GROUPS.map((g, gi) => (
          <Fragment key={g.title ?? gi}>
            {g.title && !collapsed && <div className="px-3 pb-1 pt-4 text-caption text-text-muted">{g.title}</div>}
            {g.title && collapsed && gi > 0 && <div className="my-1 w-6 border-t border-border" aria-hidden="true" />}
            {/* Greyed "not built yet" items are noise as bare icons, so the slim rail leaves them out. */}
            {g.items
              .filter((item) => !collapsed || item.to)
              .map((item) => (
                <NavItem key={item.label} item={item} collapsed={collapsed} />
              ))}
          </Fragment>
        ))}
      </nav>
      <div className={`flex flex-col border-t border-border pt-2 ${collapsed ? "items-center gap-1" : "gap-0.5"}`}>
        <nav aria-label="Settings" className={`flex flex-col ${collapsed ? "items-center gap-1" : "gap-0.5"}`}>
          {FOOTER.map((item) => (
            <NavItem key={item.label} item={item} collapsed={collapsed} />
          ))}
        </nav>
        {canToggle && (
          <Tip label={toggleLabel} side="right">
            <button
              type="button"
              onClick={onToggle}
              aria-label={toggleLabel}
              className={`${collapsed ? railItem : `${itemBase} w-full`} text-body text-text-muted hover:bg-hover-tint`}
            >
              <SidebarIcon />
              {!collapsed && <span className="truncate">Collapse menu</span>}
            </button>
          </Tip>
        )}
      </div>
    </aside>
  );
}

