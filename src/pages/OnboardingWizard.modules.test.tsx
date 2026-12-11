import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("react-i18next", async (importOriginal) => ({
  ...(await importOriginal<typeof import("react-i18next")>()),
  useTranslation: () => ({
    t: (k: string, o?: unknown) =>
      typeof o === "string" ? o : ((o as { defaultValue?: string } | undefined)?.defaultValue ?? k),
  }),
}));

vi.mock("@/lib/api", () => ({
  api: {
    getModuleCatalog: vi.fn(),
    getTenantModules: vi.fn(),
    updateTenantModules: vi.fn(),
  },
}));

import { api } from "@/lib/api";
import { LanguageContext } from "@/contexts/LanguageContext";
import { ModulesStep, resumeWizardStep } from "./OnboardingWizard";

const mocked = api as unknown as Record<"getModuleCatalog" | "getTenantModules" | "updateTenantModules", ReturnType<typeof vi.fn>>;

const baseStatus = (over: Record<string, unknown> = {}) =>
  ({
    restaurant_id: "r1",
    completed: false,
    completed_at: null,
    steps: {},
    order: [],
    required_steps: [],
    optional_steps: [],
    next_step: "modules",
    business_vertical: "RETAIL",
    config: { widget_role_visibility: {}, category_owners: {}, google_calendar: {} },
    ...over,
  }) as never;

function renderStep(props: { alreadyDone?: boolean; onSaved?: () => void; onSkip?: () => void } = {}) {
  const qc = new QueryClient();
  const onSaved = props.onSaved ?? vi.fn();
  const onSkip = props.onSkip ?? vi.fn();
  render(
    <LanguageContext.Provider
      value={{ language: "en", setLanguage: () => {}, t: (k: string) => k, isRTL: false, isChanging: false }}
    >
      <QueryClientProvider client={qc}>
        <ModulesStep status={baseStatus()} alreadyDone={props.alreadyDone ?? false} onSaved={onSaved} onSkip={onSkip} />
      </QueryClientProvider>
    </LanguageContext.Provider>,
  );
  return { onSaved, onSkip };
}

beforeEach(() => {
  vi.resetAllMocks();
  mocked.getModuleCatalog.mockResolvedValue({
    modules: [],
    recommended: [],
    defaultEnabled: ["operations", "team", "attendance", "scheduling", "hr", "geo_clock", "checklists", "accountability", "incidents"],
    pricing: undefined,
  });
  mocked.updateTenantModules.mockResolvedValue({});
});

describe("Modules step", () => {
  it("Skip only moves on: it never writes modules", async () => {
    mocked.getTenantModules.mockResolvedValue({ selected: ["operations", "team", "finance"], modulesChosenAt: "2026-12-01" });
    const { onSkip } = renderStep();
    await waitFor(() => expect(mocked.getTenantModules).toHaveBeenCalled());
    fireEvent.click(screen.getByText("Skip for now"));
    expect(onSkip).toHaveBeenCalledTimes(1);
    expect(mocked.updateTenantModules).not.toHaveBeenCalled();
  });

  it("Continue keeps the modules a tenant already chose", async () => {
    mocked.getTenantModules.mockResolvedValue({ selected: ["operations", "team", "finance"], modulesChosenAt: "2026-12-01" });
    const { onSaved } = renderStep();
    await waitFor(() => expect(mocked.getTenantModules).toHaveBeenCalled());
    await new Promise((r) => setTimeout(r, 0));
    fireEvent.click(screen.getByText("Continue"));
    await waitFor(() => expect(onSaved).toHaveBeenCalled());
    expect(mocked.updateTenantModules).toHaveBeenCalledWith(["finance"]);
  });

  it("pre-selects the sector defaults for a tenant that never chose", async () => {
    mocked.getTenantModules.mockResolvedValue({ selected: undefined, modulesChosenAt: null });
    const { onSaved } = renderStep();
    await waitFor(() => expect(mocked.getTenantModules).toHaveBeenCalled());
    await new Promise((r) => setTimeout(r, 0));
    fireEvent.click(screen.getByText("Continue"));
    await waitFor(() => expect(onSaved).toHaveBeenCalled());
    const sent = mocked.updateTenantModules.mock.calls[0][0] as string[];
    expect(sent).toEqual(expect.arrayContaining(["attendance", "scheduling", "incidents"]));
    expect(sent).not.toContain("finance");
  });
});

describe("wizard resume", () => {
  it("resumes at the modules step after industry", () => {
    expect(resumeWizardStep(baseStatus({ steps: { industry: true }, next_step: "modules" }))).toBe("modules");
  });

  it("falls through legacy next_step keys to the first unfinished step", () => {
    expect(resumeWizardStep(baseStatus({ steps: { industry: true, modules: true }, next_step: "google_calendar" }))).toBe("staff_csv");
  });

  it("lands on done when every step is complete", () => {
    const steps = { industry: true, modules: true, staff_csv: true, widgets: true, category_owners: true };
    expect(resumeWizardStep(baseStatus({ steps, next_step: null }))).toBe("done");
  });
});
