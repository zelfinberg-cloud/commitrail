import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { Ajv2020 } from "ajv/dist/2020.js";
import addFormats from "ajv-formats";
import { describe, expect, it } from "vitest";
import { buildChangeOrder, documentSha256, sha256Canonical, sha256Hex, signChangeOrder, signingInput, verifyChain, verifyChangeOrder, verifyReceipt, withoutSignature, type ChangeOrder, type ChangeOrderDraft, type KeyDocument, type Receipt } from "../src/index.js";
import { clone, DEMO, loadDemo } from "./helpers.js";

const trustedKeys = [loadDemo<KeyDocument>("keys/northbeam.crp-keys.json"), loadDemo<KeyDocument>("keys/witness.crp-keys.json")];
const receipts = readdirSync(join(DEMO, "receipts")).map((f) => loadDemo<Receipt>("receipts/" + f));
const changeOrders = readdirSync(join(DEMO, "change-orders")).map((f) => loadDemo<ChangeOrder>("change-orders/" + f));
const schema = (n: string) => JSON.parse(readFileSync(join(import.meta.dirname, "..", "schemas", n), "utf8"));

describe("demo fixtures & conformance vectors", () => {
  it("every demo change order and receipt verifies against the pinned demo keys", () => {
    for (const co of changeOrders) expect(verifyChangeOrder(co, { trustedKeys }).status, co.number).toBe("VALID");
    for (const r of receipts) expect(verifyReceipt(r, { trustedKeys }).status, r.number).toBe("VALID");
  });
  it("demo engagements form valid chains", () => {
    const byEng = new Map<string, Receipt[]>();
    for (const r of receipts) byEng.set(r.change_order.engagement.id, [...(byEng.get(r.change_order.engagement.id) ?? []), r]);
    for (const list of byEng.values()) expect(verifyChain(list, { trustedKeys }).ok).toBe(true);
  });
  it("matches the published CRP-1 test vectors byte for byte", () => {
    const v = JSON.parse(readFileSync(join(import.meta.dirname, "..", "test-vectors", "crp1-vectors.json"), "utf8"));
    for (const vec of v.vectors) {
      const doc = JSON.parse(readFileSync(join(DEMO, "..", "..", vec.file), "utf8"));
      expect(sha256Hex(signingInput(vec.kind, doc))).toBe(vec.signing_input_sha256);
      expect(sha256Canonical(withoutSignature(doc))).toBe(vec.unsigned_jcs_sha256);
      expect(documentSha256(doc)).toBe(vec.document_sha256);
      expect(doc.signature.value).toBe(vec.signature);
    }
  });
  it("re-signing the same content reproduces identical bytes (deterministic Ed25519)", () => {
    const co = changeOrders.find((c) => c.number === "CO-0003")!;
    const key = loadDemo<{ private_key: string }>("keys/northbeam.demo.key").private_key;
    expect(signChangeOrder(withoutSignature(co), key)).toEqual(co);
    const d: ChangeOrderDraft = { id: co.id, number: co.number, sequence: co.sequence, engagement: co.engagement, parent_sha256: co.parent_sha256, originator: { org_id: co.originator.org_id, name: co.originator.name }, counterparty: co.counterparty, title: co.title, summary: co.summary, currency: co.currency, line_items: co.line_items.map(({ id, kind, description, quantity, unit_amount_minor }) => ({ id, kind, description, quantity, unit_amount_minor })), previous_total_minor: co.pricing.previous_total_minor, previous_due_date: co.timeline.previous_due_date, delta_days: co.timeline.delta_days, terms: co.terms, issued_at: co.issued_at, expires_at: co.expires_at };
    expect(signChangeOrder(buildChangeOrder(d, co.originator.public_key), key)).toEqual(co);
  });
});

describe("JSON Schemas", () => {
  const ajv = new Ajv2020({ allErrors: true, strict: true });
  addFormats.default(ajv);
  ajv.addSchema(schema("crp.change_order.v1.schema.json"), "crp.change_order.v1.schema.json");
  const vCo = ajv.getSchema("crp.change_order.v1.schema.json")!;
  const vR = ajv.compile(schema("crp.receipt.v1.schema.json"));
  const vK = ajv.compile(schema("crp.keys.v1.schema.json"));
  it("accept every demo artifact", () => {
    for (const co of changeOrders) expect(vCo(co), JSON.stringify(vCo.errors)).toBe(true);
    for (const r of receipts) expect(vR(r), JSON.stringify(vR.errors)).toBe(true);
    for (const k of trustedKeys) expect(vK(k), JSON.stringify(vK.errors)).toBe(true);
  });
  it("reject unknown properties and wrong types", () => {
    const co = clone(changeOrders[0]!) as any;
    co.extra = 1;
    expect(vCo(co)).toBe(false);
    const r = clone(receipts[0]!) as any;
    r.decision.outcome = "maybe";
    expect(vR(r)).toBe(false);
  });
});
