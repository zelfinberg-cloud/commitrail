import { readFileSync } from "node:fs";
import { join } from "node:path";
import { buildChangeOrder, buildReceipt, signChangeOrder, signReceipt, signingKeyFromSeed, deterministicUuid, sha256Hex, keyDocument, type ChangeOrder, type ChangeOrderDraft, type Receipt, type KeyDocument } from "../src/index.js";

export const DEMO = join(import.meta.dirname, "..", "..", "..", "examples", "agency-demo");
export const loadDemo = <T = unknown>(p: string): T => JSON.parse(readFileSync(join(DEMO, p), "utf8")) as T;

const seed = (s: string) => Uint8Array.from(Buffer.from(sha256Hex("test-seed:" + s), "hex"));
export const agency = signingKeyFromSeed(seed("agency"));
export const witness = signingKeyFromSeed(seed("witness"));
export const attacker = signingKeyFromSeed(seed("attacker"));
export const ORG_ID = deterministicUuid("org");
export const WITNESS_ORG = deterministicUuid("witness-org");

export function draft(over: Partial<ChangeOrderDraft> = {}): ChangeOrderDraft {
  return {
    id: deterministicUuid("co-1"), number: "CO-0042", sequence: 1,
    engagement: { id: deterministicUuid("eng"), title: "Website rebuild", baseline_reference: "SOW-1", baseline_sha256: null, baseline_total_minor: 1_200_000 },
    parent_sha256: null, originator: { org_id: ORG_ID, name: "Test Agency" },
    counterparty: { name: "Maya Chen", organization: "Atlas Coffee Co.", email: "Maya@Atlas.example" },
    title: "Analytics dashboard", summary: "Add a dashboard.", currency: "USD",
    line_items: [{ kind: "add", description: "Dashboard", quantity: 16, unit_amount_minor: 5000 }, { kind: "remove", description: "Static page", quantity: 1, unit_amount_minor: 10000 }],
    previous_total_minor: 1_200_000, previous_due_date: "2027-01-22", delta_days: 3, terms: "Net 14.",
    issued_at: "2026-12-03T10:00:00Z", expires_at: "2027-01-03T10:00:00Z", ...over
  };
}

export const signedCo = (over: Partial<ChangeOrderDraft> = {}, key = agency): ChangeOrder => signChangeOrder(buildChangeOrder(draft(over), key.publicKey), key.privateKey);

export function receiptFor(co: ChangeOrder, over: { outcome?: "approved" | "declined"; decidedAt?: string; typedName?: string; number?: string } = {}, wkey = witness): Receipt {
  return signReceipt(buildReceipt({
    id: deterministicUuid("r:" + co.number + ":" + (over.outcome ?? "approved")), number: over.number ?? "CR-000001", changeOrder: co, outcome: over.outcome ?? "approved",
    decidedAt: over.decidedAt ?? "2026-12-03T12:00:00Z", method: "share_link", signer: { name: "Maya Chen", email: "maya@atlas.example" },
    typedName: over.typedName ?? "maya chen", linkId: deterministicUuid("link"), userAgent: "test-agent", witness: { name: "Test Witness", publicKey: wkey.publicKey }, issuedAt: over.decidedAt ?? "2026-12-03T12:00:01Z"
  }), wkey.privateKey);
}

/** Re-signs an edited receipt with the witness key, so only the semantic check under test can fail. */
export const resignReceipt = (r: Receipt, wkey = witness): Receipt => signReceipt(r, wkey.privateKey);
export const resignCo = (c: ChangeOrder, key = agency): ChangeOrder => signChangeOrder(c, key.privateKey);

export const trusted = (): KeyDocument[] => [
  keyDocument(ORG_ID, "Test Agency", [{ key_id: agency.key_id, public_key: agency.publicKey, status: "active", created_at: "2026-01-01T00:00:00Z" }]),
  keyDocument(WITNESS_ORG, "Test Witness", [{ key_id: witness.key_id, public_key: witness.publicKey, status: "active", created_at: "2026-01-01T00:00:00Z" }])
];

export const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T;
export const failed = (r: { checks: { id: string; status: string }[] }) => r.checks.filter((c) => c.status === "fail").map((c) => c.id);
