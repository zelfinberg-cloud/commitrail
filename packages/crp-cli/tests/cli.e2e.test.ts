import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, statSync, writeFileSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { rmSync } from "node:fs";

const BIN = join(import.meta.dirname, "..", "dist", "index.js");
const DEMO = join(import.meta.dirname, "..", "..", "..", "examples", "agency-demo");
const KEYS = join(DEMO, "keys", "northbeam.crp-keys.json") + "," + join(DEMO, "keys", "witness.crp-keys.json");
let dir: string;

function crp(args: string[], env: Record<string, string> = {}) {
  const r = spawnSync(process.execPath, [BIN, ...args], { encoding: "utf8", env: { ...process.env, NO_COLOR: "1", CRP_NOW: "2026-12-14T09:30:00Z", ...env } });
  return { code: r.status, out: r.stdout, err: r.stderr };
}
const tmp = (n: string) => join(dir, n);
const json = (p: string) => JSON.parse(readFileSync(p, "utf8"));

beforeAll(() => {
  if (!existsSync(BIN)) throw new Error("Build the CLI first (pnpm build).");
  dir = mkdtempSync(join(tmpdir(), "crp-cli-"));
});
afterAll(() => rmSync(dir, { recursive: true, force: true }));

describe("crp CLI", () => {
  it("prints help and version", () => {
    expect(crp(["--help"]).out).toContain("crp verify");
    expect(crp(["--version"]).out.trim()).toBe("0.1.0");
  });
  it("keygen writes a 0600 private key and a public key document, and never overwrites", () => {
    const r = crp(["keygen", "--name", "agency", "--org-name", "Test Agency", "--out", dir], { CRP_NOW: "2026-12-01T00:00:00Z" });
    expect(r.code).toBe(0);
    expect(r.out).toContain("ed25519:");
    expect(statSync(tmp("agency.key")).mode & 0o777).toBe(0o600);
    expect(json(tmp("agency.crp-keys.json")).type).toBe("crp.keys.v1");
    expect(crp(["keygen", "--name", "agency", "--out", dir]).code).toBe(3);
    expect(crp(["keygen", "--name", "witness", "--out", dir, "--json"], { CRP_NOW: "2026-12-01T00:00:00Z" }).code).toBe(0);
  });
  it("create -> sign -> verify (unpinned and pinned)", () => {
    const draft = join(DEMO, "drafts", "change-order.draft.json");
    expect(crp(["create", "--draft", draft, "--key", tmp("agency.key"), "--out", tmp("co.unsigned.json")]).code).toBe(0);
    expect(json(tmp("co.unsigned.json")).signature).toBeUndefined();
    expect(json(tmp("co.unsigned.json")).pricing).toEqual({ previous_total_minor: 1_000_000, delta_minor: 138_000, new_total_minor: 1_138_000 });
    expect(crp(["sign", tmp("co.unsigned.json"), "--key", tmp("agency.key"), "--out", tmp("co.json")]).code).toBe(0);
    const v = crp(["verify", tmp("co.json")]);
    expect(v.code).toBe(0);
    expect(v.out).toContain("VALID (keys not pinned)");
    expect(crp(["verify", tmp("co.json"), "--strict"]).code).toBe(1);
    expect(crp(["verify", tmp("co.json"), "--keys", tmp("agency.crp-keys.json"), "--strict"]).code).toBe(0);
    expect(crp(["create", "--draft", draft, "--key", tmp("agency.key"), "--sign", "--out", tmp("co2.json")]).code).toBe(0);
    expect(json(tmp("co2.json"))).toEqual(json(tmp("co.json")));
  });
  it("refuses to sign with a key that does not match the document", () => {
    expect(crp(["sign", tmp("co.unsigned.json"), "--key", tmp("witness.key")]).code).toBe(2);
  });
  it("offline approve records a verifiable receipt", () => {
    const r = crp(["offline", "approve", "--change-order", tmp("co.json"), "--name", "Alex Rivera", "--email", "alex@client.example", "--witness-key", tmp("witness.key"), "--number", "CR-OFF-1", "--out", tmp("receipt.json")]);
    expect(r.code, r.err).toBe(0);
    const rec = json(tmp("receipt.json"));
    expect(rec.decision).toMatchObject({ outcome: "approved", method: "offline", decided_at: "2026-12-14T09:30:00Z" });
    expect(crp(["verify", tmp("receipt.json"), "--keys", tmp("agency.crp-keys.json") + "," + tmp("witness.crp-keys.json"), "--strict"]).code).toBe(0);
  });
  it("offline refuses expired change orders", () => {
    const r = crp(["offline", "decline", "--change-order", tmp("co.json"), "--name", "A B", "--email", "a@b.example", "--witness-key", tmp("witness.key")], { CRP_NOW: "2028-01-01T00:00:00Z" });
    expect(r.code).toBe(1);
    expect(r.err).toContain("expired");
  });
  it("verifies the public demo receipts with pinned keys", () => {
    const r = crp(["verify", join(DEMO, "receipts", "CR-000184.crp.json"), join(DEMO, "receipts", "CR-000185.crp.json"), "--keys", KEYS, "--strict"]);
    expect(r.code).toBe(0);
    expect(r.out.match(/\u2714 VALID/g)).toHaveLength(2);
  });
  it("detects a tampered receipt and exits 1", () => {
    const rec = json(join(DEMO, "receipts", "CR-000184.crp.json"));
    rec.change_order.line_items[0].unit_amount_minor = 500;
    writeFileSync(tmp("tampered.json"), JSON.stringify(rec));
    const r = crp(["verify", tmp("tampered.json"), "--json"]);
    expect(r.code).toBe(1);
    const rep = JSON.parse(r.out);
    expect(rep.status).toBe("INVALID");
    expect(rep.checks.filter((c: { status: string }) => c.status === "fail").map((c: { id: string }) => c.id)).toContain("change_order.signature");
  });
  it("verifies an engagement chain", () => {
    const r = crp(["verify", "--chain", join(DEMO, "receipts", "CR-000184.crp.json"), join(DEMO, "receipts", "CR-000185.crp.json"), "--keys", KEYS]);
    expect(r.code).toBe(0);
    expect(r.out).toContain("LINKED");
    expect(r.out).toContain("$12,800.00");
    expect(crp(["verify", "--chain", join(DEMO, "receipts", "CR-000184.crp.json"), join(DEMO, "receipts", "CR-000186.crp.json")]).code).toBe(1);
  });
  it("inspects documents", () => {
    const r = crp(["inspect", join(DEMO, "receipts", "CR-000183.crp.json")]);
    expect(r.code).toBe(0);
    expect(r.out).toContain("CR-000183");
    expect(r.out).toContain("APPROVED");
    expect(r.out).toContain("-A$3,200.00");
    const j = JSON.parse(crp(["inspect", join(DEMO, "change-orders", "CO-0003.crp.json"), "--json"]).out);
    expect(j.summary).toMatchObject({ number: "CO-0003", delta_minor: 125000, currency: "USD" });
  });
  it("uses stable exit codes for usage and IO errors", () => {
    expect(crp(["nope"]).code).toBe(2);
    expect(crp(["verify"]).code).toBe(2);
    expect(crp(["verify", "--bogus", "x"]).code).toBe(2);
    expect(crp(["verify", tmp("missing.json")]).code).toBe(3);
    writeFileSync(tmp("bad.json"), '{"a":1,"a":2}');
    expect(crp(["verify", tmp("bad.json")]).code).toBe(3);
  });
});
