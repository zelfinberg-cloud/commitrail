import { keyDocument, keyIdFor, newSigningKey, publicKeyFromPrivate, type KeyDocument } from "@crp-protocol/spec";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { config } from "../config";
import type { Organization, Repository, WitnessKeyRow } from "../repository";
import { newId, nowIso, openSecret, sealSecret } from "../security/crypto";

export const WITNESS_ORG_ID = "6b1d2c3e-4f50-4a61-8b72-9c8dae0f1a2b";

/** Published crp.keys.v1 document for an organisation's originator keys. */
export function orgKeyDocument(repo: Repository, org: Organization): KeyDocument {
  return keyDocument(org.id, org.name, repo.listSigningKeys(org.id).map((k) => ({ key_id: k.key_id, public_key: k.public_key, status: k.status, created_at: k.created_at, ...(k.revoked_at ? { revoked_at: k.revoked_at } : {}) })));
}

export function witnessKeyDocument(repo: Repository): KeyDocument {
  const keys = repo.listWitnessKeys();
  return keyDocument(keys[0]?.org_id ?? WITNESS_ORG_ID, keys[0]?.name ?? config.witnessName, keys.map((k) => ({ key_id: k.key_id, public_key: k.public_key, status: k.status, created_at: k.created_at })));
}

/** Returns the active originator key for an organisation, creating one on first use. */
export function ensureOrgKey(repo: Repository, orgId: string): { key_id: string; public_key: string; private_key: string } {
  let row = repo.activeSigningKey(orgId);
  if (!row) {
    const k = newSigningKey();
    row = { id: newId(), org_id: orgId, key_id: k.key_id, public_key: k.publicKey, private_key_enc: sealSecret(k.privateKey), status: "active", created_at: nowIso(), revoked_at: null };
    repo.insertSigningKey(row);
  }
  return { key_id: row.key_id, public_key: row.public_key, private_key: openSecret(row.private_key_enc) };
}

/**
 * The witness countersigns every receipt. Production deployments set CRP_WITNESS_PRIVATE_KEY; local
 * installs use the intentionally public demo witness from examples/agency-demo so fixtures stay reproducible.
 */
export function ensureWitness(repo: Repository): { name: string; key_id: string; public_key: string; private_key: string; demo: boolean } {
  let row: WitnessKeyRow | null = repo.activeWitnessKey();
  if (!row) {
    let priv = config.witnessPrivateKey;
    let name = config.witnessName;
    let demo = false;
    let orgId = WITNESS_ORG_ID;
    if (!priv) {
      const k = JSON.parse(readFileSync(join(config.demoDir, "keys", "witness.demo.key"), "utf8")) as { private_key: string };
      const doc = JSON.parse(readFileSync(join(config.demoDir, "keys", "witness.crp-keys.json"), "utf8")) as KeyDocument;
      priv = k.private_key;
      name = doc.name;
      orgId = doc.org_id;
      demo = true;
    }
    const pub = publicKeyFromPrivate(priv);
    row = { key_id: keyIdFor(pub), name, org_id: orgId, public_key: pub, private_key_enc: sealSecret(priv), status: "active", created_at: demo ? "2026-11-02T09:00:00Z" : nowIso() };
    repo.insertWitnessKey(row);
  }
  return { name: row.name, key_id: row.key_id, public_key: row.public_key, private_key: openSecret(row.private_key_enc), demo: row.name === "CommitRail Demo Witness" };
}
