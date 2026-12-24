import type { Side } from "@/components/platform-admin/opsNav";
import type { OpsAlert, Today } from "@/lib/opsApi";
import { plural } from "@/lib/opsFormat";
import { verdicts, type Verdict } from "@/lib/opsVerdicts";

/** One thing that needs a person. Everything about the same business is one row. */
export type TodoRow = {
  key: string; tone: "bad" | "warn" | "off"; label: string; title: string; lines: string[]; to: string;
  billing: boolean; alerts: OpsAlert[];
};
const SETTING_UP = "New, still setting up";
const TECHNICAL = ["miya", "cost", "system", "jobs"];
export const sideOfAlert = (a: Pick<OpsAlert, "area">): Side => (TECHNICAL.includes(a.area) ? "technology" : "business");

const alertRow = (a: OpsAlert): TodoRow => ({
  key: `alert-${a.id}`, tone: a.severity === "critical" ? "bad" : "warn", label: a.severity === "critical" ? "Act now" : "Look into it",
  title: a.title, lines: a.body ? [a.body] : [], to: a.link || "/admin/alerts", billing: false, alerts: [a],
});

/** Older tasks were saved as "3 day(s)", and carry the name the row already shows. */
const taskText = (title: string, name: string) =>
  title.replace(/(\d+) day\(s\)/, (_, n) => plural(Number(n), "day")).replace(name ? `: ${name}` : /$^/, "");

function businessRows(d: Today): TodoRow[] {
  const rows = new Map<string, TodoRow>();
  for (const t of d.customers.attention) {
    const fresh = t.reasons.length === 1 && t.reasons[0] === SETTING_UP;
    rows.set(t.id, {
      key: t.id, tone: t.health === "risk" ? "bad" : fresh ? "off" : "warn",
      label: t.health === "risk" ? "At risk" : fresh ? "Setting up" : "Watch",
      title: t.name, lines: [...t.reasons], to: `/admin/tenants/${t.id}`, billing: false, alerts: [],
    });
  }
  for (const b of d.billing_todo) {
    const old = b.restaurant_id ? rows.get(b.restaurant_id) : undefined;
    const text = taskText(b.title, old?.title ?? b.restaurant_name ?? "");
    if (old) {
      old.lines.push(text);
      old.billing = true;
      if (old.tone === "off") Object.assign(old, { tone: "warn", label: "Billing task" });
    } else {
      const named = !!(b.restaurant_id && b.restaurant_name);
      rows.set(b.restaurant_id ?? `task-${b.id}`, {
        key: b.restaurant_id ?? `task-${b.id}`, tone: "warn", label: "Billing task", title: named ? b.restaurant_name! : text,
        lines: named ? [text] : [], to: named ? `/admin/tenants/${b.restaurant_id}` : "/admin/billing", billing: named, alerts: [],
      });
    }
  }
  for (const a of d.alerts.filter((a) => sideOfAlert(a) === "business")) {
    const old = a.restaurant_id ? rows.get(a.restaurant_id) : undefined;
    if (!old) {
      rows.set(a.restaurant_id ?? `alert-${a.id}`, alertRow(a));
      continue;
    }
    old.alerts.push(a);
    // "Zaza has gone quiet" and "Not used for 8 days" are the same news.
    if (!(a.area === "customers" && old.lines.some((l) => l.startsWith("Not used for")))) old.lines.push(a.title);
    if (a.severity === "critical") Object.assign(old, { tone: "bad", label: "Act now" });
    else if (old.tone === "off") Object.assign(old, { tone: "warn", label: "Look into it" });
  }
  return [...rows.values()];
}

const ORDER = { bad: 0, warn: 1, off: 2 };
export function todoRows(d: Today, side: Side): TodoRow[] {
  const rows = side === "business" ? businessRows(d) : d.alerts.filter((a) => sideOfAlert(a) === "technology").map(alertRow);
  return rows.sort((a, b) => ORDER[a.tone] - ORDER[b.tone]);
}

const AREAS: Record<Side, string[]> = { business: ["Money", "Customers", "Messages"], technology: ["Miya", "System"] };
export const sideVerdicts = (d: Today, side: Side) => verdicts(d).filter((v) => AREAS[side].includes(v.area));
/** Nobody writing to Miya is not a problem; a service nobody checked is. */
const doubts = (d: Today) => sideVerdicts(d, "technology").filter((v) => v.tone !== "ok" && !(v.area === "Miya" && v.tone === "unknown"));
const waiting = (d: Today, side: Side) => todoRows(d, side).filter((r) => r.tone !== "off");

/** The few words under each half of the switch. */
export function sideStatus(d: Today, side: Side): { tone: Verdict["tone"]; word: string } {
  const rows = waiting(d, side);
  if (rows.length) return { tone: rows[0].tone === "bad" ? "bad" : "warn", word: `${rows.length} to do` };
  if (side === "business") return { tone: "ok", word: "Nothing to do" };
  const doubt = doubts(d);
  if (doubt.some((v) => v.tone === "bad")) return { tone: "bad", word: "Problem" };
  if (doubt.some((v) => v.tone === "warn")) return { tone: "warn", word: "Take a look" };
  if (doubt.length) return { tone: "unknown", word: "Not checked" };
  return { tone: "ok", word: "All good" };
}

/** Numbers beside the menu links. */
export function sectionCounts(d: Today): Record<string, number> {
  const open = (...areas: string[]) => d.alerts.filter((a) => areas.includes(a.area)).length;
  const customers = d.customers.attention.filter((t) => !(t.reasons.length === 1 && t.reasons[0] === SETTING_UP)).length;
  return { money: Math.max(d.billing_todo_count, d.money.overdue_count), customers, messages: open("messages"), system: open("system", "jobs"), miya: open("miya", "cost") };
}

const list = (parts: string[]) => (parts.length < 2 ? parts.join("") : `${parts.slice(0, -1).join(", ")} and ${parts[parts.length - 1]}`);

/** What the page opens with: the whole day in one sentence. */
export function headline(d: Today, side: Side): string {
  if (side === "technology") {
    const rows = waiting(d, side);
    if (rows.length) return `${plural(rows.length, "problem")} ${rows.length === 1 ? "needs" : "need"} you`;
    const doubt = doubts(d);
    return doubt.length ? doubt.map((v) => v.reason).join(". ") : "Everything is working";
  }
  const { customers, messages } = sectionCounts(d);
  const money = d.billing_todo_count;
  const parts = [
    money ? plural(money, "billing task") : "", customers ? plural(customers, "customer") : "",
    messages ? plural(messages, "message problem") : "",
  ].filter(Boolean);
  if (parts.length) return `${list(parts)} ${money + customers + messages === 1 ? "needs" : "need"} you`;
  const rest = waiting(d, side).length;
  if (rest) return `${plural(rest, "thing")} ${rest === 1 ? "needs" : "need"} you`;
  return "Nothing needs you right now";
}

/** Something critical on the side that is not on screen. */
export function urgentElsewhere(d: Today, side: Side): { text: string; to: string } | null {
  const other: Side = side === "business" ? "technology" : "business";
  const alert = d.alerts.find((a) => sideOfAlert(a) === other && a.severity === "critical");
  if (alert) return { text: alert.title, to: alert.link || "/admin/alerts" };
  const system = other === "technology" ? sideVerdicts(d, other).find((v) => v.area === "System" && v.tone === "bad") : undefined;
  return system ? { text: system.reason, to: system.to } : null;
}
