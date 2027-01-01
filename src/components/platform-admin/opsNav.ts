import {
  Activity,
  AlertTriangle,
  BarChart3,
  Bot,
  Building2,
  ClipboardList,
  CreditCard,
  FileText,
  Landmark,
  LayoutDashboard,
  MessageCircle,
  MessagesSquare,
  Radar,
  Server,
  ServerCrash,
  ShieldCheck,
  Smartphone,
  Sparkles,
  UserPlus,
  Users,
  Wallet,
  type LucideIcon,
} from "lucide-react";

/** Single sidebar navigation for platform admin (grouped SaaS console). */
export type NavPage = { to: string; label: string; about: string; badgeKey?: string };
export type NavGroup = { id: string; label: string; pages: NavPage[] };

const GROUP_ICONS: Record<string, LucideIcon> = {
  overview: Radar,
  customers: Users,
  revenue: Wallet,
  messaging: MessageCircle,
  miya: Sparkles,
  system: Server,
  team: ShieldCheck,
};

export function groupIconFor(groupId: string): LucideIcon {
  return GROUP_ICONS[groupId] ?? LayoutDashboard;
}

export const NAV_GROUPS: NavGroup[] = [
  {
    id: "overview",
    label: "Overview",
    pages: [
      { to: "/admin", label: "Today", about: "What needs you and the numbers that matter." },
      { to: "/admin/health", label: "System status", about: "Whether Mizan and its dependencies are healthy." },
    ],
  },
  {
    id: "customers",
    label: "Customers",
    pages: [
      { to: "/admin/signups", label: "Signups", about: "New businesses waiting for your approval.", badgeKey: "signups" },
      { to: "/admin/tenants", label: "Businesses", about: "Every customer business and how they use Mizan." },
      { to: "/admin/agencies", label: "Agencies", about: "Businesses that manage other businesses." },
      { to: "/admin/users", label: "People", about: "Accounts, unlock and reset password." },
    ],
  },
  {
    id: "revenue",
    label: "Revenue",
    pages: [
      { to: "/admin/revenue", label: "Overview", about: "Charging switch and expected revenue." },
      { to: "/admin/billing", label: "Prices and invoices", about: "Module prices, bank details and invoices." },
    ],
  },
  {
    id: "messaging",
    label: "Messaging",
    pages: [
      { to: "/admin/messages", label: "WhatsApp messages", about: "Messages Mizan sends to customers." },
      { to: "/admin/briefings", label: "Briefings", about: "Morning and evening debrief delivery." },
      { to: "/admin/whatsapp", label: "WhatsApp setup", about: "Number, templates and connection." },
    ],
  },
  {
    id: "miya",
    label: "Miya",
    pages: [
      { to: "/admin/agent/quality", label: "Performance", about: "Answer quality and speed." },
      { to: "/admin/agent/errors", label: "Errors", about: "Failed answers worth checking." },
      { to: "/admin/agent/turns", label: "Answers", about: "Every Miya turn, searchable." },
      { to: "/admin/agent/cost", label: "AI cost", about: "Estimated AI spend." },
    ],
  },
  {
    id: "system",
    label: "System",
    pages: [
      { to: "/admin/alerts", label: "Alerts", about: "Problems Mizan detected automatically." },
      { to: "/admin/jobs", label: "Background jobs", about: "Scheduled work Mizan runs." },
      { to: "/admin/errors", label: "Server errors", about: "Application errors grouped by cause." },
    ],
  },
  {
    id: "team",
    label: "Team",
    pages: [
      { to: "/admin/operators", label: "Operators", about: "Who can open this admin." },
      { to: "/admin/audit", label: "Admin activity", about: "Changes made in platform admin." },
    ],
  },
];

const ICONS: Record<string, LucideIcon> = {
  "/admin": LayoutDashboard,
  "/admin/health": Server,
  "/admin/signups": UserPlus,
  "/admin/tenants": Building2,
  "/admin/agencies": Landmark,
  "/admin/users": Users,
  "/admin/revenue": BarChart3,
  "/admin/billing": CreditCard,
  "/admin/messages": MessagesSquare,
  "/admin/briefings": FileText,
  "/admin/whatsapp": Smartphone,
  "/admin/agent/quality": Sparkles,
  "/admin/agent/errors": AlertTriangle,
  "/admin/agent/turns": MessageCircle,
  "/admin/agent/cost": Wallet,
  "/admin/alerts": AlertTriangle,
  "/admin/jobs": Activity,
  "/admin/errors": ServerCrash,
  "/admin/operators": ShieldCheck,
  "/admin/audit": ClipboardList,
};

export function iconFor(path: string): LucideIcon {
  const base = NAV_GROUPS.flatMap((g) => g.pages).find((p) => path === p.to || (p.to !== "/admin" && path.startsWith(`${p.to}/`)));
  return (base && ICONS[base.to]) || Building2;
}

export const ALL_PAGES = () =>
  NAV_GROUPS.flatMap((group) => group.pages.map((page) => ({ group, page })));

/** Which page an address belongs to (detail URLs map to their list). */
function locateExact(path: string): { group: NavGroup; page: NavPage } | null {
  for (const group of NAV_GROUPS) {
    for (const page of group.pages) {
      if (path === page.to || (page.to !== "/admin" && path.startsWith(`${page.to}/`))) {
        return { group, page };
      }
    }
  }
  return null;
}

/** Detail URLs (e.g. conversations) that belong under a list page in the menu. */
const DETAIL_ALIASES: Record<string, string> = {
  "/admin/agent/conversations": "/admin/agent/turns",
};

export function locate(pathname: string): { group: NavGroup; page: NavPage } {
  let path = pathname.replace(/\/+$/, "");
  const parts = path.split("/");
  const base = parts.slice(0, 4).join("/");
  const alias = DETAIL_ALIASES[base];
  if (alias) path = `${alias}${parts.length > 4 ? `/${parts.slice(4).join("/")}` : ""}`;
  while (path.length >= "/admin".length) {
    const hit = locateExact(path);
    if (hit) return hit;
    const cut = path.lastIndexOf("/");
    if (cut <= 0) break;
    path = path.slice(0, cut);
  }
  return { group: NAV_GROUPS[0], page: NAV_GROUPS[0].pages[0] };
}

export function breadcrumb(pathname: string): string[] {
  const { group, page } = locate(pathname);
  const path = pathname.replace(/\/+$/, "");
  if (path === page.to) return [group.label, page.label];
  return [group.label, page.label, "Details"];
}