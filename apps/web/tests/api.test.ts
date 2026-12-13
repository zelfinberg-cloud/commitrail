import { createHmac } from "node:crypto";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { verifyChain, verifyReceipt, type KeyDocument, type Receipt } from "@crp-protocol/spec";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

const DEMO = resolve(process.cwd(), "../../examples/agency-demo");
const ORIGIN = "http://localhost:3100";
const SECRET = "pdl_ntfset_test_secret_0123456789";
const T_ATLAS = "demo_crp1_atlas_co0003_Vx7Qm2kR9tLw4Zp8";
const T_HARBOR = "demo_crp1_harbor_co0005_Nf3Hc8sJ1pXe6Wq2";
const T_KOALA = "demo_crp1_koala_co0007_Ty5Lg9dB4mRu2Kc7";
const dir = mkdtempSync(join(tmpdir(), "crp-web-"));
const seed = JSON.parse(readFileSync(join(DEMO, "seed.json"), "utf8"));
const ATLAS = seed.engagements[0].id as string;
const ORG = seed.organization.id as string;

type H = (req: Request, ctx: { params: Promise<Record<string, string>> }) => Promise<Response>;
async function call(h: unknown, method: string, path: string, opts: { body?: unknown; raw?: string; headers?: Record<string, string>; params?: Record<string, string>; sameOrigin?: boolean } = {}) {
  const headers: Record<string, string> = { host: "localhost:3100", "user-agent": "vitest", ...(opts.sameOrigin === false ? {} : { origin: ORIGIN }), ...opts.headers };
  let body: string | undefined;
  if (opts.raw !== undefined) body = opts.raw;
  else if (opts.body !== undefined) {
    body = JSON.stringify(opts.body);
    headers["content-type"] ??= "application/json";
  }
  const res = await (h as H)(new Request(ORIGIN + path, { method, headers, body }), { params: Promise.resolve(opts.params ?? {}) });
  const text = await res.text();
  let json: any = null;
  try { json = text ? JSON.parse(text) : null; } catch { json = text; }
  return { status: res.status, headers: res.headers, json };
}

let r: Record<string, any>;
let http: typeof import("../src/server/security/http");
const decide = (token: string, body: Record<string, unknown>) => call(r.decision.POST, "POST", "/api/portal/" + token + "/decision", { params: { token }, body: { consent: true, ...body } });
const newCo = (over: Record<string, unknown> = {}) => call(r.cos.POST, "POST", "/api/change-orders", { body: { engagement_id: ATLAS, title: "Wholesale price list page", summary: "Gated B2B page.", delta_days: 2, line_items: [{ kind: "add", description: "Wholesale page", quantity: 10, unit_amount_minor: 9000 }], ...over } });
const tokenOf = (url: string) => url.split("/a/")[1]!;
async function pinned(receipt: Receipt): Promise<KeyDocument[]> {
  const w = await call(r.wk.GET, "GET", "/.well-known/crp-keys.json");
  const o = await call(r.pub.GET, "GET", "/api/public/keys/" + ORG, { params: { orgId: ORG } });
  expect(receipt.change_order.originator.org_id).toBe(ORG);
  return [w.json, o.json];
}

beforeAll(async () => {
  process.env.DATABASE_URL = "file:" + join(dir, "test.db");
  process.env.COMMITRAIL_AUTH_MODE = "local";
  process.env.APP_URL = ORIGIN;
  delete process.env.PADDLE_API_KEY;
  delete process.env.PADDLE_WEBHOOK_SECRET;
  http = await import("../src/server/security/http");
  r = {
    health: await import("../src/app/api/health/route"),
    version: await import("../src/app/api/version/route"),
    wk: await import("../src/app/api/well-known/crp-keys/route"),
    pub: await import("../src/app/api/public/keys/[orgId]/route"),
    cos: await import("../src/app/api/change-orders/route"),
    co: await import("../src/app/api/change-orders/[id]/route"),
    link: await import("../src/app/api/change-orders/[id]/share-link/route"),
    withdraw: await import("../src/app/api/change-orders/[id]/withdraw/route"),
    coReceipt: await import("../src/app/api/change-orders/[id]/receipt/route"),
    engagements: await import("../src/app/api/engagements/route"),
    portal: await import("../src/app/api/portal/[token]/route"),
    decision: await import("../src/app/api/portal/[token]/decision/route"),
    portalReceipt: await import("../src/app/api/portal/[token]/receipt/route"),
    verify: await import("../src/app/api/receipts/verify/route"),
    keys: await import("../src/app/api/organizations/current/api-keys/route"),
    key: await import("../src/app/api/organizations/current/api-keys/[id]/route"),
    checkout: await import("../src/app/api/billing/checkout/route"),
    sub: await import("../src/app/api/billing/subscription/route"),
    webhook: await import("../src/app/api/webhooks/paddle/route")
  };
});
beforeEach(() => http.resetRateLimits());
afterAll(() => rmSync(dir, { recursive: true, force: true }));

describe("platform", () => {
  it("reports health and version", async () => {
    expect((await call(r.health.GET, "GET", "/api/health")).json.status).toBe("ok");
    expect((await call(r.version.GET, "GET", "/api/version")).json).toMatchObject({ protocol: "CRP-1.0" });
  });
  it("publishes witness and originator key documents", async () => {
    const w = await call(r.wk.GET, "GET", "/.well-known/crp-keys.json");
    expect(w.json).toEqual(JSON.parse(readFileSync(join(DEMO, "keys", "witness.crp-keys.json"), "utf8")));
    const o = await call(r.pub.GET, "GET", "/api/public/keys/" + ORG, { params: { orgId: ORG } });
    expect(o.json).toEqual(JSON.parse(readFileSync(join(DEMO, "keys", "northbeam.crp-keys.json"), "utf8")));
    expect((await call(r.pub.GET, "GET", "/api/public/keys/x", { params: { orgId: "x" } })).status).toBe(404);
  });
});

describe("change orders", () => {
  it("lists the seeded demo with derived statuses and engagement totals", async () => {
    const list = await call(r.cos.GET, "GET", "/api/change-orders");
    expect(list.json.data).toHaveLength(7);
    const by = Object.fromEntries(list.json.data.map((c: any) => [c.number, c.status]));
    expect(by).toMatchObject({ "CO-0001": "approved", "CO-0002": "declined", "CO-0003": "pending", "CO-0006": "approved" });
    const e = await call(r.engagements.GET, "GET", "/api/engagements");
    expect(e.json.data.find((x: any) => x.id === ATLAS)).toMatchObject({ current_total_minor: 1_280_000, current_due_date: "2027-01-25", approved_count: 1, pending_count: 1 });
  });
  it("creates a signed change order chained to the approved head", async () => {
    const res = await newCo();
    expect(res.status).toBe(201);
    const d = res.json.data;
    expect(d.number).toBe("CO-0008");
    expect(d.document.pricing).toEqual({ previous_total_minor: 1_280_000, delta_minor: 90_000, new_total_minor: 1_370_000 });
    expect(d.document.timeline).toEqual({ previous_due_date: "2027-01-25", delta_days: 2, new_due_date: "2027-01-27" });
    const co1 = JSON.parse(readFileSync(join(DEMO, "change-orders", "CO-0001.crp.json"), "utf8"));
    const { documentSha256 } = await import("@crp-protocol/spec");
    expect(d.parent_sha256).toBe(documentSha256(co1));
    expect(res.json.share_url).toMatch(/^http:\/\/localhost:3100\/a\/[A-Za-z0-9_-]{43}$/);
    const got = await call(r.co.GET, "GET", "/api/change-orders/" + d.id, { params: { id: d.id } });
    expect(got.json.data.link).toMatchObject({ active: true, opens: 0 });
  });
  it("validates input with field-level errors", async () => {
    const a = await newCo({ title: "" });
    expect(a.status).toBe(422);
    expect(a.json.error.details.field).toBe("title");
    const b = await newCo({ line_items: [{ kind: "remove", description: "x", quantity: 1, unit_amount_minor: -5 }] });
    expect(b.json.error.details.field).toBe("line_items.0.unit_amount_minor");
    const c = await newCo({ engagement_id: undefined, engagement: { title: "X", client_name: "A B", client_email: "bad", baseline_reference: "R", baseline_total_minor: 100, currency: "USD" } });
    expect(c.json.error.details.field).toBe("engagement.client_email");
    const d = await newCo({ line_items: [{ kind: "remove", description: "Everything", quantity: 1, unit_amount_minor: 9_999_999 }] });
    expect(d.status).toBe(422);
    expect(d.json.error.message).toMatch(/negative/);
  });
  it("rejects cross-site and non-JSON writes", async () => {
    const x = await call(r.cos.POST, "POST", "/api/change-orders", { body: {}, headers: { origin: "https://evil.example", "sec-fetch-site": "cross-site" } });
    expect(x.status).toBe(403);
    const y = await call(r.cos.POST, "POST", "/api/change-orders", { raw: "title=x", headers: { "content-type": "application/x-www-form-urlencoded" } });
    expect(y.status).toBe(415);
  });
  it("creates new engagements within plan limits", async () => {
    const eng = { title: "Bramble \u2014 app audit", client_name: "Ana Ruiz", client_organization: "Bramble GmbH", client_email: "ana@bramble.example", baseline_reference: "SOW-9", baseline_total_minor: 500_000, currency: "EUR", due_date: null };
    const ok = await newCo({ engagement_id: undefined, engagement: eng, delta_days: 0 });
    expect(ok.status).toBe(201);
    expect(ok.json.data.document.parent_sha256).toBeNull();
    expect(ok.json.data.document.timeline).toEqual({ previous_due_date: null, delta_days: 0, new_due_date: null });
    const days = await newCo({ engagement_id: ok.json.data.engagement_id, delta_days: 3 });
    expect(days.status).toBe(422);
    const repo = await (await import("../src/server/context")).getRepository();
    repo.setOrganizationPlan(ORG, "free");
    const limited = await newCo({ engagement_id: undefined, engagement: { ...eng, title: "Another" }, delta_days: 0 });
    expect(limited.status).toBe(402);
    repo.setOrganizationPlan(ORG, "studio");
  });
});

describe("zero-login portal", () => {
  it("resolves tokens without leaking whether they exist", async () => {
    const ok = await call(r.portal.GET, "GET", "/api/portal/" + T_ATLAS, { params: { token: T_ATLAS } });
    expect(ok.status).toBe(200);
    expect(ok.json).toMatchObject({ state: "open", organization: { name: "Northbeam Studio" } });
    expect(ok.headers.get("referrer-policy")).toBe("no-referrer");
    for (const t of ["nope", "x".repeat(43), "../../etc"]) expect((await call(r.portal.GET, "GET", "/api/portal/" + t, { params: { token: t } })).status).toBe(404);
  });
  it("requires consent and a matching typed signature", async () => {
    expect((await decide(T_HARBOR, { outcome: "approve", name: "Oliver Hughes", email: "oliver@harborandpine.example", typed_name: "Oliver" })).json.error.details.field).toBe("typed_name");
    expect((await decide(T_HARBOR, { outcome: "approve", name: "Oliver Hughes", email: "oliver@harborandpine.example", typed_name: "oliver hughes", consent: false })).json.error.details.field).toBe("consent");
    expect((await decide(T_HARBOR, { outcome: "maybe", name: "Oliver Hughes", email: "o@h.example", typed_name: "Oliver Hughes" })).json.error.details.field).toBe("outcome");
    expect((await decide(T_HARBOR, { outcome: "approve", name: "Oliver Hughes", email: "nope", typed_name: "Oliver Hughes" })).json.error.details.field).toBe("email");
  });
  it("records a decline as a verifiable receipt, exactly once", async () => {
    const res = await decide(T_HARBOR, { outcome: "decline", name: "Oliver Hughes", email: "Oliver@HarborAndPine.example", typed_name: "oliver hughes", reason: "Budget is locked until Q2." });
    expect(res.status).toBe(201);
    expect(res.json.receipt).toMatchObject({ number: "CR-000187", outcome: "declined" });
    const doc = res.json.document as Receipt;
    expect(doc.decision).toMatchObject({ method: "share_link", reason: "Budget is locked until Q2.", signer: { email: "oliver@harborandpine.example" } });
    expect(verifyReceipt(doc, { trustedKeys: await pinned(doc) }).status).toBe("VALID");
    const again = await decide(T_HARBOR, { outcome: "approve", name: "Oliver Hughes", email: "oliver@harborandpine.example", typed_name: "Oliver Hughes" });
    expect(again.status).toBe(409);
    expect(again.json.error.details.receipt_number).toBe("CR-000187");
    const dl = await call(r.portalReceipt.GET, "GET", "/api/portal/" + T_HARBOR + "/receipt", { params: { token: T_HARBOR } });
    expect(dl.headers.get("content-disposition")).toContain("CR-000187.crp.json");
    expect(dl.json.signature.value).toBe(doc.signature.value);
  });
  it("approves, advances the chain, and supersedes stale siblings", async () => {
    const created = await newCo({ title: "Gift wrapping option" });
    const token = tokenOf(created.json.share_url);
    const ok = await decide(token, { outcome: "approve", name: "Maya Chen", email: "maya.chen@atlascoffee.example", typed_name: "Maya Chen", title: "Head of Digital" });
    expect(ok.status).toBe(201);
    const receipt = ok.json.document as Receipt;
    expect(verifyReceipt(receipt, { trustedKeys: await pinned(receipt) }).status).toBe("VALID");
    const dash = await call(r.coReceipt.GET, "GET", "/api/change-orders/" + created.json.data.id + "/receipt", { params: { id: created.json.data.id } });
    expect(dash.json.number).toBe(ok.json.receipt.number);
    // CO-0003 was issued against the old head, so approving it now must fail closed.
    const stale = await decide(T_ATLAS, { outcome: "approve", name: "Maya Chen", email: "maya.chen@atlascoffee.example", typed_name: "Maya Chen" });
    expect(stale.status).toBe(409);
    expect(stale.json.error.code).toBe("STALE_CHANGE_ORDER");
    expect((await call(r.portal.GET, "GET", "/api/portal/" + T_ATLAS, { params: { token: T_ATLAS } })).json.state).toBe("superseded");
    const atlas = ["CR-000184", "CR-000185"].map((n) => JSON.parse(readFileSync(join(DEMO, "receipts", n + ".crp.json"), "utf8")));
    const chain = verifyChain([...atlas, receipt], { trustedKeys: await pinned(receipt) });
    expect(chain.ok).toBe(true);
    expect(chain.approved_total_minor).toBe(receipt.change_order.pricing.new_total_minor);
  });
  it("re-issuing a link revokes the previous one", async () => {
    const created = await newCo({ title: "Holiday banner" });
    const old = tokenOf(created.json.share_url);
    const fresh = await call(r.link.POST, "POST", "/x", { params: { id: created.json.data.id } });
    expect(fresh.status).toBe(201);
    expect((await call(r.portal.GET, "GET", "/x", { params: { token: old } })).status).toBe(404);
    expect((await call(r.portal.GET, "GET", "/x", { params: { token: tokenOf(fresh.json.share_url) } })).status).toBe(200);
  });
  it("withdrawn change orders cannot be decided", async () => {
    const list = (await call(r.cos.GET, "GET", "/api/change-orders")).json.data;
    const koala = list.find((c: any) => c.number === "CO-0007");
    expect((await call(r.withdraw.POST, "POST", "/x", { params: { id: koala.id } })).json.data.status).toBe("withdrawn");
    expect((await call(r.withdraw.POST, "POST", "/x", { params: { id: koala.id } })).status).toBe(409);
    expect((await call(r.link.POST, "POST", "/x", { params: { id: koala.id } })).status).toBe(409);
    expect((await decide(T_KOALA, { outcome: "approve", name: "Sophie Nguyen", email: "s@k.example", typed_name: "Sophie Nguyen" })).status).toBe(404);
  });
});

describe("public verification", () => {
  it("verifies receipts server-side with optional key pinning", async () => {
    const rec = JSON.parse(readFileSync(join(DEMO, "receipts", "CR-000184.crp.json"), "utf8"));
    expect((await call(r.verify.POST, "POST", "/api/receipts/verify?pin=true", { body: rec })).json.status).toBe("VALID");
    expect((await call(r.verify.POST, "POST", "/api/receipts/verify", { body: rec })).json.status).toBe("VALID_UNPINNED");
    rec.decision.outcome = "declined";
    const bad = await call(r.verify.POST, "POST", "/api/receipts/verify?pin=true", { body: rec });
    expect(bad.json.status).toBe("INVALID");
  });
});

describe("API tokens", () => {
  it("authenticates scoped Bearer tokens and honours revocation", async () => {
    const created = await call(r.keys.POST, "POST", "/x", { body: { name: "Invoicing sync", scopes: ["change_orders:read"] } });
    expect(created.status).toBe(201);
    const auth = { authorization: "Bearer " + created.json.token };
    expect((await call(r.cos.GET, "GET", "/x", { headers: auth, sameOrigin: false })).json.data.length).toBeGreaterThan(7);
    expect((await call(r.cos.POST, "POST", "/x", { headers: auth, sameOrigin: false, body: {} })).status).toBe(403);
    expect((await call(r.cos.GET, "GET", "/x", { headers: { authorization: "Bearer crp_live_" + "A".repeat(32) }, sameOrigin: false })).status).toBe(401);
    expect((await call(r.key.DELETE, "DELETE", "/x", { params: { id: created.json.data.id } })).json.revoked).toBe(true);
    expect((await call(r.cos.GET, "GET", "/x", { headers: auth, sameOrigin: false })).status).toBe(401);
    const list = await call(r.keys.GET, "GET", "/x");
    expect(JSON.stringify(list.json)).not.toContain(created.json.token);
  });
});

describe("billing", () => {
  it("returns 503 until Paddle is configured", async () => {
    const res = await call(r.checkout.POST, "POST", "/x", { body: { plan: "studio" } });
    expect(res.status).toBe(503);
    expect(res.json.error.code).toBe("BILLING_NOT_CONFIGURED");
    expect((await call(r.checkout.POST, "POST", "/x", { body: { plan: "gold" } })).status).toBe(422);
    expect((await call(r.sub.GET, "GET", "/x")).json).toMatchObject({ plan: "studio", billing_configured: false });
    expect((await call(r.webhook.POST, "POST", "/x", { raw: "{}" })).status).toBe(503);
  });
  it("verifies Paddle webhook signatures and reconciles plans idempotently", async () => {
    process.env.PADDLE_WEBHOOK_SECRET = SECRET;
    process.env.PADDLE_PRICE_AGENCY = "pri_agency_test";
    try {
      const event = (id: string, at: string, status = "active") => JSON.stringify({ event_id: id, event_type: "subscription.updated", occurred_at: at, data: { id: "sub_1", status, customer_id: "ctm_1", items: [{ price: { id: "pri_agency_test" } }], custom_data: { org_id: ORG } } });
      const sign = (body: string, ts = Math.floor(Date.now() / 1000)) => "ts=" + ts + ";h1=" + createHmac("sha256", SECRET).update(ts + ":" + body).digest("hex");
      const body = event("evt_1", "2026-12-14T10:00:00Z");
      expect((await call(r.webhook.POST, "POST", "/x", { raw: body, headers: { "paddle-signature": "ts=1;h1=00" } })).status).toBe(401);
      expect((await call(r.webhook.POST, "POST", "/x", { raw: body, headers: { "paddle-signature": sign(body, Math.floor(Date.now() / 1000) - 3600) } })).status).toBe(401);
      const ok = await call(r.webhook.POST, "POST", "/x", { raw: body, headers: { "paddle-signature": sign(body) } });
      expect(ok.json).toMatchObject({ received: true, duplicate: false, status: "processed" });
      expect((await call(r.sub.GET, "GET", "/x")).json.plan).toBe("agency");
      expect((await call(r.webhook.POST, "POST", "/x", { raw: body, headers: { "paddle-signature": sign(body) } })).json.duplicate).toBe(true);
      const stale = event("evt_0", "2026-12-14T09:00:00Z", "canceled");
      expect((await call(r.webhook.POST, "POST", "/x", { raw: stale, headers: { "paddle-signature": sign(stale) } })).json.status).toBe("ignored");
      const cancel = event("evt_2", "2026-12-14T11:00:00Z", "canceled");
      await call(r.webhook.POST, "POST", "/x", { raw: cancel, headers: { "paddle-signature": sign(cancel) } });
      expect((await call(r.sub.GET, "GET", "/x")).json.plan).toBe("free");
    } finally {
      delete process.env.PADDLE_WEBHOOK_SECRET;
      delete process.env.PADDLE_PRICE_AGENCY;
      (await (await import("../src/server/context")).getRepository()).setOrganizationPlan(ORG, "studio");
    }
  });
});
