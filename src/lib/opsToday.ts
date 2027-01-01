import type { OpsAlert, Today } from "@/lib/opsApi";
export type Side = "business" | "technology";
import { plural } from "@/lib/opsFormat";
import { verdicts, type Verdict } from "@/lib/opsVerdicts";

/** One thing that needs a person. Everything about the same business is one row. */
export type TodoRow = {
  key: string; tone: "bad" | "warn" | "off"; label: string; title: string; lines: string[]; to: string; button: string;
  billing: boolean; alerts: OpsAlert[];
};
const SETTING_UP = "New, still setting up";
const TECHNICAL = ["miya", "cost", "system", "jobs"];
export const sideOfAlert = (a: Pick<OpsAlert, "area">): Side => (TECHNICAL.includes(a.area) ? "technology" : "business");

const alertRow = (a: OpsAlert): TodoRow => ({
  key: `alert-${a.id}`, tone: a.severity === "critical" ? "bad" : "warn", label: a.severity === "critical" ? "Act now" : "Look into it",
  title: a.title, lines: a.body ? [a.body] : [], to: a.link || "/admin/alerts", button: "See the problem", billing: false, alerts: [a],
});

/** Older tasks were saved as "3 day(s)", and carry the name the row already shows. */
const taskText = (title: string, name: string) =>
  title.replace(/(\d+) day\(s\)/, (_, n) => plural(Number(n), "day")).replace(name ? `: ${name}` : /$^/, "");

const NEVER = "Never started using Mizan";

/** Several businesses that never started are one thing to do, not several. One with another problem keeps its own row. */
function together(rows: TodoRow[]): TodoRow[] {
  const quiet = rows.filter((r) => r.label === "Never started" && !r.billing && !r.alerts.length && r.lines.every((l) => l === NEVER || l === "Setup not finished"));
  if (quiet.length < 2) return rows;
  const names = quiet.map((r) => r.title);
  return [...rows.filter((r) => !quiet.includes(r)), {
    key: "never-started", tone: "warn", label: "Never started", title: `${quiet.length} businesses signed up but never used Mizan`,
    lines: [names.length > 4 ? `${names.slice(0, 4).join(", ")} and ${names.length - 4} more` : list(names)],
    to: "/admin/tenants?show=never", button: "See them", billing: false, alerts: [],
  }];
}

function businessRows(d: Today): TodoRow[] {
  const task = d.money.charging_on === false ? "To do" : "Billing task";
  const rows = new Map<string, TodoRow>();
  for (const t of d.customers.attention) {
    const fresh = t.reasons.length === 1 && t.reasons[0] === SETTING_UP;
    rows.set(t.id, {
      key: t.id, tone: t.health === "risk" ? "bad" : fresh ? "off" : "warn",
      label: t.use === "never" ? "Never started" : t.use === "stopped" ? "Stopped using it" : t.health === "risk" ? "At risk" : fresh ? "Setting up" : "Look into it",
      title: t.name, lines: [...t.reasons], to: `/admin/tenants/${t.id}`, button: "Open business", billing: false, alerts: [],
    });
  }
  for (const b of d.billing_todo) {
    const old = b.restaurant_id ? rows.get(b.restaurant_id) : undefined;
    const text = taskText(b.title, old?.title ?? b.restaurant_name ?? "");
    if (old) {
      old.lines.push(text);
      old.billing = true;
      if (old.tone === "off") Object.assign(old, { tone: "warn", label: task });
    } else {
      const named = !!(b.restaurant_id && b.restaurant_name);
      rows.set(b.restaurant_id ?? `task-${b.id}`, {
        key: b.restaurant_id ?? `task-${b.id}`, tone: "warn", label: task, title: named ? b.restaurant_name! : text,
        lines: named ? [text] : [], to: named ? `/admin/tenants/${b.restaurant_id}` : "/admin/billing", button: named ? "Open business" : "Open the task", billing: named, alerts: [],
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
  return together([...rows.values()]);
}

const ORDER = { bad: 0, warn: 1, off: 2 };

function signupTodoRows(d: Today): TodoRow[] {
  const signups = d.pending_signups ?? [];
  return signups.map((s) => ({
    key: `signup-${s.id}`,
    tone: "warn" as const,
    label: "New signup",
    title: s.name,
    lines: [
      s.owner?.name ? `Owner: ${s.owner.name}` : "",
      s.duplicate_hints?.length ? `Possible duplicate: ${s.duplicate_hints[0]}` : "",
    ].filter(Boolean),
    to: "/admin/signups",
    button: "Review signup",
    billing: false,
    alerts: [],
  }));
}

function technologyRows(d: Today): TodoRow[] {
  return d.alerts.filter((a) => sideOfAlert(a) === "technology").map(alertRow);
}

export function todoRows(d: Today, side: Side): TodoRow[] {
  const rows = side === "business" ? businessRows(d) : technologyRows(d);
  return rows.sort((a, b) => ORDER[a.tone] - ORDER[b.tone]);
}

/** Everything that needs an operator today (signups first, then business, then technology). */
export function allTodoRows(d: Today): TodoRow[] {
  const merged = [...signupTodoRows(d), ...businessRows(d), ...technologyRows(d)];
  return merged.sort((a, b) => ORDER[a.tone] - ORDER[b.tone]);
}

const AREAS: Record<Side, string[]> = { business: ["Money", "Customers", "Messages"], technology: ["Miya", "System"] };
export const sideVerdicts = (d: Today, side: Side) => verdicts(d).filter((v) => AREAS[side].includes(v.area));
/** Nobody writing to Miya is not a problem; a service nobody checked is. */
export const doubts = (d: Today) => sideVerdicts(d, "technology").filter((v) => v.tone !== "ok" && !(v.area === "Miya" && v.tone === "unknown"));
const waiting = (d: Today, side: Side) => todoRows(d, side).filter((r) => r.tone !== "off");
const waitingRows = (d: Today) => allTodoRows(d).filter((r) => r.tone !== "off");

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
  const free = d.money.charging_on === false;
  const ids = new Set(d.customers.attention.map((t) => t.id));
  // While charging is off a task such as a new signup is about the customer: Money has nothing to show for it.
  const customers = businessRows(d).filter((r) => r.tone !== "off" && (ids.has(r.key) || r.key === "never-started" || (free && r.billing))).length;
  return {
    signups: d.pending_signup_count ?? d.pending_signups?.length ?? 0,
    money: free ? 0 : Math.max(d.billing_todo_count, d.money.overdue_count),
    customers,
    messages: open("messages"),
    system: open("system", "jobs"),
    miya: open("miya", "cost"),
  };
}

const list = (parts: string[]) => (parts.length < 2 ? parts.join("") : `${parts.slice(0, -1).join(", ")} and ${parts[parts.length - 1]}`);

export function headline(d: Today, side?: Side): string {
  if (!side) {
    const rows = waitingRows(d);
    if (rows.length) return `${plural(rows.length, "thing")} ${rows.length === 1 ? "needs" : "need"} you`;
    const doubt = doubts(d);
    if (doubt.length) return doubt.map((v) => v.reason).join(". ");
    return "Nothing needs you right now";
  }
  /** What the page opens with: the whole day in one sentence. */
  if (side === "technology") {
    const rows = waiting(d, side);
    if (rows.length) return `${plural(rows.length, "problem")} ${rows.length === 1 ? "needs" : "need"} you`;
    const doubt = doubts(d);
    return doubt.length ? doubt.map((v) => v.reason).join(". ") : "Everything is working";
  }
  // The same number as the list below it and as the switch.
  const rows = waiting(d, side).length;
  return rows ? `${plural(rows, "thing")} ${rows === 1 ? "needs" : "need"} you` : "Nothing needs you right now";
}

/** Something critical on the side that is not on screen. */
export function urgentElsewhere(d: Today, side: Side): { text: string; to: string } | null {
  const other: Side = side === "business" ? "technology" : "business";
  const alert = d.alerts.find((a) => sideOfAlert(a) === other && a.severity === "critical");
  if (alert) return { text: alert.title, to: alert.link || "/admin/alerts" };
  const system = other === "technology" ? sideVerdicts(d, other).find((v) => v.area === "System" && v.tone === "bad") : undefined;
  return system ? { text: system.reason, to: system.to } : null;
}
