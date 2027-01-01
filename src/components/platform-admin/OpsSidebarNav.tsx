import React from "react";
import { Link, useLocation } from "react-router-dom";
import { ChevronDown } from "lucide-react";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { cn } from "@/lib/utils";
import {
  SidebarGroup,
  SidebarGroupContent,
  SidebarMenu,
  SidebarMenuItem,
  useSidebar,
} from "@/components/ui/sidebar";
import {
  ALL_PAGES,
  NAV_GROUPS,
  groupIconFor,
  iconFor,
  locate,
  type NavGroup,
  type NavPage,
} from "@/components/platform-admin/opsNav";
import { SidebarMenuButton } from "@/components/ui/sidebar";

type Props = {
  badges: Record<string, number>;
};

function isPageActive(pathname: string, item: NavPage): boolean {
  const clean = pathname.replace(/\/+$/, "");
  return clean === item.to || (item.to !== "/admin" && clean.startsWith(`${item.to}/`));
}

function groupHasActive(pathname: string, group: NavGroup): boolean {
  return group.pages.some((p) => isPageActive(pathname, p));
}

function groupBadgeTotal(group: NavGroup, badges: Record<string, number>): number {
  return group.pages.reduce((sum, p) => sum + (p.badgeKey ? badges[p.badgeKey] ?? 0 : 0), 0);
}

function NavRow({
  item,
  active,
  badge,
  nested,
}: {
  item: NavPage;
  active: boolean;
  badge: number;
  nested?: boolean;
}) {
  const Icon = iconFor(item.to);

  return (
    <SidebarMenuItem className={cn(nested && "ops-nav-nested")}>
      <Link
        to={item.to}
        data-active={active}
        className={cn(
          "ops-nav-link group/nav-link",
          nested && "ops-nav-link--nested",
          active && "ops-nav-link--active",
        )}
      >
        <span className="ops-nav-icon" aria-hidden>
          <Icon className="ops-nav-icon-svg" strokeWidth={active ? 2.25 : 2} />
        </span>
        <span className="ops-nav-label">{item.label}</span>
        {badge > 0 ? (
          <span className="ops-nav-badge" aria-label={`${badge} pending`}>
            {badge > 99 ? "99+" : badge}
          </span>
        ) : null}
      </Link>
    </SidebarMenuItem>
  );
}

function CollapsedNav({ badges, pathname }: { badges: Record<string, number>; pathname: string }) {
  return (
    <SidebarMenu className="gap-1 px-1 py-2">
      {ALL_PAGES().map(({ page }) => {
        const active = isPageActive(pathname, page);
        const Icon = iconFor(page.to);
        const badge = page.badgeKey ? badges[page.badgeKey] ?? 0 : 0;
        return (
          <SidebarMenuItem key={page.to}>
            <SidebarMenuButton asChild isActive={active} tooltip={page.label} className="ops-nav-icon-only relative">
              <Link to={page.to} className="relative">
                <span className={cn("ops-nav-icon ops-nav-icon--sm", active && "ops-nav-icon--active")}>
                  <Icon className="ops-nav-icon-svg h-4 w-4" strokeWidth={active ? 2.25 : 2} />
                </span>
                {badge > 0 ? <span className="ops-nav-dot" /> : null}
              </Link>
            </SidebarMenuButton>
          </SidebarMenuItem>
        );
      })}
    </SidebarMenu>
  );
}

function CollapsibleNavGroup({
  group,
  badges,
  pathname,
  defaultOpen,
}: {
  group: NavGroup;
  badges: Record<string, number>;
  pathname: string;
  defaultOpen: boolean;
}) {
  const GroupIcon = groupIconFor(group.id);
  const activeInGroup = groupHasActive(pathname, group);
  const totalBadge = groupBadgeTotal(group, badges);
  const [open, setOpen] = React.useState(defaultOpen);

  React.useEffect(() => {
    if (activeInGroup) setOpen(true);
  }, [activeInGroup, pathname]);

  return (
    <Collapsible open={open} onOpenChange={setOpen} className="ops-nav-group">
      <SidebarGroup className="p-0">
        <CollapsibleTrigger className={cn("ops-nav-group-trigger", activeInGroup && "ops-nav-group-trigger--active")}>
          <span className="ops-nav-group-icon" aria-hidden>
            <GroupIcon className="h-4 w-4" strokeWidth={2} />
          </span>
          <span className="flex-1 truncate text-left">{group.label}</span>
          {totalBadge > 0 ? <span className="ops-nav-badge ops-nav-badge--group">{totalBadge}</span> : null}
          <ChevronDown className={cn("h-4 w-4 shrink-0 text-slate-400 transition-transform duration-200", open && "rotate-180")} />
        </CollapsibleTrigger>
        <CollapsibleContent className="overflow-hidden transition-all data-[state=closed]:animate-accordion-up data-[state=open]:animate-accordion-down">
          <SidebarGroupContent className="px-1.5 pb-1 pt-0.5">
            <SidebarMenu className="gap-0.5">
              {group.pages.map((item) => {
                const active = isPageActive(pathname, item);
                const badge = item.badgeKey ? badges[item.badgeKey] ?? 0 : 0;
                return <NavRow key={item.to} item={item} active={active} badge={badge} nested />;
              })}
            </SidebarMenu>
          </SidebarGroupContent>
        </CollapsibleContent>
      </SidebarGroup>
    </Collapsible>
  );
}

/** Sidebar navigation with collapsible sections and polished row styling. */
export function OpsSidebarNav({ badges }: Props) {
  const { pathname } = useLocation();
  const { state } = useSidebar();
  const { group: activeGroup } = locate(pathname);

  if (state === "collapsed") {
    return <CollapsedNav badges={badges} pathname={pathname} />;
  }
  const overview = NAV_GROUPS.find((g) => g.id === "overview");
  const rest = NAV_GROUPS.filter((g) => g.id !== "overview");

  return (
    <div className="ops-sidebar-nav flex flex-col gap-1 px-2 py-2">
      {overview ? (
        <SidebarGroup className="p-0">
          <p className="ops-nav-section-label">Start here</p>
          <SidebarGroupContent>
            <SidebarMenu className="gap-1">
              {overview.pages.map((item) => {
                const active = isPageActive(pathname, item);
                const badge = item.badgeKey ? badges[item.badgeKey] ?? 0 : 0;
                return <NavRow key={item.to} item={item} active={active} badge={badge} />;
              })}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      ) : null}

      <div className="ops-nav-divider" role="separator" />

      {rest.map((group) => (
        <CollapsibleNavGroup
          key={group.id}
          group={group}
          badges={badges}
          pathname={pathname}
          defaultOpen={group.id === activeGroup.id}
        />
      ))}
    </div>
  );
}