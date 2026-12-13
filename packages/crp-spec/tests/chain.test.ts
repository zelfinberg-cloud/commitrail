import { describe, expect, it } from "vitest";
import { documentSha256, verifyChain } from "../src/index.js";
import { failed, receiptFor, signedCo } from "./helpers.js";

function chain() {
  const co1 = signedCo();
  const r1 = receiptFor(co1, { number: "CR-1" });
  const co2 = signedCo({ id: "0f0e0d0c-0b0a-4908-8706-050403020100", number: "CO-0043", sequence: 2, parent_sha256: documentSha256(co1), previous_total_minor: co1.pricing.new_total_minor, previous_due_date: co1.timeline.new_due_date, issued_at: "2026-12-03T12:30:00Z" });
  const r2 = receiptFor(co2, { number: "CR-2", decidedAt: "2026-12-03T12:40:00Z" });
  return { co1, co2, r1, r2 };
}

describe("verifyChain", () => {
  it("links approved change orders from the baseline", () => {
    const { r1, r2, co2 } = chain();
    const rep = verifyChain([r2, r1]);
    expect(rep.ok).toBe(true);
    expect(rep.approved_total_minor).toBe(co2.pricing.new_total_minor);
    expect(rep.due_date).toBe("2027-01-28");
  });
  it("ignores declines when computing the running total", () => {
    const { r1, co2 } = chain();
    const declined = receiptFor(co2, { outcome: "declined", number: "CR-3", decidedAt: "2026-12-03T12:40:00Z" });
    const rep = verifyChain([r1, declined]);
    expect(rep.ok).toBe(true);
    expect(rep.approved_total_minor).toBe(1_270_000);
  });
  it("detects a broken parent link", () => {
    const { r1 } = chain();
    const orphan = signedCo({ id: "1f0e0d0c-0b0a-4908-8706-050403020100", number: "CO-0044", sequence: 2, parent_sha256: "a".repeat(64), previous_total_minor: 1_270_000 });
    const rep = verifyChain([r1, receiptFor(orphan, { number: "CR-9" })]);
    expect(rep.ok).toBe(false);
    expect(failed(rep)).toEqual(["chain.link.CO-0044"]);
  });
  it("detects a running-total mismatch", () => {
    const { co1, r1 } = chain();
    const bad = signedCo({ id: "2f0e0d0c-0b0a-4908-8706-050403020100", number: "CO-0045", sequence: 2, parent_sha256: documentSha256(co1), previous_total_minor: 999_999 });
    expect(failed(verifyChain([r1, receiptFor(bad, { number: "CR-8" })]))).toEqual(["chain.total.CO-0045"]);
  });
  it("detects forks and mixed engagements", () => {
    const { r1 } = chain();
    const fork = signedCo({ id: "3f0e0d0c-0b0a-4908-8706-050403020100", number: "CO-0046", title: "Fork" });
    expect(failed(verifyChain([r1, receiptFor(fork, { number: "CR-7" })]))).toEqual(expect.arrayContaining(["chain.fork"]));
    const other = signedCo({ engagement: { id: "4f0e0d0c-0b0a-4908-8706-050403020100", title: "Other", baseline_reference: "X", baseline_sha256: null, baseline_total_minor: 1_200_000 } });
    expect(failed(verifyChain([r1, receiptFor(other, { number: "CR-6" })]))).toContain("chain.engagement");
  });
  it("fails when a member receipt is invalid", () => {
    const { r1 } = chain();
    const bad = JSON.parse(JSON.stringify(r1));
    bad.decision.outcome = "declined";
    expect(failed(verifyChain([bad]))).toContain("chain.members");
  });
});
