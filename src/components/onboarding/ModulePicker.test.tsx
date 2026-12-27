import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { LanguageContext } from "@/contexts/LanguageContext";
import { ModulePicker } from "./ModulePicker";

const t = (k: string, o?: unknown) => (o && typeof o === "object" ? `${k} ${JSON.stringify(o)}` : k);
const show = (chargingOn?: boolean) => render(
  <LanguageContext.Provider value={{ language: "en", setLanguage: () => {}, t, isRTL: false, isChanging: false } as never}>
    <ModulePicker value={["finance"]} onChange={() => {}} recommended={[]} prices={{ finance: 290 }} totalNote="14 days free"
      pricing={{ chargingOn, currency: "MAD", platformMonthly: 490, yearlyMonths: 10 }} />
  </LanguageContext.Provider>,
).container.textContent;

describe("ModulePicker", () => {
  it("shows prices only while charging is on", () => {
    expect(show(true)).toMatch(/780 MAD.*14 days free/);
    for (const off of [false, undefined]) expect(show(off)).not.toMatch(/MAD|days free|month/);
  });
});
