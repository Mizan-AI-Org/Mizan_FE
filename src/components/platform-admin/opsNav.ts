import {
  Bot, Building2, LayoutDashboard, MessageCircle, Server, Settings, ShieldCheck, Wallet, type LucideIcon,
} from "lucide-react";

/** The only list of where things are in the admin. The switch, the menu and the tabs all read it. */
export type Side = "business" | "technology";
export type NavPage = { to: string; label: string };
export type NavSection = { id: string; label: string; icon: LucideIcon; pages: NavPage[] };

export const SIDES: Record<Side, { label: string; sections: NavSection[] }> = {
  business: {
    label: "Business",
    sections: [
      { id: "today", label: "Today", icon: LayoutDashboard, pages: [{ to: "/admin", label: "Today" }] },
      { id: "money", label: "Money", icon: Wallet, pages: [
        { to: "/admin/revenue", label: "Revenue" },
        { to: "/admin/billing", label: "Billing" },
      ] },
      { id: "customers", label: "Customers", icon: Building2, pages: [
        { to: "/admin/tenants", label: "Businesses" },
        { to: "/admin/agencies", label: "Agencies" },
        { to: "/admin/users", label: "People" },
      ] },
      { id: "messages", label: "Messages", icon: MessageCircle, pages: [
        { to: "/admin/messages", label: "WhatsApp messages" },
        { to: "/admin/agent/conversations", label: "Chats with Miya" },
        { to: "/admin/briefings", label: "Briefings" },
      ] },
    ],
  },
  technology: {
    label: "Technology",
    sections: [
      { id: "tech-today", label: "Today", icon: LayoutDashboard, pages: [{ to: "/admin/technology", label: "Today" }] },
      { id: "system", label: "System", icon: Server, pages: [
        { to: "/admin/health", label: "Health" },
        { to: "/admin/alerts", label: "Alerts" },
        { to: "/admin/jobs", label: "Background jobs" },
        { to: "/admin/errors", label: "Server errors" },
      ] },
      { id: "miya", label: "Miya", icon: Bot, pages: [
        { to: "/admin/agent/quality", label: "Performance" },
        { to: "/admin/agent/errors", label: "Errors" },
        { to: "/admin/agent/turns", label: "Answers" },
        { to: "/admin/agent/cost", label: "AI cost" },
      ] },
      { id: "whatsapp", label: "WhatsApp setup", icon: Settings, pages: [{ to: "/admin/whatsapp", label: "WhatsApp setup" }] },
      { id: "access", label: "Team access", icon: ShieldCheck, pages: [
        { to: "/admin/audit", label: "Admin activity" },
        { to: "/admin/operators", label: "Operators" },
      ] },
    ],
  },
};
export const SIDE_IDS: Side[] = ["business", "technology"];
export const homeOf = (side: Side) => SIDES[side].sections[0].pages[0].to;

/** Which side, section and tab an address belongs to. A detail page belongs to its list. */
export function locate(pathname: string): { side: Side; section: NavSection; page: NavPage } {
  const path = pathname.replace(/\/+$/, "");
  for (const side of SIDE_IDS) {
    for (const section of SIDES[side].sections) {
      for (const page of section.pages) {
        if (path === page.to || (page.to !== "/admin" && path.startsWith(`${page.to}/`))) return { side, section, page };
      }
    }
  }
  const today = SIDES.business.sections[0];
  return { side: "business", section: today, page: today.pages[0] };
}
