import {
  Bot, Building2, LayoutDashboard, MessageCircle, Server, Settings, ShieldCheck, Wallet, type LucideIcon,
} from "lucide-react";

/** The only list of where things are in the admin. The switch, the menu and the tabs all read it. */
export type Side = "business" | "technology";
export type NavPage = { to: string; label: string; about: string };
export type NavSection = { id: string; label: string; about: string; icon: LucideIcon; pages: NavPage[] };

export const SIDES: Record<Side, { label: string; about: string; sections: NavSection[] }> = {
  business: {
    label: "Business",
    about: "Your customers, your money and the messages Mizan sends. Start here every day.",
    sections: [
      { id: "today", label: "Today", about: "What needs you", icon: LayoutDashboard, pages: [{ to: "/admin", label: "Today", about: "What needs you today, and four numbers that say how the business is doing." }] },
      { id: "money", label: "Money", about: "Charging, prices and invoices", icon: Wallet, pages: [
        { to: "/admin/revenue", label: "Overview", about: "Turn charging on or off, and see what Mizan earns." },
        { to: "/admin/billing", label: "Prices and invoices", about: "Set your prices and bank details, and follow invoices." },
      ] },
      { id: "customers", label: "Customers", about: "Businesses and the people in them", icon: Building2, pages: [
        { to: "/admin/tenants", label: "Businesses", about: "Every customer business: who uses Mizan, who stopped and who never started." },
        { to: "/admin/agencies", label: "Agencies", about: "Businesses that look after other businesses, such as a repair company." },
        { to: "/admin/users", label: "People", about: "Everyone with an account. Unlock someone or reset a password here." },
      ] },
      { id: "messages", label: "Messages", about: "WhatsApp messages and chats with Miya", icon: MessageCircle, pages: [
        { to: "/admin/messages", label: "WhatsApp messages", about: "Messages Mizan sent on WhatsApp, and why any of them failed." },
        { to: "/admin/agent/conversations", label: "Chats with Miya", about: "What people write to Miya and what Miya answers." },
        { to: "/admin/briefings", label: "Briefings", about: "The morning and evening summaries sent to owners and managers." },
      ] },
    ],
  },
  technology: {
    label: "Technology",
    about: "Whether Mizan and Miya are working. Open it when something looks wrong.",
    sections: [
      { id: "tech-today", label: "Today", about: "What is broken", icon: LayoutDashboard, pages: [{ to: "/admin/technology", label: "Today", about: "What is broken, if anything, and four numbers that say how Mizan is running." }] },
      { id: "system", label: "System", about: "Services, alerts and errors", icon: Server, pages: [
        { to: "/admin/health", label: "Health", about: "Each service Mizan depends on, and whether it works right now." },
        { to: "/admin/alerts", label: "Alerts", about: "Problems Mizan noticed by itself, and who gets told." },
        { to: "/admin/jobs", label: "Background jobs", about: "Work Mizan does by itself, such as briefings and reminders." },
        { to: "/admin/errors", label: "Server errors", about: "Mistakes in Mizan's own code. Send these to a developer." },
      ] },
      { id: "miya", label: "Miya", about: "How well Miya answers, and what it costs", icon: Bot, pages: [
        { to: "/admin/agent/quality", label: "Performance", about: "How often Miya answers well, and how fast." },
        { to: "/admin/agent/errors", label: "Errors", about: "Answers that failed, and answers worth checking." },
        { to: "/admin/agent/turns", label: "Answers", about: "Every single answer Miya gave. Search for a word to find one." },
        { to: "/admin/agent/cost", label: "AI cost", about: "What Miya costs, by day and by business." },
      ] },
      { id: "whatsapp", label: "WhatsApp setup", about: "The number and templates", icon: Settings, pages: [{ to: "/admin/whatsapp", label: "WhatsApp setup", about: "The WhatsApp number and message templates Mizan uses." }] },
      { id: "access", label: "Team access", about: "Who can open this admin, and what they did", icon: ShieldCheck, pages: [
        { to: "/admin/audit", label: "Admin activity", about: "What your team did in this admin, and when." },
        { to: "/admin/operators", label: "Operators", about: "Who can open this admin." },
      ] },
    ],
  },
};
export const ALL_PAGES = () => SIDE_IDS.flatMap((side) => SIDES[side].sections.flatMap((section) => section.pages.map((page) => ({ side, section, page }))));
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
