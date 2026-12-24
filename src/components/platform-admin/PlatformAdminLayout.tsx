import React, { useCallback, useEffect, useRef, useState } from "react";
import { NavLink, Outlet, useLocation, useNavigate, useOutletContext } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import {
  LayoutDashboard,
  Building2,
  Users,
  CreditCard,
  HeartPulse,
  ScrollText,
  Shield,
  MessageCircle,
  Bot,
  MessagesSquare,
  Gauge,
  Sunrise,
  Wrench,
  BellRing,
  Bug,
  CircleAlert,
  Coins,
  Menu,
  Settings,
  Timer,
  TrendingUp,
  X,
  type LucideIcon,
} from "lucide-react";
import { cn } from "@/lib/utils";
import type { PlatformMe } from "@/lib/platformApi";
import BrandLogo from "@/components/BrandLogo";
import { ThemeToggle } from "@/components/ThemeToggle";
import { LiveDateTime } from "@/components/LiveDateTime";
import { UserAvatarMenu } from "@/components/layout/UserAvatarMenu";

type NavItem = {
  to: string;
  end?: boolean;
  label: string;
  icon: LucideIcon;
};

const NAV_GROUPS: { label: string; items: NavItem[] }[] = [
  {
    label: "",
    items: [{ to: "/admin", end: true, label: "Today", icon: LayoutDashboard }],
  },
  {
    label: "Business",
    items: [
      { to: "/admin/revenue", label: "Revenue", icon: TrendingUp },
      { to: "/admin/billing", label: "Billing", icon: CreditCard },
      { to: "/admin/tenants", label: "Tenants", icon: Building2 },
      { to: "/admin/agencies", label: "Agencies", icon: Wrench },
      { to: "/admin/users", label: "Users", icon: Users },
    ],
  },
  {
    label: "Messages",
    items: [
      { to: "/admin/messages", label: "WhatsApp messages", icon: MessageCircle },
      { to: "/admin/agent/conversations", label: "Conversations", icon: MessagesSquare },
      { to: "/admin/briefings", label: "Briefings", icon: Sunrise },
      { to: "/admin/whatsapp", label: "WhatsApp setup", icon: Settings },
    ],
  },
  {
    label: "Miya",
    items: [
      { to: "/admin/agent/quality", label: "Performance", icon: Gauge },
      { to: "/admin/agent/errors", label: "Miya's errors", icon: CircleAlert },
      { to: "/admin/agent/turns", label: "Answers", icon: Bot },
      { to: "/admin/agent/cost", label: "AI cost", icon: Coins },
    ],
  },
  {
    label: "System",
    items: [
      { to: "/admin/health", label: "Health", icon: HeartPulse },
      { to: "/admin/alerts", label: "Alerts", icon: BellRing },
      { to: "/admin/jobs", label: "Background jobs", icon: Timer },
      { to: "/admin/errors", label: "Server errors", icon: Bug },
      { to: "/admin/audit", label: "Admin activity", icon: ScrollText },
      { to: "/admin/operators", label: "Operators", icon: Shield },
    ],
  },
];

export default function PlatformAdminLayout() {
  const { me } = useOutletContext<{ me: PlatformMe }>();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { pathname } = useLocation();
  const [menuOpen, setMenuOpen] = useState(false);
  const main = useRef<HTMLElement>(null);
  useEffect(() => {
    setMenuOpen(false);
    main.current?.scrollTo?.(0, 0);
  }, [pathname]);

  const handleOpsLogout = useCallback(() => {
    localStorage.removeItem("access_token");
    localStorage.removeItem("refresh_token");
    localStorage.removeItem("user");
    queryClient.removeQueries({ queryKey: ["platform-me"] });
    window.location.assign("/admin");
  }, [queryClient]);

  const roleSubtitle = me?.is_superuser
    ? "Platform superuser"
    : "Platform operator";

  return (
    <div className="flex h-dvh max-h-dvh flex-col overflow-hidden text-foreground">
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
              className="flex items-center gap-3 rounded-md hover:opacity-90 focus:outline-none focus:ring-2 focus:ring-[#00E676]/30"
              aria-label="Mizan Ops home"
            >
              <BrandLogo size="sm" />
              <div className="text-left leading-tight">
                <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#00C853]">
                  Mizan Ops
                </p>
                <h1 className="text-lg sm:text-xl font-bold select-none text-slate-900 dark:text-white">
                  Platform Admin
                </h1>
              </div>
            </button>
            <div className="flex items-center gap-2 sm:gap-3 shrink-0">
              <div className="hidden sm:block"><LiveDateTime showTime={false} /></div>
              <ThemeToggle />
              <UserAvatarMenu
                variant="icon"
                userOverride={me}
                subtitle={roleSubtitle}
                onLogout={handleOpsLogout}
              />
            </div>
          </div>
        </div>
      </header>

      <div className="relative flex min-h-0 flex-1">
        <aside
          id="ops-menu"
          className={cn(
            "w-[15.5rem] shrink-0 flex-col border-r border-slate-200 bg-white text-slate-900 shadow-[4px_0_24px_-12px_rgba(15,23,42,0.12)] dark:border-slate-800 dark:bg-gradient-to-b dark:from-slate-900 dark:via-slate-900 dark:to-slate-950 dark:text-slate-100 dark:shadow-[4px_0_24px_-12px_rgba(15,23,42,0.45)] max-lg:absolute max-lg:inset-y-0 max-lg:left-0 max-lg:z-50",
            menuOpen ? "flex" : "hidden lg:flex",
          )}
        >
          <nav aria-label="Admin" className="min-h-0 flex-1 space-y-4 overflow-y-auto p-3 pt-4">
            {NAV_GROUPS.map((group) => (
              <div key={group.label} className="space-y-1">
                {group.label ? <p className="px-3.5 pb-1 text-[10px] font-bold uppercase tracking-[0.16em] text-slate-400 dark:text-slate-500">
                  {group.label}
                </p> : null}
                {group.items.map(({ to, end, label, icon: Icon }) => (
                  <NavLink
                    key={to}
                    to={to}
                    end={end}
                    className={({ isActive }) =>
                      cn(
                        "group flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-[14px] font-semibold transition-all",
                        isActive
                          ? "bg-emerald-500 text-slate-950 shadow-lg shadow-emerald-500/25 [&_span]:bg-slate-950/15 [&_span]:text-slate-950"
                          : "text-slate-600 hover:bg-slate-100 hover:text-slate-900 [&_span]:bg-slate-100 [&_span]:text-slate-500 hover:[&_span]:bg-emerald-50 hover:[&_span]:text-emerald-700 dark:text-slate-300 dark:hover:bg-white/10 dark:hover:text-white dark:[&_span]:bg-white/5 dark:[&_span]:text-slate-400 dark:hover:[&_span]:bg-white/10 dark:hover:[&_span]:text-emerald-300",
                      )
                    }
                  >
                    <span className="flex h-8 w-8 items-center justify-center rounded-lg transition-colors">
                      <Icon className="h-[18px] w-[18px] shrink-0" strokeWidth={2.25} />
                    </span>
                    {label}
                  </NavLink>
                ))}
              </div>
            ))}
          </nav>
        </aside>

        <main ref={main} className="relative min-w-0 flex-1 overflow-auto">
          <div
            className="pointer-events-none absolute inset-0 opacity-60 dark:opacity-40"
            style={{
              background:
                "radial-gradient(ellipse 800px 400px at 10% -10%, rgba(0,230,118,0.08), transparent 60%)",
            }}
          />
          <div className="relative">
            <Outlet context={{ me }} />
          </div>
        </main>
      </div>
    </div>
  );
}
