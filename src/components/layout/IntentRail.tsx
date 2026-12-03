import React, { useEffect, useMemo, useState } from "react";
import { NavLink, useLocation, useNavigate } from "react-router-dom";
import { ChevronDown, ChevronLeft, ChevronRight, Menu, Store } from "lucide-react";
import { useBranchScope } from "@/contexts/BranchScopeContext";
import { useAuth } from "@/hooks/use-auth";
import { AuthContextType } from "@/contexts/AuthContext.types";
import { useLanguage } from "@/hooks/use-language";
import { usePermissions } from "@/hooks/use-permissions";
import { useModules } from "@/hooks/use-modules";
import type { ModuleKey } from "@/lib/types";
import { UserAvatarMenu } from "@/components/layout/UserAvatarMenu";
import { cn } from "@/lib/utils";
import { OPERATIONAL_COMMAND_ROLES } from "@/lib/operationalCommandRoles";
import {
  IconAttention,
  IconCommand,
  IconCustomers,
  IconFinancials,
  IconPeople,
  IconProducts,
  IconSettings,
  IconSuppliers,
  IconWork,
} from "@/components/layout/mizan-nav-icons";
import {
  DOMAIN_SECTIONS,
  SETTINGS_SECTIONS,
  type DomainId,
  type DomainNavLeaf,
} from "@/lib/mizan-domains";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { useNavAttentionBadges } from "@/hooks/use-nav-attention-badges";

type NavLeaf = DomainNavLeaf;
type NavGroup = {
  id: string;
  labelKey: string;
  icon: React.ComponentType<{ className?: string }>;
  href?: string;
  appId?: string;
  /** Hidden when the tenant turned this module off. */
  moduleId?: ModuleKey;
  /** Only for businesses with several branches. */
  multiBranchOnly?: boolean;
  roles?: string[];
  children?: NavLeaf[];
};

const RAIL_EXPANDED = 248;
const RAIL_COLLAPSED = 72;
const ICON = "h-[22px] w-[22px] shrink-0";

function domainLeaves(id: DomainId): NavLeaf[] {
  return DOMAIN_SECTIONS[id];
}

const GROUPS: NavGroup[] = [
  {
    id: "command",
    labelKey: "nav.command",
    icon: IconCommand,
    href: "/dashboard",
    roles: [...OPERATIONAL_COMMAND_ROLES],
  },
  {
    id: "attention",
    labelKey: "nav.widget",
    icon: IconAttention,
    href: "/dashboard/projects",
    roles: [...OPERATIONAL_COMMAND_ROLES],
  },
  {
    id: "branches",
    labelKey: "nav.branches",
    icon: Store,
    href: "/dashboard/locations-overview",
    roles: [...OPERATIONAL_COMMAND_ROLES],
    multiBranchOnly: true,
  },
  {
    id: "operations",
    labelKey: "nav.operations",
    icon: IconWork,
    href: "/dashboard/operations/live",
    roles: [...OPERATIONAL_COMMAND_ROLES],
    children: domainLeaves("operations"),
  },
  {
    id: "employees",
    labelKey: "nav.employees",
    icon: IconPeople,
    href: "/dashboard/employees/people",
    roles: [...OPERATIONAL_COMMAND_ROLES],
    children: domainLeaves("employees"),
  },
  {
    id: "products",
    moduleId: "sales",
    labelKey: "nav.sales",
    icon: IconProducts,
    href: "/dashboard/products/sales",
    roles: [...OPERATIONAL_COMMAND_ROLES],
  },
  {
    id: "procurements",
    moduleId: "inventory",
    labelKey: "nav.procurements",
    icon: IconSuppliers,
    href: "/dashboard/suppliers/procurement",
    roles: ["SUPER_ADMIN", "ADMIN", "OWNER", "MANAGER"],
  },
  {
    id: "finance",
    moduleId: "finance",
    labelKey: "nav.financials",
    icon: IconFinancials,
    href: "/dashboard/financials",
    roles: ["SUPER_ADMIN", "ADMIN", "OWNER", "MANAGER"],
  },
  {
    id: "reservations_orders",
    moduleId: "reservations",
    labelKey: "nav.customers.reservations_orders",
    icon: IconCustomers,
    href: "/dashboard/customers/reservations-orders",
    roles: [...OPERATIONAL_COMMAND_ROLES],
  },
  {
    id: "settings",
    labelKey: "nav.settings",
    icon: IconSettings,
    href: "/dashboard/settings",
    appId: "settings",
    roles: ["SUPER_ADMIN", "ADMIN", "OWNER"],
    children: SETTINGS_SECTIONS,
  },
];

function pathMatches(pathname: string, href: string, exact?: boolean) {
  const base = href.split("#")[0].split("?")[0];
  if (exact || base === "/dashboard") return pathname === base;
  return pathname === base || pathname.startsWith(base + "/");
}

function groupOwnsPath(group: NavGroup, pathname: string, search: string) {
  if ((group.children || []).some((c) => leafMatches(pathname, search, c))) return true;
  if (group.href) return pathMatches(pathname, group.href, group.href === "/dashboard");
  return false;
}

/**
 * Active check that understands query-scoped destinations such as
 * `/dashboard/settings?tab=billing`, which all share one pathname.
 */
function leafMatches(pathname: string, search: string, leaf: NavLeaf) {
  const current = new URLSearchParams(search);
  const [routePart, queryPart] = leaf.href.split("#")[0].split("?");
  if (!queryPart) {
    const routes = [routePart, ...(leaf.alsoMatch || [])];
    if (!routes.some((route) => pathMatches(pathname, route, leaf.exact))) return false;
    if (leaf.exact && leaf.exactInactiveIfSearchHas?.length) {
      const suppressed = leaf.exactInactiveIfSearchHas.some((key) => {
        const val = current.get(key);
        return val != null && val !== "";
      });
      if (suppressed) return false;
    }
    return true;
  }
  if (pathname !== routePart) return false;

  const target = new URLSearchParams(queryPart);
  let sawAny = false;
  for (const [key, value] of target.entries()) {
    sawAny = true;
    const actual = current.get(key);
    if (actual == null) return Boolean(leaf.matchesBareRoute);
    if (actual.toLowerCase() !== value.toLowerCase()) return false;
  }
  return sawAny;
}

function setRailWidthVar(collapsed: boolean) {
  try {
    document.documentElement.style.setProperty(
      "--mizan-rail-width",
      `${collapsed ? RAIL_COLLAPSED : RAIL_EXPANDED}px`,
    );
  } catch {
    /* ignore */
  }
}

function navItemClass(active: boolean, collapsed: boolean) {
  return cn(
    "group relative flex min-h-11 items-center gap-2.5 rounded-md px-2.5 py-2.5 text-sm font-semibold leading-snug transition-all duration-os",
    collapsed && "min-h-11 justify-center px-0",
    active
      ? [
        "bg-primary/[0.14] font-bold text-foreground ring-1 ring-inset ring-primary/25 shadow-sm",
        "[&>svg:first-of-type]:text-primary",
        "before:absolute before:inset-inline-start-0 before:top-1/2 before:h-6 before:w-[3px]",
        "before:-translate-y-1/2 before:rounded-e-full before:bg-primary before:content-['']",
      ]
      : [
        "text-foreground/90 [&>svg:first-of-type]:text-foreground/75",
        "hover:bg-primary/[0.08] hover:text-foreground hover:[&>svg:first-of-type]:text-primary/90",
      ],
  );
}

function navChildItemClass(active: boolean) {
  return cn(
    "relative flex min-h-10 w-full items-center gap-2 rounded-md px-2.5 py-2 text-start text-[13px] font-medium leading-snug transition-all duration-os",
    active
      ? [
        "bg-primary/[0.12] text-foreground ring-1 ring-inset ring-primary/20",
        "before:absolute before:inset-inline-start-0 before:top-1/2 before:h-5 before:w-[3px]",
        "before:-translate-y-1/2 before:rounded-e-full before:bg-primary before:content-['']",
      ]
      : "text-foreground/78 hover:bg-primary/[0.06] hover:text-foreground",
  );
}

function NavAttentionBadge({ count, className }: { count: number; className?: string }) {
  if (count <= 0) return null;
  const label = count > 99 ? "99+" : `+${count}`;
  return (
    <span
      className={cn(
        "shrink-0 rounded-full bg-primary px-1.5 py-0.5 text-[10px] font-bold tabular-nums leading-none text-primary-foreground",
        className,
      )}
      aria-label={`${count} need attention`}
    >
      {label}
    </span>
  );
}

export function IntentRail({ className }: { className?: string }) {
  const navigate = useNavigate();
  const location = useLocation();
  const { t, isRTL } = useLanguage();
  const { hasRole } = useAuth() as AuthContextType;
  const { canApp } = usePermissions();
  const { isEnabled: isModuleOn } = useModules();
  const { multiBranch, branches: myBranches } = useBranchScope();
  const branchCount = myBranches.length;
  const [collapsed, setCollapsed] = useState(() => {
    try {
      return localStorage.getItem("mizan-intent-rail-collapsed") === "1";
    } catch {
      return false;
    }
  });
  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>({});

  useEffect(() => {
    setRailWidthVar(collapsed);
  }, [collapsed]);

  // Reveal the section you are actually in rather than making people hunt for it.
  useEffect(() => {
    const owning = GROUPS.find(
      (g) => g.children?.length && groupOwnsPath(g, location.pathname, location.search),
    );
    if (!owning) return;
    setOpenGroups((state) => (state[owning.id] ? state : { [owning.id]: true }));
  }, [location.pathname, location.search]);

  const toggleGroup = (group: NavGroup, expanded: boolean) => {
    if (collapsed) {
      navigate(group.href || group.children?.[0]?.href || "/dashboard");
      return;
    }
    const nextOpen = !expanded;
    setOpenGroups(nextOpen ? { [group.id]: true } : {});
    if (nextOpen && group.href && !groupOwnsPath(group, location.pathname, location.search)) {
      navigate(group.href);
    }
  };

  const visible = useMemo(() => {
    return GROUPS.filter((g) => {
      if (g.multiBranchOnly && !(multiBranch && branchCount > 1)) return false;
      if (g.roles && !hasRole(g.roles)) return false;
      if (g.appId && !canApp(g.appId)) return false;
      if (!isModuleOn(g.moduleId)) return false;
      return true;
    }).map((g) => ({
      ...g,
      children: g.children?.filter((c) => {
        if (c.roles && !hasRole(c.roles)) return false;
        if (c.appId && !canApp(c.appId)) return false;
        if (!isModuleOn(c.moduleId)) return false;
        return true;
      }),
    }));
  }, [hasRole, canApp, isModuleOn, multiBranch, branchCount]);

  const navHrefs = useMemo(
    () =>
      visible.flatMap((g) => [
        ...(g.href ? [g.href] : []),
        ...((g.children || []).map((c) => c.href)),
      ]),
    [visible],
  );
  const { badgeForHref } = useNavAttentionBadges(navHrefs);

  return (
    <aside
      className={cn(
        "fixed inset-inline-start-0 top-[var(--mizan-header-height,3.5625rem)] bottom-0 z-40 hidden lg:flex flex-col border-e border-sidebar-border",
        "app-rail-surface backdrop-blur-md transition-[width] duration-os",
        collapsed ? "w-[72px]" : "w-[232px]",
        className,
      )}
      aria-label={t("nav.primary")}
    >
      <nav className="flex-1 space-y-0.5 overflow-y-auto px-2 pb-2 pt-5">
        {visible.map((group) => {
          const Icon = group.icon;
          const label = t(group.labelKey);
          const active = groupOwnsPath(group, location.pathname, location.search);
          const expanded = openGroups[group.id] ?? false;

          if (!group.children?.length) {
            const leafBadge = badgeForHref(group.href || "/dashboard", active);
            return (
              <NavLink
                key={group.id}
                to={group.href || "/dashboard"}
                end={group.href === "/dashboard"}
                title={label}
                className={navItemClass(active, collapsed)}
                aria-current={active ? "page" : undefined}
              >
                <Icon className={ICON} />
                {!collapsed ? (
                  <>
                    <span className="min-w-0 flex-1 line-clamp-2 text-start leading-snug">{label}</span>
                    <NavAttentionBadge count={leafBadge} />
                  </>
                ) : (
                  <>
                    <span className="sr-only">{label}</span>
                    {leafBadge > 0 ? (
                      <span className="absolute end-1 top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-primary px-0.5 text-[9px] font-bold text-primary-foreground">
                        {leafBadge > 9 ? "9+" : leafBadge}
                      </span>
                    ) : null}
                  </>
                )}
              </NavLink>
            );
          }

          const groupBadge = (group.children || []).reduce((sum, child) => {
            const childActive = leafMatches(location.pathname, location.search, child);
            return sum + badgeForHref(child.href, childActive);
          }, 0);

          return (
            <div key={group.id}>
              <button
                type="button"
                onClick={() => toggleGroup(group, expanded)}
                className={cn(navItemClass(active, collapsed), "w-full")}
                title={label}
                aria-expanded={expanded}
                aria-controls={`nav-group-${group.id}`}
              >
                <Icon className={ICON} />
                {!collapsed ? (
                  <>
                    <span className="min-w-0 flex-1 text-start line-clamp-2 leading-snug">{label}</span>
                    {!expanded ? <NavAttentionBadge count={groupBadge} /> : null}
                    {expanded ? (
                      <ChevronDown className="h-4 w-4 shrink-0 opacity-60" />
                    ) : isRTL ? (
                      <ChevronLeft className="h-4 w-4 shrink-0 opacity-60" />
                    ) : (
                      <ChevronRight className="h-4 w-4 shrink-0 opacity-60" />
                    )}
                  </>
                ) : (
                  <>
                    <span className="sr-only">{label}</span>
                    {groupBadge > 0 ? (
                      <span className="absolute end-1 top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-primary px-0.5 text-[9px] font-bold text-primary-foreground">
                        {groupBadge > 9 ? "9+" : groupBadge}
                      </span>
                    ) : null}
                  </>
                )}
              </button>
              {!collapsed && expanded ? (
                <div
                  id={`nav-group-${group.id}`}
                  className="ms-4 mt-0.5 space-y-0.5 border-s border-sidebar-border ps-3"
                >
                  {(group.children || []).map((child) => {
                    const childActive = leafMatches(location.pathname, location.search, child);
                    const childLabel = t(child.labelKey);
                    const childBadge = badgeForHref(child.href, childActive);
                    return (
                      <button
                        key={child.href + child.labelKey}
                        type="button"
                        onClick={() => navigate(child.href)}
                        className={navChildItemClass(childActive)}
                        aria-current={childActive ? "page" : undefined}
                      >
                        <span
                          className={cn(
                            "min-w-0 flex-1 text-start text-[13px] leading-snug",
                            child.singleLine ? "whitespace-nowrap text-xs tracking-tight" : "line-clamp-2",
                          )}
                        >
                          {childLabel}
                        </span>
                        <NavAttentionBadge count={childBadge} />
                      </button>
                    );
                  })}
                </div>
              ) : null}
            </div>
          );
        })}
      </nav>

      <div
        className={cn(
          "mt-auto space-y-0.5 border-t border-sidebar-border p-1.5",
          collapsed && "flex flex-col items-center",
        )}
      >
        <button
          type="button"
          onClick={() => {
            setCollapsed((v) => {
              const next = !v;
              try {
                localStorage.setItem("mizan-intent-rail-collapsed", next ? "1" : "0");
              } catch {
                /* ignore */
              }
              return next;
            });
          }}
          className={cn(
            "flex min-h-10 items-center gap-2.5 rounded-control px-2.5 py-2 text-xs font-medium text-foreground/70",
            "hover:bg-primary/[0.06] hover:text-foreground",
            collapsed ? "w-11 justify-center px-0" : "w-full",
          )}
          aria-label={collapsed ? t("nav.expand") : t("nav.collapse")}
        >
          {collapsed ? (
            isRTL ? (
              <ChevronLeft className="h-4 w-4" aria-hidden />
            ) : (
              <ChevronRight className="h-4 w-4" aria-hidden />
            )
          ) : isRTL ? (
            <ChevronRight className="h-4 w-4" aria-hidden />
          ) : (
            <ChevronLeft className="h-4 w-4" aria-hidden />
          )}
          {!collapsed ? <span>{t("nav.collapse")}</span> : null}
        </button>
        <UserAvatarMenu
          variant={collapsed ? "icon" : "row"}
          align="start"
          side={isRTL ? "left" : "right"}
          className={collapsed ? "" : "w-full"}
        />
      </div>
    </aside>
  );
}

export function MobileIntentDock() {
  const navigate = useNavigate();
  const location = useLocation();
  const { t, isRTL } = useLanguage();
  const { hasRole } = useAuth() as AuthContextType;
  const { canApp } = usePermissions();
  const { isEnabled: isModuleOn } = useModules();
  const { multiBranch, branches: myBranches } = useBranchScope();
  const branchCount = myBranches.length;
  const [menuOpen, setMenuOpen] = useState(false);
  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>({});

  const items = useMemo(() => {
    const candidates = [
      { labelKey: "nav.command", href: "/dashboard", icon: IconCommand, roles: [...OPERATIONAL_COMMAND_ROLES] },
      { labelKey: "nav.employees", href: "/dashboard/employees", icon: IconPeople, roles: [...OPERATIONAL_COMMAND_ROLES] },
      { labelKey: "nav.sales", href: "/dashboard/products/sales", icon: IconProducts, roles: [...OPERATIONAL_COMMAND_ROLES] },
      { labelKey: "nav.operations", href: "/dashboard/operations/live", icon: IconWork, roles: [...OPERATIONAL_COMMAND_ROLES] },
    ];
    return candidates.filter((c) => !c.roles || hasRole(c.roles));
  }, [hasRole]);

  const visible = useMemo(() => {
    return GROUPS.filter((g) => {
      if (g.multiBranchOnly && !(multiBranch && branchCount > 1)) return false;
      if (g.roles && !hasRole(g.roles)) return false;
      if (g.appId && !canApp(g.appId)) return false;
      if (!isModuleOn(g.moduleId)) return false;
      return true;
    }).map((g) => ({
      ...g,
      children: g.children?.filter((c) => {
        if (c.roles && !hasRole(c.roles)) return false;
        if (c.appId && !canApp(c.appId)) return false;
        if (!isModuleOn(c.moduleId)) return false;
        return true;
      }),
    }));
  }, [hasRole, canApp, isModuleOn, multiBranch, branchCount]);

  const mobileNavHrefs = useMemo(
    () =>
      visible.flatMap((g) => [
        ...(g.href ? [g.href] : []),
        ...((g.children || []).map((c) => c.href)),
      ]),
    [visible],
  );
  const { badgeForHref: mobileBadgeForHref } = useNavAttentionBadges(mobileNavHrefs);

  useEffect(() => {
    const owning = GROUPS.find(
      (g) => g.children?.length && groupOwnsPath(g, location.pathname, location.search),
    );
    if (!owning) return;
    setOpenGroups({ [owning.id]: true });
  }, [location.pathname, location.search]);

  return (
    <>
      <nav
        className="fixed inset-x-0 bottom-0 z-40 border-t border-border/80 bg-background/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-md lg:hidden"
        aria-label={t("nav.mobile")}
      >
        <div className="flex items-stretch justify-around px-1 py-1.5">
          {items.map((item) => {
            const Icon = item.icon;
            const group = GROUPS.find((g) => g.href === item.href || g.id === item.labelKey.replace("nav.", ""));
            const active = group
              ? groupOwnsPath(group, location.pathname, location.search)
              : pathMatches(location.pathname, item.href);
            return (
              <button
                key={item.href}
                type="button"
                onClick={() => navigate(item.href)}
                className={cn(
                  "flex min-h-12 min-w-0 flex-1 flex-col items-center justify-center gap-0.5 rounded-control px-1 py-1.5",
                  active ? "text-primary" : "text-muted-foreground",
                )}
              >
                <Icon className="h-6 w-6" />
                <span className="truncate text-caption font-semibold">{t(item.labelKey)}</span>
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => setMenuOpen(true)}
            className="flex min-h-12 min-w-0 flex-1 flex-col items-center justify-center gap-0.5 rounded-control px-1 py-1.5 text-muted-foreground"
          >
            <Menu className="h-6 w-6" />
            <span className="truncate text-caption font-semibold">{t("nav.more")}</span>
          </button>
        </div>
      </nav>
      <Sheet open={menuOpen} onOpenChange={setMenuOpen}>
        <SheetContent side={isRTL ? "right" : "left"} className="flex flex-col overflow-y-auto p-4">
          <SheetHeader className="mb-3 text-start">
            <SheetTitle>{t("nav.primary")}</SheetTitle>
          </SheetHeader>
          <nav className="space-y-0.5">
            {visible.map((group) => {
              const Icon = group.icon;
              const label = t(group.labelKey);
              const active = groupOwnsPath(group, location.pathname, location.search);
              const expanded = openGroups[group.id] ?? false;
              if (!group.children?.length) {
                const leafBadge = mobileBadgeForHref(group.href || "/dashboard", active);
                return (
                  <button
                    key={group.id}
                    type="button"
                    onClick={() => {
                      navigate(group.href || "/dashboard");
                      setMenuOpen(false);
                    }}
                    className={cn(navItemClass(active, false), "w-full")}
                    aria-current={active ? "page" : undefined}
                  >
                    <Icon className={ICON} />
                    <span className="min-w-0 flex-1 text-start line-clamp-2 leading-snug">{label}</span>
                    <NavAttentionBadge count={leafBadge} />
                  </button>
                );
              }
              const groupBadge = (group.children || []).reduce((sum, child) => {
                const childActive = leafMatches(location.pathname, location.search, child);
                return sum + mobileBadgeForHref(child.href, childActive);
              }, 0);
              return (
                <div key={group.id}>
                  <button
                    type="button"
                    onClick={() => setOpenGroups(expanded ? {} : { [group.id]: true })}
                    className={cn(navItemClass(active, false), "w-full")}
                    aria-expanded={expanded}
                  >
                    <Icon className={ICON} />
                    <span className="min-w-0 flex-1 text-start line-clamp-2 leading-snug">{label}</span>
                    {!expanded ? <NavAttentionBadge count={groupBadge} /> : null}
                    {expanded ? <ChevronDown className="h-4 w-4 opacity-60" /> : <ChevronRight className="h-4 w-4 opacity-60" />}
                  </button>
                  {expanded ? (
                    <div className="ms-4 mt-0.5 space-y-0.5 border-s border-sidebar-border ps-3">
                      {(group.children || []).map((child) => {
                        const childActive = leafMatches(location.pathname, location.search, child);
                        const childBadge = mobileBadgeForHref(child.href, childActive);
                        return (
                          <button
                            key={child.href + child.labelKey}
                            type="button"
                            onClick={() => {
                              navigate(child.href);
                              setMenuOpen(false);
                            }}
                            className={navChildItemClass(childActive)}
                            aria-current={childActive ? "page" : undefined}
                          >
                            <span
                              className={cn(
                                "min-w-0 flex-1 text-start text-[13px] leading-snug",
                                child.singleLine ? "whitespace-nowrap text-xs tracking-tight" : "line-clamp-2",
                              )}
                            >
                              {t(child.labelKey)}
                            </span>
                            <NavAttentionBadge count={childBadge} />
                          </button>
                        );
                      })}
                    </div>
                  ) : null}
                </div>
              );
            })}
          </nav>
        </SheetContent>
      </Sheet>
    </>
  );
}

export default IntentRail;
