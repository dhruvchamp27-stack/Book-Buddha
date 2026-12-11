import { useCallback, useEffect, useState, type ReactElement } from "react";
import { Outlet, useLocation } from "react-router";
import { Sheet, SheetContent, SheetTitle } from "../components/ui/sheet.js";
import { BusinessProvider } from "./BusinessSwitcher.js";
import { Sidebar } from "./Sidebar.js";
import { TamperBanner } from "./TamperBanner.js";
import { TopBar } from "./TopBar.js";

const COLLAPSED_KEY = "bb.navCollapsed";

/** The saved choice, or null when the person has never chosen. */
function readCollapsed(): boolean | null {
  try {
    const v = localStorage.getItem(COLLAPSED_KEY);
    return v === null ? null : v === "true";
  } catch {
    return null;
  }
}

/** Live match of a media query; false where the browser has no matchMedia (tests). */
function useMedia(query: string): boolean {
  const [on, setOn] = useState(() => typeof matchMedia === "function" && matchMedia(query).matches);
  useEffect(() => {
    if (typeof matchMedia !== "function") return;
    const mq = matchMedia(query);
    const sync = (): void => setOn(mq.matches);
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, [query]);
  return on;
}

export function AppShell(): ReactElement {
  const [saved, setSaved] = useState(readCollapsed);
  // Below 1024px the menu is always the icon rail; below 1280px it starts as the rail unless the person chose otherwise.
  const tiny = useMedia("(max-width: 1023px)");
  const narrow = useMedia("(max-width: 1279px)");
  const collapsed = tiny || (saved ?? narrow);
  const toggle = useCallback(() => {
    const next = !collapsed;
    try {
      localStorage.setItem(COLLAPSED_KEY, String(next));
    } catch {
      // storage unavailable: lasts for this visit only
    }
    setSaved(next);
  }, [collapsed]);

  // Under 1024px there is no sidebar: a button in the top bar opens the full menu over the page.
  const [menuOpen, setMenuOpen] = useState(false);
  const { pathname } = useLocation();
  useEffect(() => setMenuOpen(false), [pathname]);
  useEffect(() => {
    if (!tiny) setMenuOpen(false);
  }, [tiny]);

  return (
    <BusinessProvider>
      <div className="flex min-h-screen bg-bg font-sans text-body text-text">
        {!tiny && <Sidebar collapsed={collapsed} onToggle={toggle} canToggle />}
        {tiny && (
          <Sheet open={menuOpen} onOpenChange={setMenuOpen}>
            <SheetContent
              side="left"
              className="w-60 p-0"
              aria-describedby={undefined}
              // Picking any link closes the menu, even the page already open (no route change then).
              onClick={(e) => {
                if ((e.target as HTMLElement).closest("a")) setMenuOpen(false);
              }}
            >
              <SheetTitle className="sr-only">Main menu</SheetTitle>
              <Sidebar collapsed={false} onToggle={toggle} canToggle={false} />
            </SheetContent>
          </Sheet>
        )}
        <div className="flex min-w-0 flex-1 flex-col">
          <TamperBanner />
          <TopBar onOpenMenu={tiny ? () => setMenuOpen(true) : undefined} />
          <main className="flex min-w-0 flex-1 flex-col gap-ds-6 px-ds-4 pb-ds-8 pt-ds-6 md:px-ds-6 xl:px-ds-8">
            <Outlet />
          </main>
        </div>
      </div>
    </BusinessProvider>
  );
}

