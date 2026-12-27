import type { Today } from "@/lib/opsApi";
import { count, mad, plural } from "@/lib/opsFormat";

export type Verdict = { area: string; tone: "ok" | "warn" | "bad" | "off" | "unknown"; word: string; reason: string; to: string };

/** One status per part of the business, always with the reason. */
export function verdicts(d: Today): Verdict[] {
  const out: Verdict[] = [];
  const { money, customers, messages, miya, system } = d;
  const open = (...areas: string[]) => d.alerts.filter((a) => areas.includes(a.area));

  if (money.charging_on === false && !d.billing_todo_count) {
    out.push({ area: "Money", tone: "off", word: "Not charging", reason: "Charging is off. Nobody is billed.", to: "/admin/revenue" });
  } else if (money.overdue_count) {
    out.push({ area: "Money", tone: "bad", word: "Act now", reason: `${mad(money.overdue_ttc)} overdue on ${plural(money.overdue_count, "invoice")}`, to: "/admin/revenue" });
  } else if (d.billing_todo_count) {
    out.push({ area: "Money", tone: "warn", word: "To do", reason: `${plural(d.billing_todo_count, "task")} waiting for you`, to: "/admin/billing" });
  } else if (money.waiting_tenants) {
    out.push({ area: "Money", tone: "warn", word: "Not billed", reason: `${plural(money.waiting_tenants, "customer")} on trial or not billed yet`, to: "/admin/revenue" });
  } else {
    out.push({ area: "Money", tone: "ok", word: "Good", reason: "Nothing overdue and everyone is billed", to: "/admin/revenue" });
  }

  const risk = customers.attention.filter((t) => t.health === "risk").length;
  const watch = customers.attention.length - risk;
  out.push(
    risk ? { area: "Customers", tone: "bad", word: "At risk", reason: `${plural(risk, "customer")} at risk`, to: "/admin/tenants" }
    : watch ? { area: "Customers", tone: "warn", word: "Watch", reason: `${plural(watch, "customer")} to watch`, to: "/admin/tenants" }
    : { area: "Customers", tone: "ok", word: "Good", reason: `${plural(customers.used_7d, "business", "businesses")} used Mizan this week`, to: "/admin/tenants" },
  );

  const m = messages["24h"];
  const messageAlerts = open("messages");
  out.push(
    messageAlerts.length ? { area: "Messages", tone: messageAlerts.some((a) => a.severity === "critical") ? "bad" : "warn", word: "Problem", reason: messageAlerts[0].title, to: "/admin/messages" }
    : !m.total ? { area: "Messages", tone: "unknown", word: "None sent", reason: "No WhatsApp messages in 24 hours", to: "/admin/messages" }
    : m.failed ? { area: "Messages", tone: "warn", word: "Some failed", reason: `${count(m.failed)} of ${count(m.total)} failed in 24 hours`, to: "/admin/messages?status=failed" }
    : { area: "Messages", tone: "ok", word: "Good", reason: `${plural(m.total, "message")} in 24 hours, none failed`, to: "/admin/messages" },
  );

  const t = miya["24h"];
  const miyaAlerts = open("miya", "cost");
  const down = d.alerts.find((a) => a.title === "Miya is not working") || system.services.find((s) => s.name === "Miya" && s.status === "down");
  out.push(
    down ? { area: "Miya", tone: "bad", word: "Down", reason: "Miya is not answering anyone", to: "/admin/health" }
    : miyaAlerts.length ? { area: "Miya", tone: miyaAlerts.some((a) => a.severity === "critical") ? "bad" : "warn", word: "Problem", reason: miyaAlerts[0].title, to: miyaAlerts[0].link }
    : !t.turns ? { area: "Miya", tone: "unknown", word: "Not used", reason: "Nobody wrote to Miya in 24 hours", to: "/admin/agent/quality" }
    : t.failed ? { area: "Miya", tone: "warn", word: "Some failed", reason: `${count(t.failed)} of ${count(t.turns)} answers failed in 24 hours`, to: "/admin/agent/errors" }
    : { area: "Miya", tone: "ok", word: "Good", reason: `${plural(t.turns, "answer")} in 24 hours, none failed`, to: "/admin/agent/quality" },
  );

  const named = (status: string) => system.services.filter((s) => s.status === status).map((s) => s.name).join(", ");
  const { jobs } = system;
  out.push(
    named("down") ? { area: "System", tone: "bad", word: "Down", reason: `Not working: ${named("down")}`, to: "/admin/health" }
    : jobs.failed || jobs.late ? { area: "System", tone: "bad", word: "Problem", reason: `${plural(jobs.failed + jobs.late, "background job")} failing or stopped`, to: "/admin/jobs" }
    : named("unknown") ? { area: "System", tone: "unknown", word: "Unknown", reason: `Not checked recently: ${named("unknown")}`, to: "/admin/health" }
    : named("warn") ? { area: "System", tone: "warn", word: "Look", reason: `Needs a look: ${named("warn")}`, to: "/admin/health" }
    : system.errors_open ? { area: "System", tone: "warn", word: "Errors", reason: `${plural(system.errors_open, "server error")} not fixed yet`, to: "/admin/errors" }
    : { area: "System", tone: "ok", word: "Good", reason: "Every connected service is working", to: "/admin/health" },
  );
  return out;
}
