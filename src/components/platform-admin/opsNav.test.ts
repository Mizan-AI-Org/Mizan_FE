import fs from "fs";
import { describe, expect, it } from "vitest";
import { homeOf, locate, SIDES, SIDE_IDS } from "@/components/platform-admin/opsNav";

const app = fs.readFileSync("src/App.tsx", "utf8");
const block = app.slice(app.indexOf('path="/admin"'), app.indexOf("Admin/Manager Routes for Dashboard"));
const routes = [...block.matchAll(/path="([^"/][^"]*)"/g)].filter((m) => m[1] !== "*").map((m) => `/admin/${m[1]}`).concat("/admin");
const pages = SIDE_IDS.flatMap((side) => SIDES[side].sections.flatMap((section) => section.pages.map((p) => ({ side, section, p }))));

describe("the admin's menu", () => {
  it("has every list page exactly once, and no page that does not exist", () => {
    expect(pages.map((x) => x.p.to).sort()).toEqual(routes.filter((r) => !r.includes(":")).sort());
    expect(new Set(pages.map((x) => x.p.to)).size).toBe(pages.length);
  });
  it("lights the right side, section and tab for every address", () => {
    for (const { side, section, p } of pages) {
      expect(locate(p.to)).toEqual({ side, section, page: p });
      if (!p.to.match(/^\/admin(\/technology)?$/)) expect(locate(`${p.to}/some-id`).page).toBe(p);
    }
  });
  it("puts a detail page under its list", () => {
    for (const r of routes.filter((r) => r.includes(":"))) expect(locate(r.replace(/:\w+/, "7")).page.to).toBe(r.replace(/\/:\w+$/, ""));
  });
  it("says what each page is for, and has a page for addresses that do not exist", () => {
    for (const { p } of pages) expect(p.about.length, p.to).toBeGreaterThan(20);
    expect(block).toContain('path="*"');
  });
  it("is short", () => {
    expect(SIDE_IDS.map((s) => SIDES[s].sections.length)).toEqual([4, 5]);
    expect([homeOf("business"), homeOf("technology")]).toEqual(["/admin", "/admin/technology"]);
  });
});
