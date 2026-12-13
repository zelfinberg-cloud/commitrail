import type { Page } from "@playwright/test";
import { expect, shot, test } from "./fixtures";

const T_ATLAS = "demo_crp1_atlas_co0003_Vx7Qm2kR9tLw4Zp8";
const T_HARBOR = "demo_crp1_harbor_co0005_Nf3Hc8sJ1pXe6Wq2";

async function expectLabelledControls(page: Page) {
  const unlabeled = await page.evaluate(() =>
    [...document.querySelectorAll("input:not([type=hidden]), select, textarea")]
      .filter((el) => !el.getAttribute("aria-label") && !el.getAttribute("aria-labelledby") && !(el.id && document.querySelector('label[for="' + el.id + '"]')) && !el.closest("label"))
      .map((el) => el.outerHTML.slice(0, 80))
  );
  expect(unlabeled).toEqual([]);
  await expect(page.locator("h1")).toHaveCount(1);
}

test.describe.configure({ mode: "serial" });

test("landing explains the product and tamper-checks a real receipt", async ({ page, guard }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Every change");
  await shot(page, "landing");
  const live = page.getByTestId("live-verifier");
  await live.evaluate((el) => el.scrollIntoView({ block: "center" }));
  await expect(live.getByTestId("verify-report")).toHaveAttribute("data-status", /^VALID/);
  await live.getByTestId("tamper-button").click();
  await expect(live.getByTestId("verify-report")).toHaveAttribute("data-status", "INVALID");
  await shot(page, "landing-tamper");
  await live.getByTestId("reset-button").click();
  await expect(live.getByTestId("verify-report")).toHaveAttribute("data-status", /^VALID/);
  await expect(page.getByTestId("pricing")).toContainText("$149");
  await expectLabelledControls(page);
  expect(guard.problems).toEqual([]);
});

test("dashboard shows the seeded engagements and change orders", async ({ page, guard }) => {
  await page.goto("/dashboard");
  await expect(page.getByTestId("co-table").locator("tbody tr")).toHaveCount(7);
  await expect(page.getByTestId("co-row-CO-0001")).toContainText("CR-000184");
  await expect(page.getByTestId("co-row-CO-0003").locator("[data-status]")).toHaveAttribute("data-status", "pending");
  await expect(page.getByTestId("engagements")).toContainText("Atlas Coffee");
  await shot(page, "dashboard");
  await expectLabelledControls(page);
  expect(guard.problems).toEqual([]);
});

test("agency creates a change order, client approves with zero login, receipt verifies", async ({ page, guard }) => {
  await page.goto("/dashboard");
  await page.getByTestId("new-change-order").click();
  await expect(page).toHaveURL(/\/dashboard\/new$/);
  await page.getByTestId("co-title").fill("Loyalty points on checkout");
  await page.getByTestId("co-summary").fill("Requested in Thursday's call: reward repeat buyers.");
  await page.getByTestId("line-desc-0").fill("Points engine integration");
  await page.getByTestId("line-qty-0").fill("1");
  await page.getByTestId("line-unit-0").fill("1800");
  await page.getByTestId("add-line").click();
  await page.getByTestId("line-kind-1").selectOption("remove");
  await page.getByTestId("line-desc-1").fill("Newsletter popup");
  await page.getByTestId("line-unit-1").fill("350");
  await page.getByTestId("delta-days").fill("3");
  await expect(page.getByTestId("preview-delta")).toHaveText("+$1,450.00");
  await expect(page.getByTestId("preview-total")).toHaveText("$14,250.00");
  await expectLabelledControls(page);
  await shot(page, "editor");
  await page.getByTestId("create-co").click();
  await expect(page.getByTestId("created-panel")).toBeVisible();
  await expect(page.getByTestId("share-url")).toHaveText(/\/a\/[A-Za-z0-9_-]{43}$/);
  await page.getByTestId("open-client-view").click();

  await expect(page.getByTestId("portal-document")).toContainText("Loyalty points on checkout");
  await expect(page.getByTestId("verified-by")).toContainText("Verified by CommitRail");
  await shot(page, "client-portal");
  await page.getByTestId("signer-name").fill("Maya Chen");
  await page.getByTestId("signer-email").fill("maya.chen@atlascoffee.example");
  await page.getByTestId("consent-checkbox").check();
  await expect(page.getByTestId("consent-text")).toContainText("Maya Chen");
  await page.getByTestId("typed-name").fill("maya chen");
  await expectLabelledControls(page);
  await page.getByTestId("submit-decision").click();
  await expect(page.getByTestId("decision-outcome")).toContainText("Approved");
  await expect(page.getByTestId("receipt-number")).toHaveText("CR-000187");
  await shot(page, "client-receipt");

  await page.goto("/dashboard");
  const row = page.getByTestId("co-row-CO-0008");
  await expect(row.locator("[data-status]")).toHaveAttribute("data-status", "approved");
  await expect(page.getByTestId("co-row-CO-0003").locator("[data-status]")).toHaveAttribute("data-status", "superseded");
  await row.getByRole("link").first().click();
  await expect(page.getByTestId("receipt-card")).toContainText("CR-000187");
  await shot(page, "change-order-detail");
  expect(guard.problems).toEqual([]);
});

test("stale links fail closed and declines are signed too", async ({ page, guard }) => {
  guard.allow(/\/decision$/);
  guard.allow(/Failed to load resource/);
  await page.goto("/a/" + T_ATLAS);
  await expect(page.getByTestId("portal-closed")).toContainText(/out of date|superseded/i);

  await page.goto("/a/" + T_HARBOR);
  await page.getByTestId("choose-declined").click();
  await page.getByTestId("signer-name").fill("Oliver Hughes");
  await page.getByTestId("signer-email").fill("oliver@harborandpine.example");
  await page.getByTestId("decline-reason").fill("Budget is locked until Q2.");
  await page.getByTestId("consent-checkbox").check();
  await page.getByTestId("typed-name").fill("Oliver");
  await page.getByTestId("submit-decision").click();
  await expect(page.getByTestId("decision-error")).toContainText(/name/i);
  await page.getByTestId("typed-name").fill("Oliver Hughes");
  await page.getByTestId("submit-decision").click();
  await expect(page.getByTestId("decision-outcome")).toContainText("Declined");
  const dl = await page.request.get("/api/portal/" + T_HARBOR + "/receipt");
  expect((await dl.json()).decision.outcome).toBe("declined");
  await page.reload();
  await expect(page.getByTestId("decision-receipt")).toBeVisible();
});

test("public verifier checks receipts in the browser", async ({ page, guard }) => {
  await page.goto("/verify");
  await page.getByTestId("load-demo").click();
  await expect(page.getByTestId("verify-report")).toHaveAttribute("data-status", "VALID");
  await shot(page, "verify");
  const text = await page.locator("#receipt-input").inputValue();
  await page.locator("#receipt-input").fill(text.replace('"outcome": "approved"', '"outcome": "declined"'));
  await page.getByTestId("verify-button").click();
  await expect(page.getByTestId("verify-report")).toHaveAttribute("data-status", "INVALID");
  await expectLabelledControls(page);
  expect(guard.problems).toEqual([]);
});

test("settings shows keys, API tokens and an honest billing state", async ({ page, guard }) => {
  guard.allow(/\/api\/billing\/checkout/);
  guard.allow(/Failed to load resource/);
  await page.goto("/settings");
  await expect(page.getByTestId("signing-keys")).toContainText("ed25519:");
  await expect(page.getByTestId("billing-not-configured")).toBeVisible();
  await page.getByTestId("checkout-solo").click();
  await expect(page.getByTestId("billing-message")).toContainText(/not configured/i);
  await page.getByLabel("Token name").fill("Invoicing sync");
  await page.getByTestId("token-form").getByRole("button", { name: /create token/i }).click();
  await expect(page.getByTestId("token-secret")).toContainText("crp_live_");
  await page.evaluate(() => window.scrollTo(0, 0));
  await shot(page, "settings");
  await expectLabelledControls(page);
});

test("client portal works on a phone without horizontal scrolling", async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true });
  const page = await ctx.newPage();
  await page.goto("/a/demo_crp1_koala_co0007_Ty5Lg9dB4mRu2Kc7");
  await expect(page.getByTestId("decision-form")).toBeVisible();
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(0);
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: "../../artifacts/client-portal-mobile.png" });
  await ctx.close();
});

test("unknown links show a friendly dead end", async ({ page, guard }) => {
  guard.allow(/definitely-missing/);
  guard.allow(/Failed to load resource/);
  await page.goto("/a/not-a-real-token");
  await expect(page.getByTestId("portal-invalid")).toBeVisible();
  const res = await page.goto("/definitely-missing");
  expect(res?.status()).toBe(404);
});
