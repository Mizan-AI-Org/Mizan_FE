/**
 * Opens every Platform Admin page on a computer and on a phone, against a LOCAL server only. Fails on a crash, a failed
 * API call, a console error, or a page that scrolls sideways.
 * Usage: OPS_EMAIL=… OPS_PASSWORD=… [FE=http://127.0.0.1:8080] [SHOTS=folder] node scripts/e2e_admin_ui_smoke.mjs
 */
import fs from "fs";
import path from "path";

// PLAYWRIGHT: path to playwright-core when it is not installed here. CHANNEL=chrome uses the installed Chrome.
const playwright = await import(process.env.PLAYWRIGHT || "playwright");
const chromium = playwright.chromium ?? playwright.default.chromium;
const FE = process.env.FE || "http://127.0.0.1:8080";
const { OPS_EMAIL, OPS_PASSWORD, SHOTS, ONLY } = process.env; // ONLY=today,messages opens just those pages
if (!["127.0.0.1", "localhost"].includes(new URL(FE).hostname)) throw new Error("This script only runs against a local server.");
if (!OPS_EMAIL || !OPS_PASSWORD) throw new Error("Set OPS_EMAIL and OPS_PASSWORD to a local operator account.");
if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });

const PAGES = [
  ["today", "/admin", "Today"], ["revenue", "/admin/revenue", "Revenue"], ["billing", "/admin/billing", "Billing"],
  ["tenants", "/admin/tenants", "Tenants"], ["agencies", "/admin/agencies", "Agencies"], ["users", "/admin/users", "Users"],
  ["messages", "/admin/messages", "WhatsApp messages"], ["messages-failed", "/admin/messages?status=failed", "WhatsApp messages"],
  ["conversations", "/admin/agent/conversations", "Conversations"], ["briefings", "/admin/briefings", "briefing"],
  ["whatsapp", "/admin/whatsapp", "WhatsApp"], ["performance", "/admin/agent/quality", "Miya's performance"],
  ["miya-errors", "/admin/agent/errors", "Miya's errors"], ["turns", "/admin/agent/turns", "turns"], ["cost", "/admin/agent/cost", "AI cost"],
  ["health", "/admin/health", "Health"], ["alerts", "/admin/alerts", "Alerts"], ["jobs", "/admin/jobs", "Background jobs"],
  ["errors", "/admin/errors", "Server errors"], ["activity", "/admin/audit", "Admin activity"], ["operators", "/admin/operators", "Operators"],
];
const SIZES = { desktop: { width: 1440, height: 900 }, phone: { width: 390, height: 844 } };

const browser = await chromium.launch({ channel: process.env.CHANNEL || undefined });
const login = await browser.newContext();
const first = await login.newPage();
await first.goto(`${FE}/admin`);
await first.locator('input[type="email"]').first().fill(OPS_EMAIL);
await first.locator('input[type="password"]').first().fill(OPS_PASSWORD);
await first.getByRole("button", { name: /sign in/i }).click();
await first.getByRole("heading", { name: "Today", exact: true }).waitFor({ timeout: 15000 });
const tenant = await first.locator('a[href^="/admin/tenants/"]').first().getAttribute("href").catch(() => null);
if (tenant) PAGES.push(["tenant", tenant, "How this customer is doing"]);
const storageState = await login.storageState();

const problems = [];
await Promise.all(Object.entries(SIZES).map(async ([size, viewport]) => {
  const context = await browser.newContext({ storageState, viewport });
  for (const [name, url, heading] of PAGES.filter(([name]) => !ONLY || ONLY.split(",").includes(name))) {
    const page = await context.newPage();
    const bad = (what) => problems.push(`${size} ${url}: ${what}`);
    page.on("pageerror", (e) => bad(`crash: ${e.message}`));
    page.on("console", (m) => m.type() === "error" && !/favicon|net::ERR_ABORTED/.test(m.text()) && bad(`console: ${m.text().slice(0, 200)}`));
    page.on("response", (r) => r.url().includes("/api/") && r.status() >= 400 && bad(`${r.status()} from ${new URL(r.url()).pathname}`));
    const started = Date.now();
    await page.goto(FE + url);
    await page.getByRole("heading", { name: new RegExp(heading, "i") }).first().waitFor({ timeout: 12000 }).catch(() => bad(`no heading "${heading}"`));
    const ms = Date.now() - started;
    await page.waitForLoadState("networkidle").catch(() => {});
    const wide = await page.evaluate(() => {
      const main = document.querySelector("main");
      return main ? main.scrollWidth - main.clientWidth : 0;
    });
    if (wide > 1) bad(`scrolls sideways by ${wide}px`);
    if (SHOTS) {
      const height = await page.evaluate(() => (document.querySelector("main > div:last-child")?.scrollHeight ?? 800) + 80);
      await page.setViewportSize({ width: viewport.width, height: Math.min(Math.max(height, viewport.height), 9000) });
      await page.waitForTimeout(250);
      await page.screenshot({ path: path.join(SHOTS, `${size}-${name}.png`) });
    }
    console.log(`${size.padEnd(8)}${name.padEnd(17)}${ms} ms`);
    await page.close();
  }
}));
console.log(problems.length ? `\n${problems.length} problems\n${problems.join("\n")}` : "\nEvery page is fine.");
await Promise.race([browser.close(), new Promise((done) => setTimeout(done, 5000))]);
process.exit(problems.length ? 1 : 0);
