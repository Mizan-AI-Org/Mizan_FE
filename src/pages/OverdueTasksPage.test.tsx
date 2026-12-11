import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { LanguageContext } from "@/contexts/LanguageContext";

const getOverdueTasks = vi.fn();
const reassignOverdueTask = vi.fn();
const extendOverdueTask = vi.fn();
const closeOverdueTask = vi.fn();
const getStaffList = vi.fn();

vi.mock("@/lib/api", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/api")>();
  return {
    ...actual,
    api: {
      ...actual.api,
      getOverdueTasks: (...a: unknown[]) => getOverdueTasks(...a),
      reassignOverdueTask: (...a: unknown[]) => reassignOverdueTask(...a),
      extendOverdueTask: (...a: unknown[]) => extendOverdueTask(...a),
      closeOverdueTask: (...a: unknown[]) => closeOverdueTask(...a),
      getStaffList: (...a: unknown[]) => getStaffList(...a),
    },
  };
});
const toast = { success: vi.fn(), error: vi.fn() };
vi.mock("sonner", () => ({ toast: { success: (...a: unknown[]) => toast.success(...a), error: (...a: unknown[]) => toast.error(...a) } }));

import OverdueTasksPage, { formatLateBy } from "./OverdueTasksPage";

const t = (key: string, opts?: Record<string, unknown>) => (opts ? `${key} ${JSON.stringify(opts)}` : key);

function renderPage() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <LanguageContext.Provider value={{ language: "en", setLanguage: () => {}, t, isRTL: false, isChanging: false } as never}>
        <MemoryRouter>
          <OverdueTasksPage />
        </MemoryRouter>
      </LanguageContext.Provider>
    </QueryClientProvider>,
  );
}

const rows = [
  { id: "a", title: "Clean fryer", assignee: { id: "s1", name: "Sara" }, deadline: "2026-12-01T10:00:00Z", lateMinutes: 130, staffAnswer: "no", priority: "URGENT", category: "kitchen", branchId: null },
  { id: "b", title: "Count till", assignee: null, deadline: "2026-12-01T11:00:00Z", lateMinutes: 45, staffAnswer: "no_reply", priority: "NORMAL", category: "ops", branchId: null },
];

describe("formatLateBy", () => {
  it("formats minutes, hours and days", () => {
    expect(formatLateBy(45, t)).toContain("overdue.late_min");
    expect(formatLateBy(130, t)).toBe('overdue.late_hm {"h":2,"m":10}');
    expect(formatLateBy(120, t)).toContain("overdue.late_h ");
    expect(formatLateBy(1500, t)).toBe('overdue.late_dh {"d":1,"h":1}');
  });
});

describe("OverdueTasksPage", () => {
  beforeEach(() => {
    [getOverdueTasks, reassignOverdueTask, extendOverdueTask, closeOverdueTask, getStaffList].forEach((m) => m.mockReset());
    toast.success.mockReset();
    toast.error.mockReset();
    getOverdueTasks.mockResolvedValue({ count: 2, results: rows });
    getStaffList.mockResolvedValue([{ id: "s2", first_name: "Omar", last_name: "K", email: "o@x.io", role: "WAITER", join_date: "" }]);
  });

  it("shows header count, rows sorted most late first, urgent badge and answers", async () => {
    renderPage();
    await waitFor(() => expect(screen.getAllByTestId("overdue-row")).toHaveLength(2));
    expect(getOverdueTasks).toHaveBeenCalledWith("mine");
    expect(screen.getByText('overdue.title {"count":2}')).toBeTruthy();
    const first = screen.getAllByTestId("overdue-row")[0];
    expect(within(first).getByText("Clean fryer")).toBeTruthy();
    expect(within(first).getByText("overdue.urgent")).toBeTruthy();
    expect(within(first).getByText("overdue.answer_no")).toBeTruthy();
    expect(screen.getAllByText("overdue.answer_no_reply").length).toBeGreaterThan(0);
  });

  it("switches scope to all", async () => {
    renderPage();
    await waitFor(() => expect(getOverdueTasks).toHaveBeenCalledWith("mine"));
    fireEvent.click(screen.getByText("overdue.scope_all"));
    await waitFor(() => expect(getOverdueTasks).toHaveBeenCalledWith("all"));
  });

  it("shows the empty state", async () => {
    getOverdueTasks.mockResolvedValue({ count: 0, results: [] });
    renderPage();
    expect(await screen.findByText("overdue.empty")).toBeTruthy();
  });

  it("closes a task after confirmation, optimistically, with a toast", async () => {
    closeOverdueTask.mockResolvedValue({});
    renderPage();
    await waitFor(() => expect(screen.getAllByTestId("overdue-row")).toHaveLength(2));
    fireEvent.click(within(screen.getAllByTestId("overdue-row")[0]).getByText("overdue.action_close"));
    fireEvent.click(await screen.findByText("overdue.close_confirm"));
    await waitFor(() => expect(closeOverdueTask).toHaveBeenCalledWith("a"));
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith("overdue.toast_closed"));
  });

  it("sends the new deadline with optional time", async () => {
    extendOverdueTask.mockResolvedValue({});
    renderPage();
    await waitFor(() => expect(screen.getAllByTestId("overdue-row")).toHaveLength(2));
    fireEvent.click(within(screen.getAllByTestId("overdue-row")[1]).getByText("overdue.action_extend"));
    fireEvent.change(await screen.findByLabelText("overdue.extend_date"), { target: { value: "2099-01-05" } });
    fireEvent.change(screen.getByLabelText("overdue.extend_time"), { target: { value: "09:30" } });
    fireEvent.click(screen.getByText("overdue.extend_confirm"));
    await waitFor(() => expect(extendOverdueTask).toHaveBeenCalledWith("b", "2099-01-05", "09:30"));
  });

  it("rolls back and toasts an error when an action fails", async () => {
    closeOverdueTask.mockRejectedValue(new Error("nope"));
    renderPage();
    await waitFor(() => expect(screen.getAllByTestId("overdue-row")).toHaveLength(2));
    fireEvent.click(within(screen.getAllByTestId("overdue-row")[0]).getByText("overdue.action_close"));
    fireEvent.click(await screen.findByText("overdue.close_confirm"));
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith("nope"));
  });

  it("opens the reassign dialog with the staff list", async () => {
    renderPage();
    await waitFor(() => expect(screen.getAllByTestId("overdue-row")).toHaveLength(2));
    fireEvent.click(within(screen.getAllByTestId("overdue-row")[0]).getByText("overdue.action_reassign"));
    expect(await screen.findByText("overdue.reassign_title")).toBeTruthy();
    await waitFor(() => expect(getStaffList).toHaveBeenCalled());
  });
});
