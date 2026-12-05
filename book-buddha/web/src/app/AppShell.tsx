import { useCallback, useState, type ReactElement } from "react";
import { Outlet } from "react-router";
import { BusinessProvider } from "./BusinessSwitcher.js";
import { Sidebar } from "./Sidebar.js";
import { TopBar } from "./TopBar.js";

const COLLAPSED_KEY = "bb.navCollapsed";

function readCollapsed(): boolean {
  try {
    return localStorage.getItem(COLLAPSED_KEY) === "true";
  } catch {
    return false;
  }
}

export function AppShell(): ReactElement {
  const [collapsed, setCollapsed] = useState(readCollapsed);
  const toggle = useCallback(() => {
    setCollapsed((c) => {
      try {
        localStorage.setItem(COLLAPSED_KEY, String(!c));
      } catch {
        // storage unavailable: lasts for this visit only
      }
      return !c;
    });
  }, []);

  return (
    <BusinessProvider>
      <div className="flex min-h-screen bg-bg font-sans text-body text-text">
        <Sidebar collapsed={collapsed} onToggle={toggle} />
        <div className="flex min-w-0 flex-1 flex-col">
          <TopBar />
          <main className="flex min-w-0 flex-1 flex-col gap-ds-6 px-ds-8 pb-ds-8 pt-ds-6">
            <Outlet />
          </main>
        </div>
      </div>
    </BusinessProvider>
  );
}
