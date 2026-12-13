// Writes test-vectors/crp1-vectors.json from the deterministic demo fixtures. Other implementations
// of CRP-1 can use these vectors to prove byte-for-byte compatibility.
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import * as crp from "../dist/index.js";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const demo = join(root, "..", "..", "examples", "agency-demo");
const load = (p) => JSON.parse(readFileSync(join(demo, p), "utf8"));
const co = load("change-orders/CO-0003.crp.json");
const receipt = load("receipts/CR-000184.crp.json");
const vec = (kind, doc) => ({
  kind,
  file: kind === "change_order" ? "examples/agency-demo/change-orders/CO-0003.crp.json" : "examples/agency-demo/receipts/CR-000184.crp.json",
  domain_separator: crp.DOMAIN_SEPARATORS[kind],
  signing_input_sha256: crp.sha256Hex(crp.signingInput(kind, doc)),
  unsigned_jcs_sha256: crp.sha256Canonical(crp.withoutSignature(doc)),
  document_sha256: crp.documentSha256(doc),
  signature: doc.signature.value
});
mkdirSync(join(root, "test-vectors"), { recursive: true });
writeFileSync(join(root, "test-vectors", "crp1-vectors.json"), JSON.stringify({
  description: "CRP-1 conformance vectors. Keys are the public demo keys in examples/agency-demo/keys.",
  originator_public_key: co.originator.public_key, originator_key_id: co.originator.key_id,
  witness_public_key: receipt.witness.public_key, witness_key_id: receipt.witness.key_id,
  vectors: [vec("change_order", co), vec("receipt", receipt)]
}, null, 2) + "\n");
console.log("vectors written");
