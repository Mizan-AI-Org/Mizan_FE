import { describe, expect, it } from "vitest";
import { calculateShiftPosition, parseShiftTime, type CalendarConfig } from "./calendarUtils";
import type { Shift } from "@/types/schedule";

function shift(start: string, end: string): Shift {
  return {
    id: "s1",
    title: "Service",
    start,
    end,
    date: "2026-09-28",
    day: 0,
    staffId: "a",
  };
}

const config: CalendarConfig = {
  hourHeight: 60,
  startHour: 0,
  endHour: 24,
  timezone: "Africa/Casablanca",
  responsive: false,
};

describe("parseShiftTime", () => {
  it("keeps 04:00 and 16:00 on their own rows and rolls an overnight shift forward", () => {
    const base = new Date("2026-09-28T12:00:00");
    const early = parseShiftTime(shift("04:00", "12:00"), base, "Africa/Casablanca");
    const late = parseShiftTime(shift("16:00", "23:00"), base, "Africa/Casablanca");
    const overnight = parseShiftTime(shift("22:00", "04:00"), base, "Africa/Casablanca");

    expect(early.start.getHours()).toBe(4);
    expect(late.start.getHours()).toBe(16);
    expect(overnight.end.getTime()).toBeGreaterThan(overnight.start.getTime());
    expect(overnight.end.getHours()).toBe(4);

    const placed = calculateShiftPosition(shift("04:00", "08:00"), base, config, []);
    expect(placed.position.top).toBe(4 * config.hourHeight);
  });
});
