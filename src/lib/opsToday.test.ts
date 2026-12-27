import { describe, expect, it } from "vitest";
import type { Today } from "@/lib/opsApi";
import { NO_NAME, channelName, personName, plainWord } from "@/lib/opsPeople";
import { headline, sectionCounts, sideStatus, sideVerdicts, todoRows, urgentElsewhere } from "@/lib/opsToday";

const alert = (over: object) => ({ id: "a1", area: "system", severity: "warning", title: "T", body: "", link: "/admin/health", restaurant_id: null, restaurant_name: "", first_seen: "2026-12-24T10:00:00Z", seen_by: "", ...over });
const day = (over: object = {}) => ({
  alerts: [], billing_todo: [], billing_todo_count: 0,
  money: { overdue_count: 0, overdue_ttc: 0, waiting_tenants: 0 }, customers: { attention: [], used_7d: 3 },
  messages: { "24h": { total: 10, failed: 0 } }, miya: { "24h": { turns: 5, failed: 0 } },
  system: { services: [{ name: "Database", status: "ok" }], jobs: { total: 3, failed: 0, late: 0 }, errors_open: 0 }, ...over,
}) as unknown as Today;
const zaza = { id: "z", name: "Zaza", health: "risk", use: "stopped", reasons: ["Not used for 8 days", "Trial over, not billed"], last_used_at: null };
const fresh = { id: "n", name: "Newcomer", health: "watch", use: "new", reasons: ["New, still setting up"], last_used_at: null };

describe("one line per business", () => {
  const d = day({
    customers: { attention: [fresh, zaza], used_7d: 1 }, billing_todo_count: 1,
    billing_todo: [{ id: "b", title: "Trial ending in 3 day(s): Zaza", created_at: "", restaurant_id: "z", restaurant_name: "Zaza" }],
    alerts: [alert({ id: "q", area: "customers", title: "Zaza has gone quiet", restaurant_id: "z" }), alert({ id: "m", area: "messages", title: "Morning briefing not sent to Zaza", restaurant_id: "z" })],
  });
  it("joins the task, the reasons and the alerts, and loses none of them", () => {
    const rows = todoRows(d, "business");
    expect(rows.map((r) => r.title)).toEqual(["Zaza", "Newcomer"]);
    expect(rows[0].lines).toEqual(["Not used for 8 days", "Trial over, not billed", "Trial ending in 3 days", "Morning briefing not sent to Zaza"]);
    expect(rows[0].alerts.map((a) => a.id)).toEqual(["q", "m"]);
    expect(rows[0].billing).toBe(true);
  });
  it("does not count a business that is only setting up as work", () => {
    expect(sideStatus(d, "business")).toEqual({ tone: "bad", word: "1 to do" });
    expect(sectionCounts(d)).toMatchObject({ money: 1, customers: 1, messages: 1 });
    expect(headline(d, "business")).toBe("1 thing needs you");
    expect(sideStatus(day({ customers: { attention: [fresh], used_7d: 1 } }), "business").word).toBe("Nothing to do");
  });
  it("keeps a task or an alert that belongs to no business on the list", () => {
    const rows = todoRows(day({ billing_todo: [{ id: "b", title: "Welcome cap", created_at: "", restaurant_id: null }], alerts: [alert({ area: "messages", title: "Failing" })] }), "business");
    expect(rows.map((r) => r.title).sort()).toEqual(["Failing", "Welcome cap"]);
  });
});

describe("businesses that never started", () => {
  const never = (id: string, reasons = ["Never started using Mizan"]) => ({ id, name: `B${id}`, health: "watch", use: "never", reasons, last_used_at: null });
  const with_ = (attention: object[], over: object = {}) => day({ customers: { attention, used_7d: 1 }, ...over });
  it("are one thing to do, with their names and one button", () => {
    const d = with_([never("1"), never("2", ["Never started using Mizan", "Setup not finished"]), never("3"), never("4"), never("5"), zaza]);
    const rows = todoRows(d, "business");
    expect(rows.map((r) => r.title)).toEqual(["Zaza", "5 businesses signed up but never used Mizan"]);
    expect(rows[1]).toMatchObject({ lines: ["B1, B2, B3, B4 and 1 more"], to: "/admin/tenants?show=never", button: "See them", label: "Never started" });
    expect([headline(d, "business"), sideStatus(d, "business").word, sectionCounts(d).customers]).toEqual(["2 things need you", "2 to do", 2]);
  });
  it("keep their own row when alone or when something else is wrong", () => {
    expect(todoRows(with_([never("1")]), "business").map((r) => r.title)).toEqual(["B1"]);
    const d = with_([never("1"), never("2"), never("3", ["Never started using Mizan", "4 WhatsApp messages failed this week"])]);
    expect(todoRows(d, "business").map((r) => r.title).sort()).toEqual(["2 businesses signed up but never used Mizan", "B3"]);
  });
});

describe("while charging is off", () => {
  const free = { overdue_count: 0, overdue_ttc: 0, waiting_tenants: 4, charging_on: false };
  it("says so, and never calls a signup a billing task", () => {
    expect(sideVerdicts(day({ money: free }), "business")[0]).toMatchObject({ area: "Money", tone: "off", word: "Not charging" });
    const d = day({ money: free, billing_todo_count: 1, billing_todo: [{ id: "b", title: "New signup: Zaza", created_at: "", restaurant_id: "z", restaurant_name: "Zaza" }] });
    expect(todoRows(d, "business")[0]).toMatchObject({ label: "To do", title: "Zaza", lines: ["New signup"], button: "Open business" });
    expect(sectionCounts(d)).toMatchObject({ money: 0, customers: 1 });
  });
});

describe("the two sides", () => {
  it("says it is fine only when it is", () => {
    expect([headline(day(), "business"), headline(day(), "technology")]).toEqual(["Nothing needs you right now", "Everything is working"]);
    expect(sideStatus(day(), "technology")).toEqual({ tone: "ok", word: "All good" });
    const unknown = day({ system: { services: [{ name: "Miya", status: "unknown" }], jobs: { failed: 0, late: 0 }, errors_open: 0 } });
    expect(sideStatus(unknown, "technology").word).toBe("Not checked");
    expect(headline(unknown, "technology")).toBe("Not checked recently: Miya");
  });
  it("tells you on Business when something critical breaks in Technology, and the reverse", () => {
    const down = day({ alerts: [alert({ severity: "critical", title: "Database is not working" })] });
    expect(urgentElsewhere(down, "business")).toEqual({ text: "Database is not working", to: "/admin/health" });
    expect(urgentElsewhere(down, "technology")).toBeNull();
    expect(urgentElsewhere(day({ alerts: [alert({ area: "messages", severity: "critical", title: "X" })] }), "technology")?.text).toBe("X");
    expect(urgentElsewhere(day({ alerts: [alert({})] }), "business")).toBeNull();
  });
});

describe("the status cards", () => {
  const miya = (d: Today) => sideVerdicts(d, "technology").find((v) => v.area === "Miya");
  it("never calls Miya good while Miya is down", () => {
    expect(miya(day())?.word).toBe("Good");
    expect(miya(day({ alerts: [alert({ severity: "critical", title: "Miya is not working" })] }))?.word).toBe("Down");
    expect(miya(day({ system: { services: [{ name: "Miya", status: "down" }], jobs: { failed: 0, late: 0 }, errors_open: 0 } }))?.word).toBe("Down");
  });
  it("counts an overdue invoice beside Money even when no task was made for it", () => {
    expect(sectionCounts(day({ money: { overdue_count: 2, overdue_ttc: 10, waiting_tenants: 0 } })).money).toBe(2);
  });
});

describe("people", () => {
  it("never shows an email or a phone number as a name", () => {
    expect([personName("salma@x.ma"), personName("+212 600-000-071"), personName("", null)]).toEqual([NO_NAME, NO_NAME, NO_NAME]);
    expect(personName("Salma", "Idrissi")).toBe("Salma Idrissi");
    expect(personName("Salma", "71")).toBe("Salma 71");
  });
  it("writes roles and places in plain words", () => {
    expect([plainWord("SUPER_ADMIN"), plainWord("WAITER"), channelName("whatsapp"), channelName("web")]).toEqual(["Super admin", "Waiter", "WhatsApp", "Web app"]);
  });
});
