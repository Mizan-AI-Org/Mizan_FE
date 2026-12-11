import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it } from "vitest";

import { COMMAND_ROUTES, overdueTileCount } from "@/lib/commandCentre";
import { Kpi } from "./CommandCentreView";

describe("overdue tile", () => {
  it("prefers overdueMine and falls back to overdue", () => {
    expect(overdueTileCount({ overdue: 9, overdueMine: 3 })).toBe(3);
    expect(overdueTileCount({ overdue: 9 })).toBe(9);
    expect(overdueTileCount({ overdue: 9, overdueMine: 0 })).toBe(0);
    expect(overdueTileCount(undefined)).toBe(0);
  });

  it("links to the dedicated overdue page", () => {
    expect(COMMAND_ROUTES.overdue).toBe("/dashboard/operations/overdue");
  });

  it("is red when there is something to handle and calm at zero", () => {
    const { rerender } = render(
      <MemoryRouter>
        <Kpi tone="overdue" href={COMMAND_ROUTES.overdue} label="To handle" value="3" alert />
      </MemoryRouter>,
    );
    const link = screen.getByRole("link");
    expect(link.getAttribute("href")).toBe("/dashboard/operations/overdue");
    expect(link.getAttribute("data-alert")).toBe("true");
    expect(link.className).toContain("bg-red-600");
    rerender(
      <MemoryRouter>
        <Kpi tone="overdue" href={COMMAND_ROUTES.overdue} label="To handle" value="0" alert={false} />
      </MemoryRouter>,
    );
    const calm = screen.getByRole("link");
    expect(calm.getAttribute("data-alert")).toBeNull();
    expect(calm.className).not.toContain("bg-red-600");
  });
});
