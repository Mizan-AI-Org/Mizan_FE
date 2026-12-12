import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { LanguageContext } from "@/contexts/LanguageContext";

const listPlanningRules = vi.fn();
const savePlanningRule = vi.fn();
const deletePlanningRule = vi.fn();

vi.mock("@/lib/api", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/api")>();
  return {
    ...actual,
    api: {
      ...actual.api,
      listPlanningRules: (...a: unknown[]) => listPlanningRules(...a),
      savePlanningRule: (...a: unknown[]) => savePlanningRule(...a),
      deletePlanningRule: (...a: unknown[]) => deletePlanningRule(...a),
    },
  };
});
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

import { PlanningRulesCard } from "./PlanningRulesCard";
import { PlanningWarningsBanner } from "@/components/schedule/PlanningWarningsBanner";

const t = (key: string) => key;
const wrap = (ui: React.ReactNode) => (
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
    <LanguageContext.Provider value={{ t, language: "en", setLanguage: vi.fn() } as never}>{ui}</LanguageContext.Provider>
  </QueryClientProvider>
);
const rule = { id: "r1", kind: "min_staff", scope: "role", role: "Waiter", staffId: null, count: 2, text: "", active: true, summary: "At least 2 Waiter on every shift" };

describe("PlanningRulesCard", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    listPlanningRules.mockResolvedValue([rule]);
    savePlanningRule.mockResolvedValue(rule);
    deletePlanningRule.mockResolvedValue(undefined);
  });

  it("lists the rules and adds one from plain words", async () => {
    render(wrap(<PlanningRulesCard />));
    fireEvent.click(await screen.findByText("planning_rules.title"));
    expect(await screen.findByText("At least 2 Waiter on every shift")).toBeTruthy();
    fireEvent.change(screen.getByLabelText("planning_rules.add_label"), { target: { value: "at least 3 cooks on every shift" } });
    fireEvent.click(screen.getByText("planning_rules.add"));
    await waitFor(() => expect(savePlanningRule).toHaveBeenCalledWith({ text: "at least 3 cooks on every shift" }));
  });

  it("switches a rule off and deletes it", async () => {
    render(wrap(<PlanningRulesCard />));
    fireEvent.click(await screen.findByText("planning_rules.title"));
    await screen.findByText(rule.summary);
    fireEvent.click(screen.getByRole("switch"));
    await waitFor(() => expect(savePlanningRule).toHaveBeenCalledWith({ active: false }, "r1"));
    fireEvent.click(screen.getByLabelText("planning_rules.delete"));
    await waitFor(() => expect(deletePlanningRule.mock.calls[0][0]).toBe("r1"));
  });
});

describe("PlanningWarningsBanner", () => {
  it("shows the week's warnings and nothing when there are none", () => {
    const { rerender } = render(wrap(<PlanningWarningsBanner warnings={[]} />));
    expect(screen.queryByTestId("planning-warnings")).toBeNull();
    rerender(wrap(<PlanningWarningsBanner warnings={[{ ruleId: "r1", kind: "min_staff", day: "2026-12-14", message: "Waiter: 1/2 on Mon 18:00" }]} />));
    expect(screen.getByTestId("planning-warnings").textContent).toContain("Waiter: 1/2 on Mon 18:00");
  });
});
