import { CrpError } from "./errors.js";
import { documentSha256, sha256Hex } from "./hash.js";
import { parseStrictJson } from "./jcs.js";
import { findTrustedKey, keyIdFor } from "./keys.js";
import { consentText } from "./receipt.js";
import { verifySignature } from "./sign.js";
import type { ChangeOrder, KeyDocument, Receipt } from "./types.js";
import { checkChangeOrderMath, validateChangeOrderShape, validateReceiptShape, type Issue } from "./validate.js";

export type CheckStatus = "pass" | "fail" | "warn";
export interface Check { id: string; label: string; status: CheckStatus; detail: string; issues?: Issue[] }
export type VerificationStatus = "VALID" | "VALID_UNPINNED" | "INVALID";

export interface VerificationReport {
  kind: "change_order" | "receipt";
  status: VerificationStatus;
  ok: boolean;
  checks: Check[];
  summary: {
    number: string | null;
    change_order_number: string | null;
    outcome: "approved" | "declined" | "proposed" | null;
    originator: string | null;
    counterparty: string | null;
    currency: string | null;
    delta_minor: number | null;
    new_total_minor: number | null;
    delta_days: number | null;
    document_sha256: string | null;
  };
}

export interface VerifyOptions {
  /** Pinned crp.keys.v1 documents. When supplied, every signer key must be found here and active at signing time. */
  trustedKeys?: KeyDocument[];
}

type Obj = Record<string, unknown>;
const norm = (s: string) => s.normalize("NFC").trim().replace(/\s+/g, " ").toLowerCase();

function finish(kind: VerificationReport["kind"], checks: Check[], summary: VerificationReport["summary"]): VerificationReport {
  const failed = checks.some((c) => c.status === "fail");
  const warned = checks.some((c) => c.status === "warn" && c.id.startsWith("trust."));
  const status: VerificationStatus = failed ? "INVALID" : warned ? "VALID_UNPINNED" : "VALID";
  return { kind, status, ok: !failed, checks, summary };
}

function trustCheck(id: string, who: string, key: { key_id: string; public_key: string; org_id?: string }, signedAt: string, opts: VerifyOptions): Check {
  if (!opts.trustedKeys) return { id, label: who + " key pinned", status: "warn", detail: "No trusted key document supplied: integrity is proven, but the " + who.toLowerCase() + " identity is only as trustworthy as the embedded public key. Pin keys with --keys." };
  const hit = findTrustedKey(opts.trustedKeys, key.key_id);
  if (!hit) return { id, label: who + " key pinned", status: "fail", detail: "Key " + key.key_id + " is not in any trusted key document." };
  if (hit.key.public_key !== key.public_key) return { id, label: who + " key pinned", status: "fail", detail: "Trusted key " + key.key_id + " has a different public key." };
  if (key.org_id && hit.doc.org_id !== key.org_id) return { id, label: who + " key pinned", status: "fail", detail: "Key " + key.key_id + " belongs to " + hit.doc.name + ", not the claimed organisation." };
  if (hit.key.status === "revoked" && (!hit.key.revoked_at || Date.parse(hit.key.revoked_at) <= Date.parse(signedAt))) return { id, label: who + " key pinned", status: "fail", detail: "Key " + key.key_id + " was revoked before the signing time." };
  if (Date.parse(hit.key.created_at) > Date.parse(signedAt)) return { id, label: who + " key pinned", status: "fail", detail: "Signing time predates the key's creation." };
  return { id, label: who + " key pinned", status: "pass", detail: "Key " + key.key_id + " is published by " + hit.doc.name + "." };
}

function changeOrderChecks(co: unknown, opts: VerifyOptions, prefix: string): { checks: Check[]; valid: boolean } {
  const checks: Check[] = [];
  const shape = validateChangeOrderShape(co);
  checks.push(shape.length ? { id: prefix + "schema", label: "Change order structure", status: "fail", detail: shape.length + " structural problem(s): " + shape.slice(0, 3).map((i) => i.path + " " + i.message).join("; "), issues: shape } : { id: prefix + "schema", label: "Change order structure", status: "pass", detail: "Conforms to crp.change_order.v1." });
  if (shape.length) return { checks, valid: false };
  const c = co as ChangeOrder;
  let keyOk = false;
  try {
    keyOk = keyIdFor(c.originator.public_key) === c.originator.key_id;
  } catch {
    keyOk = false;
  }
  checks.push({ id: prefix + "key_id", label: "Originator key id", status: keyOk ? "pass" : "fail", detail: keyOk ? c.originator.key_id + " matches the public key." : "key_id does not match the embedded public key." });
  const sig = keyOk ? verifySignature("change_order", c, c.originator.public_key) : { valid: false, message: "Skipped: invalid key." };
  checks.push({ id: prefix + "signature", label: "Originator signature", status: sig.valid ? "pass" : "fail", detail: sig.valid ? "Ed25519 signature by " + c.originator.name + " is valid over the canonical change order." : sig.message ?? "Invalid signature." });
  const math = checkChangeOrderMath(c as unknown as Obj);
  checks.push(math.length ? { id: prefix + "math", label: "Price & schedule arithmetic", status: "fail", detail: math.map((i) => i.message).join(" "), issues: math } : { id: prefix + "math", label: "Price & schedule arithmetic", status: "pass", detail: "Line items, delta, new total and due date are consistent." });
  checks.push(trustCheck("trust." + prefix + "originator", "Originator", c.originator, c.issued_at, opts));
  return { checks, valid: !checks.some((x) => x.status === "fail") };
}

function coSummary(c: ChangeOrder | null) {
  return {
    change_order_number: c?.number ?? null, originator: c?.originator?.name ?? null, counterparty: c?.counterparty ? c.counterparty.name + (c.counterparty.organization ? ", " + c.counterparty.organization : "") : null,
    currency: c?.currency ?? null, delta_minor: c?.pricing?.delta_minor ?? null, new_total_minor: c?.pricing?.new_total_minor ?? null, delta_days: c?.timeline?.delta_days ?? null
  };
}

/** Verifies a signed CRP-1 change order fully offline. */
export function verifyChangeOrder(input: unknown, opts: VerifyOptions = {}): VerificationReport {
  const { checks } = changeOrderChecks(input, opts, "");
  const c = (checks[0]?.status === "pass" ? input : null) as ChangeOrder | null;
  return finish("change_order", checks, { number: c?.number ?? null, outcome: "proposed", document_sha256: c ? documentSha256(c) : null, ...coSummary(c) });
}

/** Verifies a signed CRP-1 receipt (and the change order it embeds) fully offline. */
export function verifyReceipt(input: unknown, opts: VerifyOptions = {}): VerificationReport {
  const checks: Check[] = [];
  const shape = validateReceiptShape(input);
  checks.push(shape.length ? { id: "receipt.schema", label: "Receipt structure", status: "fail", detail: shape.length + " structural problem(s): " + shape.slice(0, 3).map((i) => i.path + " " + i.message).join("; "), issues: shape } : { id: "receipt.schema", label: "Receipt structure", status: "pass", detail: "Conforms to crp.receipt.v1." });
  const r = input as Receipt;
  const hasCo = !!r && typeof r === "object" && !!r.change_order && typeof r.change_order === "object";
  const coRes = hasCo ? changeOrderChecks(r.change_order, opts, "change_order.") : { checks: [], valid: false };
  checks.push(...coRes.checks);
  if (!shape.length && coRes.valid) {
    const co = r.change_order;
    const bound = documentSha256(co) === r.change_order_sha256;
    checks.push({ id: "receipt.binding", label: "Bound to change order", status: bound ? "pass" : "fail", detail: bound ? "change_order_sha256 matches the embedded signed change order." : "change_order_sha256 does not match the embedded change order." });
    const d = r.decision;
    const hashOk = sha256Hex(d.consent.text) === d.consent.sha256;
    const canonical = consentText(co, d.outcome, d.signer.name) === d.consent.text;
    checks.push({ id: "receipt.consent", label: "Consent statement", status: !hashOk ? "fail" : canonical ? "pass" : "warn", detail: !hashOk ? "Consent hash does not match the consent text." : canonical ? "Consent text is the canonical CRP-1 statement naming " + co.number + ", the price and schedule change." : "Consent hash matches, but the text is not the canonical CRP-1 template." });
    const named = norm(d.typed_name) === norm(d.signer.name);
    checks.push({ id: "receipt.typed_name", label: "Typed signature", status: named ? "pass" : "fail", detail: named ? "Typed name matches the signer (" + d.signer.name + ")." : "Typed name does not match the signer name." });
    const at = Date.parse(d.decided_at);
    const inWindow = at >= Date.parse(co.issued_at) && at <= Date.parse(co.expires_at) && at <= Date.parse(r.issued_at);
    checks.push({ id: "receipt.window", label: "Decision window", status: inWindow ? "pass" : "fail", detail: inWindow ? "Decided after issue and before the change order expired." : "Decision time is outside the change order's validity window or after the receipt was issued." });
    let wOk = false;
    try { wOk = keyIdFor(r.witness.public_key) === r.witness.key_id; } catch { wOk = false; }
    const ws = wOk ? verifySignature("receipt", r, r.witness.public_key) : { valid: false, message: "Witness key_id does not match the public key." };
    checks.push({ id: "receipt.signature", label: "Witness signature", status: ws.valid ? "pass" : "fail", detail: ws.valid ? "Ed25519 signature by " + r.witness.name + " is valid over the canonical receipt." : ws.message ?? "Invalid signature." });
    checks.push(trustCheck("trust.witness", "Witness", r.witness, r.issued_at, opts));
  }
  const co = coRes.valid ? r.change_order : null;
  return finish("receipt", checks, { number: !shape.length ? r.number : null, outcome: !shape.length ? r.decision.outcome : null, document_sha256: !shape.length ? documentSha256(r) : null, ...coSummary(co) });
}

export interface ChainReport {
  ok: boolean;
  engagement_id: string | null;
  checks: Check[];
  receipts: VerificationReport[];
  approved_total_minor: number | null;
  due_date: string | null;
}

/** Verifies a set of receipts for one engagement as an append-only chain of approved changes. */
export function verifyChain(receipts: unknown[], opts: VerifyOptions = {}): ChainReport {
  const reports = receipts.map((r) => verifyReceipt(r, opts));
  const checks: Check[] = [];
  const valid = receipts.filter((_, i) => reports[i]!.ok) as Receipt[];
  if (valid.length !== receipts.length) checks.push({ id: "chain.members", label: "Member receipts", status: "fail", detail: receipts.length - valid.length + " receipt(s) failed verification." });
  const ids = new Set(valid.map((r) => r.change_order.engagement.id));
  if (ids.size > 1) checks.push({ id: "chain.engagement", label: "Single engagement", status: "fail", detail: "Receipts belong to " + ids.size + " different engagements." });
  const approved = valid.filter((r) => r.decision.outcome === "approved").sort((a, b) => a.change_order.sequence - b.change_order.sequence);
  let parent: string | null = null;
  let total = approved[0]?.change_order.engagement.baseline_total_minor ?? valid[0]?.change_order.engagement.baseline_total_minor ?? null;
  let due: string | null = approved[0]?.change_order.timeline.previous_due_date ?? null;
  for (const r of approved) {
    const co = r.change_order;
    if (co.parent_sha256 !== parent) checks.push({ id: "chain.link." + co.number, label: co.number + " parent link", status: "fail", detail: "parent_sha256 does not point at the previously approved change order." });
    else if (co.pricing.previous_total_minor !== total) checks.push({ id: "chain.total." + co.number, label: co.number + " running total", status: "fail", detail: "previous_total_minor does not equal the running approved total." });
    else checks.push({ id: "chain.link." + co.number, label: co.number + " linked", status: "pass", detail: "Extends the chain from " + (parent ? parent.slice(0, 12) + "\u2026" : "the baseline") + "." });
    parent = documentSha256(co);
    total = co.pricing.new_total_minor;
    due = co.timeline.new_due_date;
  }
  const seqs = approved.map((r) => r.change_order.sequence);
  if (new Set(seqs).size !== seqs.length) checks.push({ id: "chain.fork", label: "No forks", status: "fail", detail: "Two approved change orders share a sequence number." });
  if (!checks.length) checks.push({ id: "chain.empty", label: "Chain", status: "warn", detail: "No approved change orders to link." });
  const ok = !checks.some((c) => c.status === "fail");
  return { ok, engagement_id: ids.size === 1 ? [...ids][0]! : null, checks, receipts: reports, approved_total_minor: ok ? total : null, due_date: ok ? due : null };
}

/** Parses untrusted JSON strictly and dispatches to the right verifier by "type". */
export function verifyDocument(input: string | Uint8Array | unknown, opts: VerifyOptions = {}): VerificationReport {
  let value: unknown = input;
  if (typeof input === "string" || input instanceof Uint8Array) {
    try {
      value = parseStrictJson(input);
    } catch (e) {
      const msg = e instanceof CrpError ? e.message : "Malformed JSON.";
      return finish("receipt", [{ id: "parse", label: "Strict JSON", status: "fail", detail: msg }], { number: null, change_order_number: null, outcome: null, originator: null, counterparty: null, currency: null, delta_minor: null, new_total_minor: null, delta_days: null, document_sha256: null });
    }
  }
  const t = value && typeof value === "object" ? (value as Obj).type : undefined;
  return t === "crp.change_order.v1" ? verifyChangeOrder(value, opts) : verifyReceipt(value, opts);
}
