import { describe, expect, it } from "vitest";
import { consentText, documentSha256, keyDocument, sha256Hex, verifyDocument, verifyReceipt } from "../src/index.js";
import { attacker, clone, failed, ORG_ID, receiptFor, resignReceipt, signedCo, trusted, witness, WITNESS_ORG } from "./helpers.js";

describe("verifyReceipt", () => {
  it("verifies an approval receipt end to end", () => {
    const r = receiptFor(signedCo());
    const unpinned = verifyReceipt(r);
    expect(unpinned.status).toBe("VALID_UNPINNED");
    const rep = verifyReceipt(r, { trustedKeys: trusted() });
    expect(rep.status).toBe("VALID");
    expect(rep.checks.every((c) => c.status === "pass")).toBe(true);
    expect(rep.summary).toMatchObject({ number: "CR-000001", change_order_number: "CO-0042", outcome: "approved", new_total_minor: 1_270_000 });
    expect(r.change_order_sha256).toBe(documentSha256(r.change_order));
  });
  it("embeds the canonical consent statement", () => {
    const co = signedCo();
    const r = receiptFor(co);
    expect(r.decision.consent.text).toBe(consentText(co, "approved", "Maya Chen"));
    expect(r.decision.consent.text).toContain("+$700.00");
    expect(r.decision.consent.text).toContain("$12,700.00");
    expect(r.decision.consent.text).toContain("+3 days");
    expect(r.decision.consent.sha256).toBe(sha256Hex(r.decision.consent.text));
  });
  it("verifies declines", () => {
    const r = receiptFor(signedCo(), { outcome: "declined" });
    expect(verifyReceipt(r, { trustedKeys: trusted() }).status).toBe("VALID");
    expect(r.decision.consent.text).toMatch(/^I, Maya Chen, decline change order CO-0042/);
  });
  it("detects tampering with the embedded change order", () => {
    const r = clone(receiptFor(signedCo()));
    r.change_order.pricing.delta_minor = 1;
    const rep = verifyReceipt(r);
    expect(rep.status).toBe("INVALID");
    expect(failed(rep)).toEqual(expect.arrayContaining(["change_order.signature", "change_order.math"]));
  });
  it("detects swapping in a different (validly signed) change order", () => {
    const r = clone(receiptFor(signedCo()));
    r.change_order = signedCo({ title: "Something else" });
    const rep = verifyReceipt(resignReceipt(r));
    expect(failed(rep)).toEqual(["receipt.binding"]);
  });
  it("detects edited outcome or consent", () => {
    const r = clone(receiptFor(signedCo()));
    r.decision.outcome = "declined";
    expect(failed(verifyReceipt(r))).toContain("receipt.signature");
    const r2 = clone(receiptFor(signedCo()));
    r2.decision.consent.text += " (amended)";
    expect(failed(verifyReceipt(resignReceipt(r2)))).toEqual(["receipt.consent"]);
  });
  it("warns on non-canonical but hash-consistent consent text", () => {
    const r = clone(receiptFor(signedCo()));
    r.decision.consent.text = "I approve this change order, signed in person.";
    r.decision.consent.sha256 = sha256Hex(r.decision.consent.text);
    const rep = verifyReceipt(resignReceipt(r));
    expect(rep.ok).toBe(true);
    expect(rep.checks.find((c) => c.id === "receipt.consent")!.status).toBe("warn");
  });
  it("requires the typed name to match the signer", () => {
    const r = receiptFor(signedCo(), { typedName: "M. Chen" });
    expect(failed(verifyReceipt(r))).toEqual(["receipt.typed_name"]);
    expect(verifyReceipt(receiptFor(signedCo(), { typedName: "  MAYA   chen " })).ok).toBe(true);
  });
  it("rejects decisions outside the validity window", () => {
    expect(failed(verifyReceipt(receiptFor(signedCo(), { decidedAt: "2026-12-01T00:00:00Z" })))).toEqual(["receipt.window"]);
    const late = clone(receiptFor(signedCo()));
    late.decision.decided_at = "2027-02-01T00:00:00Z";
    late.issued_at = "2027-02-01T00:00:01Z";
    expect(failed(verifyReceipt(resignReceipt(late)))).toEqual(["receipt.window"]);
  });
  it("rejects a forged witness when keys are pinned", () => {
    const forged = receiptFor(signedCo(), {}, attacker);
    expect(verifyReceipt(forged).ok).toBe(true);
    expect(failed(verifyReceipt(forged, { trustedKeys: trusted() }))).toEqual(["trust.witness"]);
  });
  it("rejects keys revoked before signing and keys claimed by another org", () => {
    const docs = trusted();
    docs[0]!.keys[0]!.status = "revoked";
    docs[0]!.keys[0]!.revoked_at = "2026-06-01T00:00:00Z";
    expect(failed(verifyReceipt(receiptFor(signedCo()), { trustedKeys: docs }))).toEqual(["trust.change_order.originator"]);
    const other = [keyDocument(WITNESS_ORG, "Imposter", trusted()[0]!.keys), trusted()[1]!];
    expect(failed(verifyReceipt(receiptFor(signedCo()), { trustedKeys: other }))).toEqual(["trust.change_order.originator"]);
    expect(ORG_ID).not.toBe(WITNESS_ORG);
  });
  it("accepts keys revoked after signing", () => {
    const docs = trusted();
    docs[1]!.keys[0]!.status = "revoked";
    docs[1]!.keys[0]!.revoked_at = "2027-06-01T00:00:00Z";
    expect(verifyReceipt(receiptFor(signedCo()), { trustedKeys: docs }).status).toBe("VALID");
  });
  it("reports structural problems without throwing", () => {
    expect(verifyReceipt(null).status).toBe("INVALID");
    expect(verifyReceipt({ type: "crp.receipt.v1" }).checks[0]!.status).toBe("fail");
    expect(verifyDocument("{not json").checks[0]!.id).toBe("parse");
    expect(verifyDocument('{"a":1,"a":2}').status).toBe("INVALID");
  });
  it("dispatches by type from raw text", () => {
    const co = signedCo();
    expect(verifyDocument(JSON.stringify(co)).kind).toBe("change_order");
    expect(verifyDocument(JSON.stringify(receiptFor(co))).kind).toBe("receipt");
    expect(witness.key_id).toMatch(/^ed25519:/);
  });
});
