import React, { useCallback, useEffect, useRef, useState } from "react";
import { Link, Outlet, useLocation, useNavigate, useOutletContext } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { HelpCircle, Menu, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { opsGet, type Today } from "@/lib/opsApi";
import { sectionCounts } from "@/lib/opsToday";
import type { PlatformMe } from "@/lib/platformApi";
import BrandLogo from "@/components/BrandLogo";
import { ThemeToggle } from "@/components/ThemeToggle";
import { LiveDateTime } from "@/components/LiveDateTime";
import { UserAvatarMenu } from "@/components/layout/UserAvatarMenu";
import { ALL_PAGES, locate, SIDES } from "@/components/platform-admin/opsNav";
import { OpsSwitch } from "@/components/platform-admin/OpsSwitch";
import { OpsHelp } from "@/components/platform-admin/OpsHelp";
import { OpsSearch } from "@/components/platform-admin/OpsSearch";
import { OpsTabs } from "@/components/platform-admin/OpsTabs";
import "@/components/platform-admin/ops.css";

export default function PlatformAdminLayout() {
  const { me } = useOutletContext<{ me: PlatformMe }>();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { pathname } = useLocation();
  const [menuOpen, setMenuOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const main = useRef<HTMLElement>(null);
  const { side, section, page } = locate(pathname);
  const clean = pathname.replace(/\/+$/, "");
  // An address that does not exist lights nothing in the menu.
  const known = ALL_PAGES().some(({ page: p }) => clean === p.to || (p.to !== "/admin" && clean.startsWith(`${p.to}/`)));
  // The same numbers as Today, kept a little longer here: they only feed the switch and the counts.
  const { data: today, isError } = useQuery({
    queryKey: ["ops-today"], queryFn: () => opsGet<Today>("today"), staleTime: 60_000, refetchInterval: 120_000,
  });
  const counts = today ? sectionCounts(today) : {};
  useEffect(() => {
    setMenuOpen(false);
    main.current?.scrollTo?.(0, 0);
  }, [pathname]);
  useEffect(() => {
    if (!menuOpen) return;
    const close = (e: KeyboardEvent) => { if (e.key === "Escape") setMenuOpen(false); };
    window.addEventListener("keydown", close);
    return () => window.removeEventListener("keydown", close);
  }, [menuOpen]);

  const handleOpsLogout = useCallback(() => {
    localStorage.removeItem("access_token");
    localStorage.removeItem("refresh_token");
    localStorage.removeItem("user");
    queryClient.removeQueries({ queryKey: ["platform-me"] });
    window.location.assign("/admin");
  }, [queryClient]);

  const roleSubtitle = me?.is_superuser
    ? "Mizan team, full access"
    : "Mizan team";

  return (
    <div data-side={side} className="ops flex h-dvh max-h-dvh flex-col overflow-hidden text-foreground">
      <header className="z-[2000] shrink-0 bg-white/95 dark:bg-slate-900/95 backdrop-blur-sm border-b border-slate-200 dark:border-slate-800 shadow-sm">
        <div className="px-4 sm:px-6 lg:px-8 py-3">
          <div className="flex items-center justify-between gap-4">
            <button
              type="button"
              onClick={() => setMenuOpen((open) => !open)}
              aria-expanded={menuOpen}
              aria-controls="ops-menu"
              aria-label={menuOpen ? "Close menu" : "Open menu"}
              className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-slate-200 text-slate-700 dark:border-slate-700 dark:text-slate-200 lg:hidden"
            >
              {menuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
            <button
              type="button"
              onClick={() => navigate("/admin")}
              className="flex items-center gap-3 rounded-md hover:opacity-90 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--ops-ink)]"
              aria-label="Mizan admin, Today"
            >
              <BrandLogo size="sm" />
              <div className="text-left leading-tight">
                <h1 className="hidden whitespace-nowrap text-lg font-bold select-none text-slate-900 dark:text-white sm:block">
                  Mizan admin
                </h1>
              </div>
            </button>
            <OpsSearch className="hidden w-full max-w-md md:block" />
            <div className="flex items-center gap-2 sm:gap-3 shrink-0">
              <button type="button" onClick={() => setHelpOpen(true)} aria-label="Help"
                className="inline-flex h-10 items-center gap-2 rounded-lg px-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--ops-ink)] dark:text-slate-200 dark:hover:bg-slate-800">
                <HelpCircle className="h-5 w-5" aria-hidden /><span className="hidden lg:inline">Help</span>
              </button>
              <div className="hidden xl:block"><LiveDateTime showTime={false} /></div>
              <ThemeToggle />
              <UserAvatarMenu
                variant="icon"
                userOverride={me}
                subtitle={roleSubtitle}
                onLogout={handleOpsLogout}
              />
            </div>
          </div>
          <OpsSearch className="mt-3 md:hidden" />
        </div>
      </header>
      {helpOpen ? <OpsHelp onClose={() => setHelpOpen(false)} /> : null}

      <div className="relative flex min-h-0 flex-1">
        {menuOpen ? (
          <button type="button" aria-label="Close menu" onClick={() => setMenuOpen(false)} className="absolute inset-0 z-40 bg-slate-950/50 lg:hidden" />
        ) : null}
        <aside
          id="ops-menu"
          className={cn(
            "w-72 shrink-0 flex-col border-r border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900 max-lg:absolute max-lg:inset-y-0 max-lg:left-0 max-lg:z-50",
            menuOpen ? "flex" : "hidden lg:flex",
          )}
        >
          <div className="min-h-0 flex-1 space-y-6 overflow-y-auto p-4">
            <OpsSwitch side={side} today={today} failed={isError} />
            <nav aria-label={SIDES[side].label} className="space-y-1">
              {SIDES[side].sections.map(({ id, label, icon: Icon, pages }) => {
                const on = known && id === section.id;
                return (
                  <Link
                    key={id}
                    to={pages[0].to}
                    aria-current={on ? "page" : undefined}
                    className={cn(
                      "flex items-center gap-3.5 rounded-xl px-4 py-3 text-base font-medium focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--ops-ink)]",
                      on
                        ? "bg-[var(--ops-soft)] font-semibold text-[var(--ops-ink)]"
                        : "text-slate-700 hover:bg-slate-100 hover:text-slate-950 dark:text-slate-200 dark:hover:bg-slate-800 dark:hover:text-white",
                    )}
                  >
                    <Icon className="h-5 w-5 shrink-0" aria-hidden />
                    <span className="min-w-0 flex-1">{label}</span>
                    {counts[id] ? (
                      <span className="rounded-full bg-slate-900 px-2 py-0.5 text-xs font-semibold tabular-nums text-white dark:bg-white dark:text-slate-900">
                        {counts[id]}<span className="sr-only"> to do</span>
                      </span>
                    ) : null}
                  </Link>
                );
              })}
            </nav>
          </div>
        </aside>

        <main ref={main} className="ops-page relative min-w-0 flex-1 overflow-auto">
          <div className="ops-glow pointer-events-none absolute inset-0" />
          <div className="relative">
            {known ? <OpsTabs section={section} page={page} /> : null}
            <Outlet context={{ me }} />
          </div>
        </main>
      </div>
    </div>
  );
}
