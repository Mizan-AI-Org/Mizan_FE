import { describe, expect, it } from "vitest";

import {
  CORE_MODULES,
  ALL_MODULES,
  defaultEnabledModules,
  isLegacyFullModuleSelection,
  optionalOnly,
  resolveOnboardingModules,
} from "./modules";

describe("defaultEnabledModules", () => {
  it("always keeps core and is a subset of the catalog", () => {
    for (const sector of ["RESTAURANT", "RETAIL", "HEALTHCARE", "SERVICES", "OTHER", "unknown"]) {
      const keys = defaultEnabledModules(sector);
      expect(keys.slice(0, CORE_MODULES.length)).toEqual(CORE_MODULES);
      expect(keys.every((k) => ALL_MODULES.includes(k))).toBe(true);
    }
  });

  it("pre-checks essentials, not the paid extras", () => {
    const keys = defaultEnabledModules("RETAIL");
    expect(keys).toEqual(expect.arrayContaining(["attendance", "scheduling", "hr", "checklists", "incidents"]));
    expect(keys).not.toContain("finance");
    expect(defaultEnabledModules("nonsense")).toEqual(defaultEnabledModules("OTHER"));
  });
});

describe("isLegacyFullModuleSelection", () => {
  it("is true only when every optional module is on", () => {
    expect(isLegacyFullModuleSelection(ALL_MODULES)).toBe(true);
    expect(isLegacyFullModuleSelection(defaultEnabledModules("RETAIL"))).toBe(false);
    expect(isLegacyFullModuleSelection(CORE_MODULES)).toBe(false);
  });
});

describe("resolveOnboardingModules", () => {
  const defaults = optionalOnly(defaultEnabledModules("RETAIL"));
  const owned = ["operations", "team", "finance"] as never[];

  it("keeps what a tenant that chose modules already has", () => {
    expect(resolveOnboardingModules({ selected: owned, chosenAt: "2026-12-01", alreadyDone: false, defaults })).toBe(owned);
    expect(resolveOnboardingModules({ selected: ALL_MODULES, chosenAt: "2026-12-01", alreadyDone: false, defaults })).toBe(ALL_MODULES);
  });

  it("keeps the current modules once the step was done", () => {
    expect(resolveOnboardingModules({ selected: ALL_MODULES, chosenAt: null, alreadyDone: true, defaults })).toBe(ALL_MODULES);
  });

  it("uses the sector defaults only for a tenant that never chose", () => {
    expect(resolveOnboardingModules({ selected: ALL_MODULES, chosenAt: null, alreadyDone: false, defaults })).toBe(defaults);
    expect(resolveOnboardingModules({ selected: undefined, chosenAt: null, alreadyDone: false, defaults })).toBe(defaults);
  });

  it("shows a non-legacy selection even without the mark", () => {
    expect(resolveOnboardingModules({ selected: owned, chosenAt: null, alreadyDone: false, defaults })).toBe(owned);
  });
});
