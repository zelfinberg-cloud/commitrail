import { documentSha256, type ChangeOrder, type Receipt } from "@crp-protocol/spec";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { config } from "../config";
import type { Repository } from "../repository";
import { sha256, sealSecret } from "../security/crypto";
import { ensureWitness } from "./keys";

interface SeedFile {
  organization: { id: string; name: string; slug: string; location: string; email: string };
  key_created_at: string;
  engagements: { key: string; id: string; title: string; baseline_reference: string; baseline_total_minor: number; currency: string; due_date: string; client: { name: string; organization: string; email: string } }[];
  change_orders: { engagement: string; number: string; status: string; file: string; share_token: string | null; receipt: string | null }[];
}

export const DEMO_ORG_ID = "c6803559-6da5-8133-a6cb-76f3166097e6";

/** Seeds the Northbeam Studio demo workspace from the deterministic fixtures in examples/agency-demo. */
export function seedDemo(repo: Repository) {
  const dir = config.demoDir;
  const load = <T>(p: string): T => JSON.parse(readFileSync(join(dir, p), "utf8")) as T;
  const seed = load<SeedFile>("seed.json");
  const key = load<{ key_id: string; public_key: string; private_key: string }>("keys/northbeam.demo.key");
  repo.transaction(() => {
    const o = seed.organization;
    repo.insertOrganization({ id: o.id, name: o.name, slug: o.slug, location: o.location, contact_email: o.email, plan: "studio", created_at: seed.key_created_at });
    repo.insertUser({ id: "c0ffee00-0000-4000-8000-000000000001", org_id: o.id, email: "priya@northbeam.example", name: "Priya Shah", role: "owner", created_at: seed.key_created_at });
    repo.insertSigningKey({ id: "c0ffee00-0000-4000-8000-000000000002", org_id: o.id, key_id: key.key_id, public_key: key.public_key, private_key_enc: sealSecret(key.private_key), status: "active", created_at: seed.key_created_at, revoked_at: null });
    ensureWitness(repo);
    for (const e of seed.engagements) {
      repo.insertEngagement({ id: e.id, org_id: o.id, title: e.title, client_name: e.client.name, client_organization: e.client.organization, client_email: e.client.email, baseline_reference: e.baseline_reference, baseline_total_minor: e.baseline_total_minor, currency: e.currency, due_date: e.due_date, created_at: seed.key_created_at });
    }
    let i = 0;
    for (const c of seed.change_orders) {
      const doc = load<ChangeOrder>(c.file);
      const receipt = c.receipt ? load<Receipt>(c.receipt) : null;
      const decidedAt = receipt?.decision.decided_at ?? null;
      repo.insertChangeOrder({
        id: doc.id, org_id: o.id, engagement_id: doc.engagement.id, number: doc.number, sequence: doc.sequence, status: c.status as "pending", title: doc.title, currency: doc.currency,
        delta_minor: doc.pricing.delta_minor, new_total_minor: doc.pricing.new_total_minor, delta_days: doc.timeline.delta_days, document_json: JSON.stringify(doc),
        document_sha256: documentSha256(doc), parent_sha256: doc.parent_sha256, issued_at: doc.issued_at, expires_at: doc.expires_at, decided_at: decidedAt, created_at: doc.issued_at
      });
      const opened = receipt ? decidedAt : null;
      repo.insertShareLink({
        id: receipt?.evidence.link_id ?? "c0ffee00-0000-4000-8000-1000000000" + String(++i).padStart(2, "0"), change_order_id: doc.id,
        token_sha256: sha256(c.share_token ?? "seed-retired-link:" + doc.number), created_at: doc.issued_at, expires_at: doc.expires_at,
        revoked_at: null, first_opened_at: opened, last_opened_at: opened, open_count: receipt ? 2 : 0
      });
      if (receipt) repo.insertReceipt({ id: receipt.id, org_id: o.id, change_order_id: doc.id, number: receipt.number, outcome: receipt.decision.outcome, document_json: JSON.stringify(receipt), document_sha256: documentSha256(receipt), created_at: receipt.issued_at });
    }
  });
}
