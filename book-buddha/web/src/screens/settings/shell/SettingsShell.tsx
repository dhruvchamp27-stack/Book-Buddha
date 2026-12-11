import type { ReactElement } from "react";
import { NavLink, Outlet, useLocation, useNavigate } from "react-router";
import { FOCUS_RING } from "../../../app/BusinessSwitcher.js";

/** The ten Settings pages, in the order they are listed. */
export const SETTINGS_ITEMS: ReadonlyArray<{ path: string; label: string }> = [
  { path: "business", label: "Business" },
  { path: "today", label: "Today's date" },
  { path: "accounts", label: "Chart of accounts" },
  { path: "years", label: "Financial years" },
  { path: "security", label: "Security" },
  { path: "import", label: "Import" },
  { path: "export", label: "Export" },
  { path: "backups", label: "Backups" },
  { path: "audit", label: "Audit log" },
  { path: "check", label: "Books check" },
];

/** /settings/*: a list of pages on the left (a drop-down on narrow windows) and the chosen page on the right. */
export function SettingsShell(): ReactElement {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const current = SETTINGS_ITEMS.find((i) => pathname === `/settings/${i.path}` || pathname.startsWith(`/settings/${i.path}/`));
  return (
    <div className="flex min-w-0 flex-col gap-ds-4 lg:flex-row lg:items-start lg:gap-ds-6">
      <nav aria-label="Settings pages" className="hidden w-[200px] shrink-0 flex-col gap-ds-1 lg:sticky lg:top-ds-6 lg:flex">
        {SETTINGS_ITEMS.map((item) => (
          <NavLink
            key={item.path}
            to={`/settings/${item.path}`}
            className={({ isActive }) =>
              `flex h-9 items-center rounded-md px-ds-3 ${FOCUS_RING} ${
                isActive ? "bg-primary-tint text-body-medium text-primary" : "text-body text-text hover:bg-hover-tint"
              }`
            }
          >
            {item.label}
          </NavLink>
        ))}
      </nav>
      <div className="flex flex-col gap-ds-1 lg:hidden">
        <label htmlFor="settings-page" className="text-small text-text-muted">Settings page</label>
        <select
          id="settings-page"
          value={current?.path ?? ""}
          onChange={(e) => void navigate(`/settings/${e.target.value}`)}
          className={`h-9 w-full max-w-[320px] rounded-md border border-border bg-bg px-ds-3 text-body text-text ${FOCUS_RING}`}
        >
          {SETTINGS_ITEMS.map((item) => (
            <option key={item.path} value={item.path}>{item.label}</option>
          ))}
        </select>
      </div>
      <div className="min-w-0 flex-1">
        <Outlet />
      </div>
    </div>
  );
}
