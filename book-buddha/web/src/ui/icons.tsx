import {
  BanknoteArrowDown,
  BanknoteArrowUp,
  Briefcase,
  Building,
  ClipboardList,
  FileMinus,
  FileText,
  House,
  Landmark,
  Package,
  ReceiptIndianRupee,
  Repeat,
  Scale,
  Settings,
  Users,
  Wallet,
  type LucideIcon,
} from "lucide-react";
import type { ReactElement, ReactNode, SVGProps } from "react";

/** The design's inline icons (Claude Design, Main board). 24-unit viewBox, stroke 1.5, round caps. */
export interface IconProps extends Omit<SVGProps<SVGSVGElement>, "children"> {
  /** 16 for small icons, 20 (default) for nav icons. */
  size?: 16 | 20;
  /** Hover animation family; written to `data-motion` and played by `icon-motion.css`. */
  motion?: IconMotion;
}

export type IconMotion = "lift" | "draw" | "rock" | "turn" | "reports" | "bankrules" | "filter" | "book" | "transfer" | "quote" | "lorry";

function make(paths: ReactNode): (props: IconProps) => ReactElement {
  return function Icon({ size = 20, className, motion, ...rest }: IconProps): ReactElement {
    return (
      <svg
        viewBox="0 0 24 24"
        width={size}
        height={size}
        fill="none"
        stroke="currentColor"
        strokeWidth={1.5}
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
        focusable="false"
        className={`shrink-0 ${className ?? ""}`}
        data-motion={motion}
        {...rest}
      >
        {paths}
      </svg>
    );
  };
}

/** A Lucide icon with this app's size, stroke and accessibility defaults. `name` lands in `data-icon`. */
function lucide(Comp: LucideIcon, name: string): (props: IconProps) => ReactElement {
  return function Icon({ size = 20, className, motion, ...rest }: IconProps): ReactElement {
    return (
      <Comp
        size={size}
        strokeWidth={1.5}
        aria-hidden="true"
        focusable="false"
        className={`shrink-0 ${className ?? ""}`}
        data-icon={name}
        data-motion={motion}
        {...rest}
      />
    );
  };
}

/** A hand-split icon (parts carry `data-part` so the CSS can animate them). Its own motion family is the default. */
function custom(name: IconMotion, parts: ReactNode): (props: IconProps) => ReactElement {
  return function Icon({ size = 20, className, motion = name, ...rest }: IconProps): ReactElement {
    return (
      <svg
        viewBox="0 0 24 24"
        width={size}
        height={size}
        fill="none"
        stroke="currentColor"
        strokeWidth={1.5}
        strokeLinecap="round"
        strokeLinejoin="round"
        overflow="visible"
        aria-hidden="true"
        focusable="false"
        className={`shrink-0 ${className ?? ""}`}
        data-icon={name}
        data-motion={motion}
        {...rest}
      >
        {parts}
      </svg>
    );
  };
}

export const HomeIcon = lucide(House, "home");
export const BusinessIcon = lucide(Building, "business");
export const CustomersIcon = lucide(Users, "customers");
export const SuppliersIcon = lucide(Users, "customers");
export const InvoicesIcon = lucide(FileText, "invoices");
export const CreditNotesIcon = lucide(FileMinus, "credit-notes");
export const RecurringIcon = lucide(Repeat, "recurring");
export const PaymentsIcon = lucide(BanknoteArrowDown, "payments");
export const StockIcon = lucide(Package, "stock");
export const ProjectsIcon = lucide(Briefcase, "projects");
export const BillsIcon = lucide(ReceiptIndianRupee, "bills");
export const ExpensesIcon = lucide(Wallet, "expenses");
export const SupplierPaymentsIcon = lucide(BanknoteArrowUp, "supplier-payments");
export const PurchaseOrdersIcon = lucide(ClipboardList, "purchase-orders");
export const BankAccountsIcon = lucide(Landmark, "bank-accounts");
export const ReconcileIcon = lucide(Scale, "reconcile");
export const SettingsIcon = lucide(Settings, "settings");

// Shapes from Lucide (lucide.dev), ISC licence, Copyright (c) Lucide Icons and Contributors; split into parts for animation.
export const ReportsIcon = custom(
  "reports",
  <>
    <path d="M3 3v16a2 2 0 0 0 2 2h16" />
    <path data-part="line" pathLength="1" d="m7 13 3-3 4 4 5-5" />
  </>,
);
export const BankRulesIcon = custom(
  "bankrules",
  <>
    <rect width="8" height="8" x="3" y="3" rx="2" />
    <path data-part="link" pathLength="1" d="M7 11v4a2 2 0 0 0 2 2h4" />
    <rect data-part="box2" width="8" height="8" x="13" y="13" rx="2" />
  </>,
);
export const FilterIcon = custom(
  "filter",
  <>
    <path d="M2 5h20" />
    <path data-part="mid" d="M6 12h12" />
    <path data-part="low" d="M9 19h6" />
  </>,
);
export const OpeningBalancesIcon = custom(
  "book",
  <>
    <path d="M12 5v16" />
    <path data-part="left" d="M12 5a5 5 0 0 0-4-2H4a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h4a5 5 0 0 1 4 2" />
    <path data-part="right" d="M12 5a5 5 0 0 1 4-2h4a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-4a5 5 0 0 0-4 2" />
  </>,
);
export const TransfersIcon = custom(
  "transfer",
  <>
    <g data-part="ray-top">
      <path data-part="shaft" pathLength="1" d="M20 7H4" />
      <path data-part="head" d="M8 3 4 7l4 4" />
    </g>
    <g data-part="ray-bottom">
      <path data-part="shaft" pathLength="1" d="M4 17h16" />
      <path data-part="head" d="m16 21 4-4-4-4" />
    </g>
  </>,
);
export const QuotationsIcon = custom(
  "quote",
  <>
    <path d="M14.487 7.858A1 1 0 0 1 14 7V2" />
    <path d="M20 19.645V20a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h8a2.4 2.4 0 0 1 1.704.706l2.516 2.516" />
    <path data-part="ink" pathLength="1" d="M7 18h6" />
    <path data-part="pen" d="M14.364 13.634a2 2 0 0 0-.506.854l-.837 2.87a.5.5 0 0 0 .62.62l2.87-.837a2 2 0 0 0 .854-.506l4.013-4.009a1 1 0 0 0-3.004-3.004z" />
  </>,
);
export const ChallansIcon = custom(
  "lorry",
  <>
    <path data-part="speed" d="M-5 8h4" />
    <path data-part="speed" d="M-7 12h5" />
    <path data-part="speed" d="M-5 15.5h3" />
    <g data-part="truck">
      <path d="M14 18V6a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2v11a1 1 0 0 0 1 1h2" />
      <path d="M15 18H9" />
      <path d="M19 18h2a1 1 0 0 0 1-1v-3.65a1 1 0 0 0-.22-.624l-3.48-4.35A1 1 0 0 0 17.52 8H14" />
      <circle cx="17" cy="18" r="2" />
      <circle cx="7" cy="18" r="2" />
    </g>
  </>,
);

// Plain icons used outside the sidebar.
export const SidebarIcon = make(<><rect x="3" y="4" width="18" height="16" rx="2" /><path d="M9 4v16" /></>);
export const ChevronDownIcon = make(<path d="m6 9 6 6 6-6" />);
export const SearchIcon = make(<><circle cx="11" cy="11" r="6.5" /><path d="m16 16 4.5 4.5" /></>);
export const HelpIcon = make(<><circle cx="12" cy="12" r="9" /><path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .8-1 1.5v.7" /><path d="M12 17h.01" /></>);
export const LockIcon = make(<><rect x="5" y="11" width="14" height="10" rx="2" /><path d="M8 11V8a4 4 0 0 1 8 0v3" /></>);
export const CheckIcon = make(<path d="m5 12.5 4.5 4.5L19 7.5" />);
export const PlusIcon = make(<path d="M12 5v14M5 12h14" />);
export const MoreIcon = make(
  <>
    <circle cx="12" cy="5" r="1.6" fill="currentColor" stroke="none" />
    <circle cx="12" cy="12" r="1.6" fill="currentColor" stroke="none" />
    <circle cx="12" cy="19" r="1.6" fill="currentColor" stroke="none" />
  </>,
);
export const ChevronLeftIcon = make(<path d="m15 6-6 6 6 6" />);
export const ChevronRightIcon = make(<path d="m9 6 6 6-6 6" />);
export const CloseIcon = make(<path d="M6 6l12 12M18 6 6 18" />);
export const WarningIcon = make(<><path d="M12 3 2.5 20h19z" /><path d="M12 10v4" /><path d="M12 17h.01" /></>);
export const RetryIcon = make(<><path d="M20 11a8 8 0 1 0-2.3 5.7" /><path d="M20 4v7h-7" /></>);
export const UploadIcon = make(<><path d="M12 20V9" /><path d="m7 14 5-5 5 5" /><path d="M4 4h16" /></>);
export const MenuIcon = make(<path d="M4 7h16M4 12h16M4 17h16" />);
