import { describe, expect, it } from "vitest";
import { buildChangeOrder, checkChangeOrderMath, signingInput, validateChangeOrderShape, verifyChangeOrder } from "../src/index.js";
import { agency, attacker, clone, draft, failed, resignCo, signedCo, trusted } from "./helpers.js";

describe("buildChangeOrder", () => {
  it("computes line amounts, delta, new total and due date", () => {
    const co = buildChangeOrder(draft(), agency.publicKey);
    expect(co.line_items.map((l) => l.amount_minor)).toEqual([80000, -10000]);
    expect(co.pricing).toEqual({ previous_total_minor: 1_200_000, delta_minor: 70000, new_total_minor: 1_270_000 });
    expect(co.timeline).toEqual({ previous_due_date: "2027-01-22", delta_days: 3, new_due_date: "2027-01-25" });
    expect(co.counterparty.email).toBe("maya@atlas.example");
    expect(co.originator.key_id).toBe(agency.key_id);
  });
  it("produces domain-separated signing input", () => {
    const text = new TextDecoder().decode(signingInput("change_order", signedCo()));
    expect(text.startsWith("CRP-1/change_order/v1\n{")).toBe(true);
    expect(text).not.toContain('"signature"');
  });
});

describe("verifyChangeOrder", () => {
  it("accepts a signed change order (unpinned) and pins with trusted keys", () => {
    const co = signedCo();
    expect(verifyChangeOrder(co).status).toBe("VALID_UNPINNED");
    const pinned = verifyChangeOrder(co, { trustedKeys: trusted() });
    expect(pinned.status).toBe("VALID");
    expect(pinned.summary).toMatchObject({ number: "CO-0042", outcome: "proposed", delta_minor: 70000, currency: "USD" });
  });
  it("detects any edit to a signed field", () => {
    const co = clone(signedCo());
    co.line_items[0]!.unit_amount_minor = 4000;
    co.line_items[0]!.amount_minor = 64000;
    co.pricing.delta_minor = 54000;
    co.pricing.new_total_minor = 1_254_000;
    const r = verifyChangeOrder(co);
    expect(r.status).toBe("INVALID");
    expect(failed(r)).toEqual(["signature"]);
  });
  it("detects a key-substitution attack only when keys are pinned", () => {
    const forged = signedCo({}, attacker);
    forged.originator.name = "Test Agency";
    const resigned = resignCo(forged, attacker);
    expect(verifyChangeOrder(resigned).status).toBe("VALID_UNPINNED");
    const pinned = verifyChangeOrder(resigned, { trustedKeys: trusted() });
    expect(pinned.status).toBe("INVALID");
    expect(failed(pinned)).toEqual(["trust.originator"]);
  });
  it("rejects a key_id that does not match the public key", () => {
    const co = clone(signedCo());
    co.originator.key_id = attacker.key_id;
    expect(failed(verifyChangeOrder(resignCo(co)))).toContain("key_id");
  });
  it("rejects signed but arithmetically inconsistent documents", () => {
    const co = clone(signedCo());
    co.pricing.new_total_minor += 1;
    const r = verifyChangeOrder(resignCo(co));
    expect(failed(r)).toEqual(["math"]);
    expect(r.checks.find((c) => c.id === "math")!.issues![0]!.code).toBe("TOTAL_MISMATCH");
  });
  it.each([
    ["LINE_AMOUNT_MISMATCH", (c: any) => { c.line_items[1].amount_minor = 10000; c.pricing.delta_minor = 90000; c.pricing.new_total_minor = 1_290_000; }],
    ["DELTA_MISMATCH", (c: any) => { c.pricing.delta_minor = 1; c.pricing.new_total_minor = 1_200_001; }],
    ["BASELINE_MISMATCH", (c: any) => { c.pricing.previous_total_minor = 1_000_000; c.pricing.new_total_minor = 1_070_000; }],
    ["TIMELINE_MISMATCH", (c: any) => { c.timeline.new_due_date = "2027-01-30"; }],
    ["TIMELINE_INCOMPLETE", (c: any) => { c.timeline.new_due_date = null; }],
    ["EXPIRY_BEFORE_ISSUE", (c: any) => { c.expires_at = c.issued_at; }]
  ])("flags %s", (code, mutate) => {
    const co = clone(signedCo()) as any;
    mutate(co);
    expect(checkChangeOrderMath(co).map((i) => i.code)).toContain(code);
  });
  it("validates structure strictly", () => {
    const co = clone(signedCo()) as any;
    co.extra = true;
    co.currency = "BTC";
    co.counterparty.email = "not-an-email";
    co.line_items[0].quantity = 0;
    delete co.terms;
    const codes = validateChangeOrderShape(co).map((i) => i.path + ":" + i.code);
    expect(codes).toEqual(expect.arrayContaining(["$.extra:UNKNOWN_PROPERTY", "$.currency:ENUM", "$.counterparty.email:FORMAT", "$.line_items[0].quantity:RANGE", "$.terms:REQUIRED"]));
    expect(verifyChangeOrder(co).checks).toHaveLength(1);
  });
  it("rejects negative unit prices except on 'change' lines", () => {
    const co = clone(signedCo()) as any;
    co.line_items[0].unit_amount_minor = -5;
    expect(validateChangeOrderShape(co).map((i) => i.code)).toContain("RANGE");
    co.line_items[0].kind = "change";
    expect(validateChangeOrderShape(co)).toEqual([]);
  });
  it("supports credits and no-date engagements", () => {
    const co = signedCo({ line_items: [{ kind: "change", description: "Goodwill credit", quantity: 1, unit_amount_minor: -25000 }], previous_due_date: null, delta_days: 0 });
    expect(co.pricing.delta_minor).toBe(-25000);
    expect(verifyChangeOrder(co).ok).toBe(true);
  });
});
