import React, { useCallback, useEffect, useMemo } from "react";
import { Link, Outlet, useLocation, useNavigate, useOutletContext } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Bell, HelpCircle } from "lucide-react";
import { cn } from "@/lib/utils";
import { opsGet, type Today } from "@/lib/opsApi";
import type { PlatformMe } from "@/lib/platformApi";
import BrandLogo from "@/components/BrandLogo";
import { ThemeToggle } from "@/components/ThemeToggle";
import { UserAvatarMenu } from "@/components/layout/UserAvatarMenu";
import { ALL_PAGES, NAV_GROUPS, breadcrumb, iconFor, locate } from "@/components/platform-admin/opsNav";
import { OpsHelp } from "@/components/platform-admin/OpsHelp";
import { OpsSearch } from "@/components/platform-admin/OpsSearch";
import {
  Sidebar,
  SidebarContent,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarInset,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
  SidebarRail,
  SidebarTrigger,
} from "@/components/ui/sidebar";
import { Separator } from "@/components/ui/separator";
import "@/components/platform-admin/ops.css";

function navBadges(today: Today | undefined): Record<string, number> {
  if (!today) return {};
  const pending = today.pending_signup_count ?? today.pending_signups?.length ?? 0;
  const alerts = today.alerts.filter((a) => !a.resolved_at && !a.seen_by).length;
  return {
    signups: pending,
    alerts,
  };
}

export default function PlatformAdminLayout() {
  const { me } = useOutletContext<{ me: PlatformMe }>();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { pathname } = useLocation();
  const [helpOpen, setHelpOpen] = React.useState(false);
  const { page } = locate(pathname);
  const known = ALL_PAGES().some(({ page: p }) => {
    const clean = pathname.replace(/\/+$/, "");
    return clean === p.to || (p.to !== "/admin" && clean.startsWith(`${p.to}/`));
  });
  const crumbs = breadcrumb(pathname);

  const { data: today } = useQuery({
    queryKey: ["ops-today"],
    queryFn: () => opsGet<Today>("today"),
    staleTime: 60_000,
    refetchInterval: 120_000,
  });
  const badges = useMemo(() => navBadges(today), [today]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        document.getElementById("ops-cmd-search")?.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const handleOpsLogout = useCallback(() => {
    localStorage.removeItem("access_token");
    localStorage.removeItem("refresh_token");
    localStorage.removeItem("user");
    queryClient.removeQueries({ queryKey: ["platform-me"] });
    window.location.assign("/admin");
  }, [queryClient]);

  const roleSubtitle = me?.is_superuser ? "Mizan team, full access" : "Mizan team";

  return (
    <SidebarProvider>
      <div className="ops flex min-h-dvh w-full bg-slate-50 text-foreground dark:bg-slate-950">
        <Sidebar collapsible="icon" className="border-r border-slate-200 dark:border-slate-800">
          <SidebarHeader className="p-3">
            <button
              type="button"
              onClick={() => navigate("/admin")}
              className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <BrandLogo size="sm" />
              <span className="truncate text-sm font-bold text-slate-900 group-data-[collapsible=icon]:hidden dark:text-white">
                Mizan admin
              </span>
            </button>
          </SidebarHeader>
          <SidebarContent>
            {NAV_GROUPS.map((group) => (
              <SidebarGroup key={group.id}>
                <SidebarGroupLabel>{group.label}</SidebarGroupLabel>
                <SidebarGroupContent>
                  <SidebarMenu>
                    {group.pages.map((item) => {
                      const clean = pathname.replace(/\/+$/, "");
                      const active = clean === item.to || (item.to !== "/admin" && clean.startsWith(`${item.to}/`));
                      const Icon = iconFor(item.to);
                      const badge = item.badgeKey ? badges[item.badgeKey] : 0;
                      return (
                        <SidebarMenuItem key={item.to}>
                          <SidebarMenuButton asChild isActive={active} tooltip={item.label}>
                            <Link to={item.to}>
                              <Icon className="h-4 w-4 shrink-0" />
                              <span>{item.label}</span>
                              {badge ? (
                                <span className="ml-auto rounded-full bg-slate-900 px-1.5 py-0.5 text-[10px] font-semibold text-white dark:bg-white dark:text-slate-900">
                                  {badge}
                                </span>
                              ) : null}
                            </Link>
                          </SidebarMenuButton>
                        </SidebarMenuItem>
                      );
                    })}
                  </SidebarMenu>
                </SidebarGroupContent>
              </SidebarGroup>
            ))}
          </SidebarContent>
          <SidebarRail />
        </Sidebar>

        <SidebarInset className="flex min-h-dvh flex-col">
          <header className="sticky top-0 z-20 flex h-14 shrink-0 items-center gap-3 border-b border-slate-200 bg-white/90 px-4 backdrop-blur dark:border-slate-800 dark:bg-slate-900/90">
            <SidebarTrigger />
            <Separator orientation="vertical" className="h-6" />
            <nav aria-label="Breadcrumb" className="hidden min-w-0 flex-1 text-sm text-slate-600 dark:text-slate-300 md:block">
              {crumbs.join(" / ")}
            </nav>
            <OpsSearch className="hidden max-w-sm flex-1 lg:block" inputId="ops-cmd-search" />
            <div className="ml-auto flex items-center gap-2">
              <Link
                to="/admin/alerts"
                className="relative inline-flex h-9 w-9 items-center justify-center rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"
                aria-label="Alerts"
              >
                <Bell className="h-4 w-4" />
                {badges.alerts ? (
                  <span className="absolute right-1 top-1 h-2 w-2 rounded-full bg-rose-500" />
                ) : null}
              </Link>
              <button
                type="button"
                onClick={() => setHelpOpen(true)}
                className="inline-flex h-9 w-9 items-center justify-center rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"
                aria-label="Help"
              >
                <HelpCircle className="h-4 w-4" />
              </button>
              <ThemeToggle />
              <UserAvatarMenu variant="icon" userOverride={me} subtitle={roleSubtitle} onLogout={handleOpsLogout} />
            </div>
          </header>
          {helpOpen ? <OpsHelp onClose={() => setHelpOpen(false)} /> : null}

          <main className={cn("ops-page flex-1 overflow-auto", !known && "p-6")}>
            {!known ? null : (
              <div className="border-b border-slate-200 bg-white px-4 py-3 dark:border-slate-800 dark:bg-slate-900 md:px-8">
                <h1 className="text-lg font-semibold text-slate-900 dark:text-white">{page.label}</h1>
              </div>
            )}
            <Outlet context={{ me }} />
          </main>
        </SidebarInset>
      </div>
    </SidebarProvider>
  );
}