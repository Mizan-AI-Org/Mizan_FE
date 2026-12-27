/**
 * Opens every Platform Admin page on a computer and on a phone, in light and dark, against a LOCAL server only. Fails on
 * a crash, a failed API call, a console error, a page that scrolls sideways, the wrong side or tab lit, menu text that is
 * hard to read, or an email or phone number in a list of people.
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

// name, address, heading, side, lit tab ("" = the section has one page), may show contact details
const PAGES = [
  ["today", "/admin", "need|Nothing", "Business", ""], ["revenue", "/admin/revenue", "Money", "Business", "Overview"],
  ["billing", "/admin/billing", "Prices and invoices", "Business", "Prices and invoices"], ["tenants", "/admin/tenants", "Businesses", "Business", "Businesses"],
  ["agencies", "/admin/agencies", "Agencies", "Business", "Agencies"], ["users", "/admin/users", "People", "Business", "People"],
  ["messages", "/admin/messages", "WhatsApp messages", "Business", "WhatsApp messages"],
  ["messages-failed", "/admin/messages?status=failed", "WhatsApp messages", "Business", "WhatsApp messages"],
  ["conversations", "/admin/agent/conversations", "Chats with Miya", "Business", "Chats with Miya"],
  ["briefings", "/admin/briefings", "Briefings", "Business", "Briefings"],
  ["technology", "/admin/technology", "need|working|failed|Not checked", "Technology", ""],
  ["health", "/admin/health", "Health", "Technology", "Health"], ["alerts", "/admin/alerts", "Alerts", "Technology", "Alerts"],
  ["jobs", "/admin/jobs", "Background jobs", "Technology", "Background jobs"], ["errors", "/admin/errors", "Server errors", "Technology", "Server errors"],
  ["performance", "/admin/agent/quality", "Miya's performance", "Technology", "Performance"],
  ["miya-errors", "/admin/agent/errors", "Miya's errors", "Technology", "Errors"], ["turns", "/admin/agent/turns", "Answers", "Technology", "Answers"],
  ["cost", "/admin/agent/cost", "AI cost", "Technology", "AI cost"], ["whatsapp", "/admin/whatsapp", "WhatsApp setup", "Technology", "", true],
  ["activity", "/admin/audit", "Admin activity", "Technology", "Admin activity", true],
  ["operators", "/admin/operators", "Operators", "Technology", "Operators", true],
];
const SIZES = { desktop: { width: 1440, height: 900 }, phone: { width: 390, height: 844 } };

const browser = await chromium.launch({ channel: process.env.CHANNEL || undefined });
const login = await browser.newContext();
const first = await login.newPage();
await first.goto(`${FE}/admin`);
await first.locator('input[type="email"]').first().fill(OPS_EMAIL);
await first.locator('input[type="password"]').first().fill(OPS_PASSWORD);
await first.getByRole("button", { name: /sign in/i }).click();
await first.getByRole("navigation", { name: "Side of the admin" }).waitFor({ timeout: 15000 });
await first.goto(`${FE}/admin/users`);
const linkTo = async (prefix, nth = 0) => first.locator(`main a[href^="${prefix}/"]`).nth(nth).getAttribute("href", { timeout: 12000 }).catch(() => null);
// The newest person is the operator signed in here, whose page is under Operators: open the next one.
const details = [["tenant", await linkTo("/admin/tenants"), "How this customer is doing", "Business", "Businesses", true], ["person", await linkTo("/admin/users", 1), "What this person did", "Business", "People", true]];
await first.goto(`${FE}/admin/agent/conversations`);
details.push(["chat", await linkTo("/admin/agent/conversations"), "Chat with", "Business", "Chats with Miya"]);
await first.goto(`${FE}/admin/agent/turns`);
details.push(["answer", await linkTo("/admin/agent/turns"), "One answer", "Technology", "Answers"]);
for (const d of details) {
  if (d[1]) PAGES.push(d);
  else console.log(`no ${d[0]} page to open`);
}
const storageState = await login.storageState();

/** Contrast of the switch, menu, tabs and heading against what is really painted behind them. */
const unreadable = () => {
  const rgb = (c) => { const x = document.createElement("canvas").getContext("2d"); x.fillStyle = c; x.fillRect(0, 0, 1, 1); return [...x.getImageData(0, 0, 1, 1).data]; };
  const light = (c) => { const [r, g, b] = c.map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
  const thumb = document.querySelector(".ops-thumb");
  const behind = (el) => {
    const layers = [];
    if (el.closest('[aria-current="true"]') && thumb) layers.push(rgb(getComputedStyle(thumb).backgroundColor));
    for (let n = el; n; n = n.parentElement) layers.push(rgb(getComputedStyle(n).backgroundColor));
    layers.push(document.documentElement.classList.contains("dark") ? [2, 6, 23, 255] : [255, 255, 255, 255]);
    let out = [255, 255, 255];
    for (const [r, g, b, a] of layers.reverse()) { const k = a / 255; out = [r, g, b].map((v, i) => v * k + out[i] * (1 - k)); }
    return out;
  };
  return [...document.querySelectorAll("#ops-menu a span, #ops-menu a, main > div nav a, main h2, main button:enabled")]
    .filter((el) => el.offsetParent && el.textContent.trim() && [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim()))
    .map((el) => { const [a, b] = [light(rgb(getComputedStyle(el).color).slice(0, 3)), light(behind(el))].sort((x, y) => y - x); return [(a + 0.05) / (b + 0.05), el.textContent.trim().slice(0, 30)]; })
    .filter(([ratio]) => ratio < 4.5).map(([ratio, text]) => `"${text}" ${ratio.toFixed(1)}`);
};

const problems = [];
const runs = Object.entries(SIZES).flatMap(([size, viewport]) => ["light", "dark"].map((theme) => [`${size}-${theme}`, viewport, theme]));
await Promise.all(runs.map(async ([size, viewport, theme]) => {
  const context = await browser.newContext({ storageState, viewport, colorScheme: theme, reducedMotion: "reduce" });
  await context.addInitScript((t) => localStorage.setItem("theme", t), theme);
  for (const [name, url, heading, side, tab, contact] of PAGES.filter(([name]) => !ONLY || ONLY.split(",").includes(name))) {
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
    if (viewport.width < 1024) await page.getByRole("button", { name: "Open menu" }).click();
    const lit = await page.evaluate(() => ({
      side: document.querySelector('[aria-label="Side of the admin"] [aria-current]')?.firstElementChild?.textContent ?? "",
      tab: document.querySelector('main nav [aria-current="page"]')?.textContent ?? "", dark: document.documentElement.classList.contains("dark"),
    }));
    if (lit.side !== side || lit.tab !== tab) bad(`lights "${lit.side}" / "${lit.tab}", not "${side}" / "${tab}"`);
    if (lit.dark !== (theme === "dark")) bad(`is not in ${theme} mode`);
    for (const text of await page.evaluate(unreadable)) bad(`hard to read: ${text}`);
    if (viewport.width < 1024) {
      if (SHOTS && name === "today") await page.screenshot({ path: path.join(SHOTS, `${size}-menu.png`) });
      await page.keyboard.press("Escape");
      if (await page.locator("#ops-menu").isVisible()) bad("Escape does not close the menu");
    }
    if (!contact) {
      const found = await page.evaluate(() => document.querySelector("main").innerText.match(/[\w.+-]+@[\w-]+\.\w+|\+?\d{10,}/)?.[0]);
      if (found) bad(`shows a contact detail: ${found}`);
    }
    if (SHOTS) {
      const height = await page.evaluate(() => (document.querySelector("main > div:last-child")?.scrollHeight ?? 800) + 80);
      await page.setViewportSize({ width: viewport.width, height: Math.min(Math.max(height, viewport.height), 9000) });
      await page.waitForTimeout(250);
      await page.screenshot({ path: path.join(SHOTS, `${size}-${name}.png`) });
    }
    console.log(`${size.padEnd(15)}${name.padEnd(17)}${ms} ms`);
    await page.close();
  }
}));
// The keyboard alone can change side, section and tab. On its own, because open pages compete for the focus.
if (!ONLY || ONLY.includes("keyboard")) {
  const page = await (await browser.newContext({ storageState, viewport: SIZES.desktop })).newPage();
  await page.goto(`${FE}/admin`);
  const press = async (name) => {
    for (let i = 0; i < 40; i++) {
      await page.keyboard.press("Tab");
      if (await page.evaluate((n) => document.activeElement?.tagName === "A" && document.activeElement.textContent.startsWith(n), name)) {
        if (await page.evaluate(() => getComputedStyle(document.activeElement).outlineStyle === "none")) problems.push(`keyboard: "${name}" shows no focus ring`);
        return page.keyboard.press("Enter");
      }
    }
    problems.push(`keyboard: cannot reach "${name}" from ${page.url()}, focus is on "${await page.evaluate(() => document.activeElement?.textContent?.slice(0, 40))}"`);
  };
  await page.getByRole("navigation", { name: "Side of the admin" }).waitFor();
  for (const [name, url] of [["Technology", "/admin/technology"], ["System", "/admin/health"], ["Alerts", "/admin/alerts"]]) {
    await press(name);
    await page.waitForURL(`${FE}${url}`, { timeout: 5000 }).catch(() => problems.push(`keyboard: "${name}" did not open ${url}`));
  }
}
console.log(problems.length ? `\n${problems.length} problems\n${problems.join("\n")}` : "\nEvery page is fine.");
await Promise.race([browser.close(), new Promise((done) => setTimeout(done, 5000))]);
process.exit(problems.length ? 1 : 0);
