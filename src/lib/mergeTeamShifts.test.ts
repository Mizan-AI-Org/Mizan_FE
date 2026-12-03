import { describe, expect, it } from "vitest";

import { mergeTeamShifts } from "./mergeTeamShifts";
import type { Shift } from "@/types/schedule";

function shift(partial: Partial<Shift> & Pick<Shift, "id" | "staffId">): Shift {
  return {
    title: "Dinner",
    start: "18:00",
    end: "23:30",
    date: "2026-11-04",
    day: 2,
    ...partial,
  };
}

describe("mergeTeamShifts", () => {
  it("keeps a process checklist per staff when merging a team slot", () => {
    const rows = mergeTeamShifts([
      shift({
        id: "a",
        staffId: "staff-1",
        staff_members: ["staff-1"],
        task_templates: ["bar"],
        staff_templates: { "staff-1": ["bar"] },
      }),
      shift({
        id: "b",
        staffId: "staff-2",
        staff_members: ["staff-2"],
        task_templates: ["kitchen"],
        staff_templates: { "staff-2": ["kitchen"] },
      }),
    ]);

    expect(rows).toHaveLength(1);
    expect(rows[0].staff_members).toEqual(["staff-1", "staff-2"]);
    expect(rows[0].staff_templates).toEqual({
      "staff-1": ["bar"],
      "staff-2": ["kitchen"],
    });
    expect(rows[0].task_templates).toEqual(["bar", "kitchen"]);
  });
});
