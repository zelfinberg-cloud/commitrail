// Records the README/Release demo video. Usage: start the app on :3102 with a fresh DB, then node record-demo.mjs
import { chromium } from "@playwright/test";
import { mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

const base = process.env.DEMO_URL ?? "http://localhost:3102";
const dir = resolve(import.meta.dirname, "../../artifacts/.rec");
mkdirSync(dir, { recursive: true });
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, recordVideo: { dir, size: { width: 1280, height: 720 } } });
const page = await ctx.newPage();
const t0 = Date.now();
const wait = (ms) => page.waitForTimeout(ms);
const scrollTo = (sel, offset = 90) => page.evaluate(async ([s, off]) => {
  const el = document.querySelector(s); const target = window.scrollY + el.getBoundingClientRect().top - off; const start = window.scrollY; const t = performance.now();
  await new Promise((res) => { const step = (n) => { const p = Math.min(1, (n - t) / 900); const e = p < .5 ? 2*p*p : 1 - Math.pow(-2*p+2,2)/2; window.scrollTo(0, start + (target - start) * e); p < 1 ? requestAnimationFrame(step) : res(); }; requestAnimationFrame(step); });
}, [sel, offset]);
const type = (id, text) => page.getByTestId(id).pressSequentially(text, { delay: 28 });
const log = {};

await page.goto(base + "/", { waitUntil: "networkidle" });
await wait(300); log.contentStart = (Date.now() - t0) / 1000;
await wait(3200);
await scrollTo('[data-testid="live-verifier"]', 140); await wait(1200);
await page.getByTestId("tamper-button").click(); await wait(2600);
log.tampered = await page.locator('[data-testid="live-verifier"] [data-testid="verify-report"]').getAttribute("data-status");
await page.getByTestId("reset-button").click(); await wait(1600);

await page.goto(base + "/dashboard", { waitUntil: "networkidle" }); await wait(2600);
await page.getByTestId("new-change-order").click(); await page.getByTestId("co-title").waitFor(); await wait(500);
await type("co-title", "Loyalty points on checkout");
await type("co-summary", "Requested in Thursday's call.");
await type("line-desc-0", "Points engine integration");
await page.getByTestId("line-unit-0").fill(""); await type("line-unit-0", "1800");
await page.getByTestId("delta-days").fill(""); await type("delta-days", "3"); await wait(1200);
await page.getByTestId("create-co").click();
await page.getByTestId("created-panel").waitFor(); await wait(2000);
await page.getByTestId("open-client-view").click();
await page.getByTestId("portal-document").waitFor(); await wait(2600);
await scrollTo('[data-testid="decision-form"]'); await wait(600);
await page.getByTestId("signer-name").fill("Maya Chen"); await wait(400);
await page.getByTestId("signer-email").fill("maya@atlascoffee.example"); await wait(300);
await page.getByTestId("consent-checkbox").check(); await wait(400);
await page.getByTestId("typed-name").pressSequentially("Maya Chen", { delay: 70 }); await wait(500);
await page.getByTestId("submit-decision").click();
await page.getByTestId("decision-receipt").waitFor({ timeout: 8000 }).catch(async (e) => { console.log("ERR", await page.locator("[data-testid=decision-error]").allInnerTexts(), await page.locator("[data-testid=editor-error]").allInnerTexts(), page.url()); await page.screenshot({ path: "/tmp/cr-rec-fail.png" }); throw e; }); await wait(300);
await scrollTo('[data-testid="decision-receipt"]', 120); await wait(2800);
log.receipt = await page.getByTestId("receipt-number").innerText();

await page.goto(base + "/verify", { waitUntil: "networkidle" }); await wait(900);
await page.getByTestId("load-demo").click(); await wait(3000);
log.verify = await page.getByTestId("verify-report").getAttribute("data-status");
await page.goto(base + "/dashboard", { waitUntil: "networkidle" }); await wait(3000);
log.total = (Date.now() - t0) / 1000;
const vid = page.video();
await ctx.close(); await browser.close();
log.video = await vid.path();
writeFileSync(dir + "/log.json", JSON.stringify(log, null, 1));
console.log(JSON.stringify(log));
