import { describe, expect, it } from "vitest";
import type { Today } from "@/lib/opsApi";
import { count, dayLabel, duration, every, mad, percent, usd } from "@/lib/opsFormat";
import { verdicts } from "@/lib/opsVerdicts";

const quiet = {
  alerts: [], billing_todo: [], billing_todo_count: 0,
  money: { overdue_count: 0, overdue_ttc: 0, waiting_tenants: 0 },
  customers: { attention: [], used_7d: 3 },
  messages: { "24h": { total: 10, failed: 0 } },
  miya: { "24h": { turns: 5, failed: 0 } },
  system: { services: [{ name: "Database", status: "ok" }], jobs: { total: 3, failed: 0, late: 0 }, errors_open: 0 },
} as unknown as Today;
const word = (d: Today) => Object.fromEntries(verdicts(d).map((v) => [v.area, v.tone]));

describe("Today's statuses", () => {
  it("is all good only when everything was measured and fine", () => {
    expect(word(quiet)).toEqual({ Money: "ok", Customers: "ok", Messages: "ok", Miya: "ok", System: "ok" });
  });
  it("never shows green for something that was not measured", () => {
    const d = { ...quiet, messages: { "24h": { total: 0, failed: 0 } }, miya: { "24h": { turns: 0, failed: 0 } }, system: { ...quiet.system, services: [{ name: "Miya", status: "unknown" }] } } as unknown as Today;
    expect(word(d)).toMatchObject({ Messages: "unknown", Miya: "unknown", System: "unknown" });
  });
  it("names what is down", () => {
    const d = { ...quiet, system: { ...quiet.system, services: [{ name: "Database", status: "down" }] } } as unknown as Today;
    expect(verdicts(d).find((v) => v.area === "System")).toMatchObject({ tone: "bad", reason: "Not working: Database" });
  });
});

describe("numbers", () => {
  it("writes a missing value as not measured, not as 0", () => {
    for (const f of [count, percent, mad, usd, duration]) expect(f(null)).toBe("Not measured");
    expect([count(0), mad(0), usd(0)]).toEqual(["0", "0 MAD", "$0.00"]);
  });
  it("reads well", () => {
    expect([mad(1234.5), usd(0.004), duration(65000), every(300), every(60)]).toEqual(["1,234.5 MAD", "under $0.01", "1 min 5 s", "Every 5 minutes", "Every minute"]);
    expect(dayLabel("2026-12-24")).toBe("24 Dec");
  });
});
