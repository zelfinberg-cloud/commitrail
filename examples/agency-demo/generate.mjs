// Regenerates the deterministic CommitRail demo world: keys (intentionally public), signed change
// orders, signed receipts and seed.json used by the web app. Run: pnpm build && pnpm demo:generate
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import * as crp from "../../packages/crp-spec/dist/index.js";

const here = dirname(fileURLToPath(import.meta.url));
const out = (p, v) => { mkdirSync(dirname(join(here, p)), { recursive: true }); writeFileSync(join(here, p), JSON.stringify(v, null, 2) + "\n"); };
const seed = (label) => Uint8Array.from(Buffer.from(crp.sha256Hex("commitrail-demo-key:" + label), "hex"));
const uuid = (s) => crp.deterministicUuid("commitrail-demo:" + s);
const KEY_CREATED = "2026-11-02T09:00:00Z";

const agencyKey = crp.signingKeyFromSeed(seed("northbeam"));
const witnessKey = crp.signingKeyFromSeed(seed("witness"));
const ORG = { id: uuid("org:northbeam"), name: "Northbeam Studio", slug: "northbeam", location: "London, UK", email: "studio@northbeam.example" };
const WITNESS = { id: uuid("org:witness"), name: "CommitRail Demo Witness" };
const NOTE = "DEMO KEY - intentionally public so anyone can reproduce the fixtures. Never use it for real commitments.";
out("keys/northbeam.demo.key", { key_id: agencyKey.key_id, public_key: agencyKey.publicKey, private_key: agencyKey.privateKey, note: NOTE });
out("keys/witness.demo.key", { key_id: witnessKey.key_id, public_key: witnessKey.publicKey, private_key: witnessKey.privateKey, note: NOTE });
out("keys/northbeam.crp-keys.json", crp.keyDocument(ORG.id, ORG.name, [{ key_id: agencyKey.key_id, public_key: agencyKey.publicKey, status: "active", created_at: KEY_CREATED }]));
out("keys/witness.crp-keys.json", crp.keyDocument(WITNESS.id, WITNESS.name, [{ key_id: witnessKey.key_id, public_key: witnessKey.publicKey, status: "active", created_at: KEY_CREATED }]));

const ENGAGEMENTS = [
  { key: "atlas", id: uuid("eng:atlas"), title: "Atlas Coffee Co. \u2014 Shopify Plus rebuild", baseline_reference: "SOW-2026-014", baseline_total_minor: 1_200_000, currency: "USD", due: "2027-01-22", client: { name: "Maya Chen", organization: "Atlas Coffee Co.", email: "maya.chen@atlascoffee.example" } },
  { key: "harbor", id: uuid("eng:harbor"), title: "Harbor & Pine \u2014 brand system refresh", baseline_reference: "PROP-0931", baseline_total_minor: 1_850_000, currency: "GBP", due: "2027-02-12", client: { name: "Oliver Hughes", organization: "Harbor & Pine Ltd", email: "oliver@harborandpine.example" } },
  { key: "koala", id: uuid("eng:koala"), title: "Koala Health \u2014 patient app MVP", baseline_reference: "MSA-77 / SOW-3", baseline_total_minor: 6_400_000, currency: "AUD", due: "2027-03-30", client: { name: "Sophie Nguyen", organization: "Koala Health Pty Ltd", email: "sophie.nguyen@koalahealth.example" } }
];
const TERMS = "Billed with the next milestone invoice. All other terms of the baseline agreement are unchanged.";
const PLAN = [
  { eng: "atlas", number: "CO-0001", title: "Analytics dashboard", summary: "Add a custom analytics dashboard combining GA4 and Shopify order events, requested in the 3 Dec workshop.", items: [{ kind: "add", description: "Analytics dashboard \u2014 design & build", quantity: 16, unit_amount_minor: 5000 }], delta_days: 3, issued: "2026-12-03T10:15:00Z", outcome: "approved", decided: "2026-12-03T16:42:11Z", receipt: "CR-000184" },
  { eng: "atlas", number: "CO-0002", title: "Loyalty programme integration", summary: "Integrate a points-based loyalty programme with customer accounts and checkout.", items: [{ kind: "add", description: "Loyalty platform integration", quantity: 24, unit_amount_minor: 7500 }, { kind: "add", description: "Account area: points & rewards UI", quantity: 8, unit_amount_minor: 7500 }], delta_days: 6, issued: "2026-12-06T09:00:00Z", outcome: "declined", decided: "2026-12-07T08:31:40Z", reason: "Not this quarter \u2014 let's revisit after launch.", receipt: "CR-000185" },
  { eng: "atlas", number: "CO-0003", title: "Subscription checkout & digital gift cards", summary: "Replace the static gift-card page with real digital gift cards and add a recurring coffee subscription at checkout.", items: [{ kind: "add", description: "Recurring subscription checkout", quantity: 18, unit_amount_minor: 7500 }, { kind: "add", description: "Digital gift cards", quantity: 6, unit_amount_minor: 7500 }, { kind: "remove", description: "Static gift-card landing page", quantity: 1, unit_amount_minor: 55000 }], delta_days: 4, issued: "2026-12-11T10:30:00Z", outcome: null, token: "demo_crp1_atlas_co0003_Vx7Qm2kR9tLw4Zp8" },
  { eng: "harbor", number: "CO-0004", title: "Packaging system extension", summary: "Extend the identity to three new retail packaging formats.", items: [{ kind: "add", description: "Packaging templates (3 formats)", quantity: 3, unit_amount_minor: 75000 }], delta_days: 5, issued: "2026-12-02T11:00:00Z", outcome: "approved", decided: "2026-12-02T15:05:09Z", receipt: "CR-000186" },
  { eng: "harbor", number: "CO-0005", title: "Motion identity kit", summary: "Animated logo, transitions and social templates for the launch campaign.", items: [{ kind: "add", description: "Motion identity system", quantity: 1, unit_amount_minor: 240000 }, { kind: "add", description: "Social motion templates (12)", quantity: 12, unit_amount_minor: 10000 }], delta_days: 7, issued: "2026-12-10T14:20:00Z", outcome: null, token: "demo_crp1_harbor_co0005_Nf3Hc8sJ1pXe6Wq2" },
  { eng: "koala", number: "CO-0006", title: "Drop tablet-specific layouts", summary: "Client chose to ship phone layouts only for the MVP; tablet layouts move to phase two.", items: [{ kind: "remove", description: "Android & iPad tablet layouts", quantity: 1, unit_amount_minor: 320000 }], delta_days: -4, issued: "2026-11-27T02:00:00Z", outcome: "approved", decided: "2026-11-27T05:12:47Z", receipt: "CR-000183" },
  { eng: "koala", number: "CO-0007", title: "Clinician audit trail", summary: "Immutable audit trail of clinician record access to support the Privacy Act review.", items: [{ kind: "add", description: "Audit trail service & admin views", quantity: 36, unit_amount_minor: 15000 }], delta_days: 8, issued: "2026-12-12T00:30:00Z", outcome: null, token: "demo_crp1_koala_co0007_Ty5Lg9dB4mRu2Kc7" }
];
const EXPIRES = "2027-06-30T23:59:59Z";
const state = Object.fromEntries(ENGAGEMENTS.map((e) => [e.key, { parent: null, total: e.baseline_total_minor, due: e.due, seq: 0 }]));
const changeOrders = [];
const receipts = [];
for (const p of PLAN) {
  const e = ENGAGEMENTS.find((x) => x.key === p.eng);
  const s = state[p.eng];
  s.seq += 1;
  const draft = {
    id: uuid("co:" + p.number), number: p.number, sequence: s.seq,
    engagement: { id: e.id, title: e.title, baseline_reference: e.baseline_reference, baseline_sha256: null, baseline_total_minor: e.baseline_total_minor },
    parent_sha256: s.parent, originator: { org_id: ORG.id, name: ORG.name }, counterparty: e.client,
    title: p.title, summary: p.summary, currency: e.currency, line_items: p.items.map((li, i) => ({ ...li, id: uuid("line:" + p.number + ":" + i) })),
    previous_total_minor: s.total, previous_due_date: s.due, delta_days: p.delta_days, terms: TERMS, issued_at: p.issued, expires_at: EXPIRES
  };
  const co = crp.signChangeOrder(crp.buildChangeOrder(draft, agencyKey.publicKey), agencyKey.privateKey);
  const v = crp.verifyChangeOrder(co);
  if (!v.ok) throw new Error(p.number + " invalid: " + JSON.stringify(v.checks));
  out("change-orders/" + p.number + ".crp.json", co);
  const entry = { engagement: p.eng, number: p.number, status: p.outcome ?? "pending", file: "change-orders/" + p.number + ".crp.json", share_token: p.token ?? null, receipt: null };
  if (p.outcome) {
    const r = crp.signReceipt(crp.buildReceipt({
      id: uuid("receipt:" + p.receipt), number: p.receipt, changeOrder: co, outcome: p.outcome, decidedAt: p.decided, method: "share_link",
      signer: { name: e.client.name, email: e.client.email, title: null }, typedName: e.client.name, reason: p.reason ?? null,
      linkId: uuid("link:" + p.number), userAgent: "Mozilla/5.0 (Macintosh; Intel Mac OS X 14_6) AppleWebKit/605.1.15 Safari/605.1.15",
      witness: { name: WITNESS.name, publicKey: witnessKey.publicKey }, issuedAt: p.decided
    }), witnessKey.privateKey);
    const rv = crp.verifyReceipt(r);
    if (!rv.ok) throw new Error(p.receipt + " invalid: " + JSON.stringify(rv.checks));
    out("receipts/" + p.receipt + ".crp.json", r);
    entry.receipt = "receipts/" + p.receipt + ".crp.json";
    receipts.push(r);
    if (p.outcome === "approved") { s.parent = crp.documentSha256(co); s.total = co.pricing.new_total_minor; s.due = co.timeline.new_due_date; }
  }
  changeOrders.push(entry);
}
// Chain proof for Atlas Coffee (approved CO-0001 + declined CO-0002)
const chain = crp.verifyChain(receipts.filter((r) => r.change_order.engagement.id === ENGAGEMENTS[0].id));
if (!chain.ok) throw new Error("chain invalid");
out("drafts/change-order.draft.json", {
  id: uuid("co:CO-0101"), number: "CO-0101", sequence: 1,
  engagement: { id: uuid("eng:example"), title: "Example engagement \u2014 website build", baseline_reference: "SOW-0001", baseline_sha256: null, baseline_total_minor: 1_000_000 },
  parent_sha256: null, originator: { org_id: ORG.id, name: ORG.name }, counterparty: { name: "Alex Rivera", organization: "Example Client LLC", email: "alex@client.example" },
  title: "Add a blog with CMS", summary: "Blog index, article template and CMS editor training.", currency: "USD",
  line_items: [{ kind: "add", description: "Blog templates & CMS setup", quantity: 12, unit_amount_minor: 9000 }, { kind: "add", description: "Editor training session", quantity: 1, unit_amount_minor: 30000 }],
  previous_total_minor: 1_000_000, previous_due_date: "2027-02-01", delta_days: 5, terms: TERMS, issued_at: "2026-12-14T09:00:00Z", expires_at: "2027-06-30T23:59:59Z"
});
out("seed.json", { generated_by: "examples/agency-demo/generate.mjs", organization: ORG, witness: WITNESS, key_created_at: KEY_CREATED, engagements: ENGAGEMENTS.map(({ key, id, title, baseline_reference, baseline_total_minor, currency, due, client }) => ({ key, id, title, baseline_reference, baseline_total_minor, currency, due_date: due, client })), change_orders: changeOrders });
console.log("generated " + changeOrders.length + " change orders, " + receipts.length + " receipts");
