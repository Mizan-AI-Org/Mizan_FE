import fs from "fs";
import { describe, expect, it } from "vitest";
import { ALL_PAGES, NAV_GROUPS, locate } from "@/components/platform-admin/opsNav";

const app = fs.readFileSync("src/App.tsx", "utf8");
const block = app.slice(app.indexOf('path="/admin"'), app.indexOf("Admin/Manager Routes for Dashboard"));
const routes = [...block.matchAll(/path="([^"/][^"]*)"/g)]
  .filter((m) => m[1] !== "*")
  .map((m) => `/admin/${m[1]}`)
  .concat("/admin");
const pages = ALL_PAGES();

describe("the admin menu", () => {
  it("lists every non-detail route from App", () => {
    const navPaths = pages.map((x) => x.page.to).sort();
    const appPaths = routes.filter((r) => !r.includes(":")).sort();
    const skip = new Set(["/admin/technology", "/admin/agent/conversations"]);
    for (const p of appPaths) {
      if (skip.has(p)) continue;
      expect(navPaths).toContain(p);
    }
  });
  it("locates detail pages under their list", () => {
    const details = routes.filter((r) => r.includes(":"));
    for (const r of details) {
      const parent = r.replace(/\/:\w+$/, "");
      const hit = locate(r.replace(/:\w+/, "7")).page.to;
      expect([parent, "/admin/agent/turns"]).toContain(hit);
    }
  });
  it("has grouped navigation", () => {
    expect(NAV_GROUPS.length).toBeGreaterThanOrEqual(6);
    for (const { page } of pages) expect(page.about.length).toBeGreaterThan(10);
  });
});