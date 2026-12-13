import type { Currency, DecisionMethod, LineItemKind, Outcome } from "./constants.js";

export interface SignatureEnvelope {
  algorithm: "Ed25519";
  encoding: "base64url";
  value: string;
}

export type Unsigned<T> = Omit<T, "signature">;

export interface SignerKey {
  /** "ed25519:" + first 16 hex chars of SHA-256(raw public key). */
  key_id: string;
  /** Raw 32-byte Ed25519 public key, base64url. */
  public_key: string;
}

export interface Engagement {
  id: string;
  title: string;
  /** Free-text pointer to the signed baseline (SOW, MSA, proposal number). */
  baseline_reference: string;
  /** Optional SHA-256 of the baseline document, if the originator wants to pin it. */
  baseline_sha256: string | null;
  baseline_total_minor: number;
}

export interface Counterparty {
  name: string;
  organization: string;
  email: string;
}

export interface LineItem {
  id: string;
  kind: LineItemKind;
  description: string;
  quantity: number;
  unit_amount_minor: number;
  /** quantity * unit_amount_minor, negated for "remove". */
  amount_minor: number;
}

export interface ChangeOrder {
  crp: "1.0";
  type: "crp.change_order.v1";
  id: string;
  number: string;
  sequence: number;
  engagement: Engagement;
  /** documentSha256 of the previously approved change order in this engagement; null when amending the baseline. */
  parent_sha256: string | null;
  originator: { org_id: string; name: string } & SignerKey;
  counterparty: Counterparty;
  title: string;
  summary: string;
  currency: Currency;
  line_items: LineItem[];
  pricing: { previous_total_minor: number; delta_minor: number; new_total_minor: number };
  timeline: { previous_due_date: string | null; delta_days: number; new_due_date: string | null };
  terms: string;
  issued_at: string;
  expires_at: string;
  signature: SignatureEnvelope;
}

export interface Decision {
  outcome: Outcome;
  decided_at: string;
  method: DecisionMethod;
  signer: { name: string; email: string; title: string | null };
  typed_name: string;
  consent: { text: string; sha256: string };
  reason: string | null;
}

export interface Receipt {
  crp: "1.0";
  type: "crp.receipt.v1";
  id: string;
  number: string;
  change_order: ChangeOrder;
  change_order_sha256: string;
  decision: Decision;
  evidence: { link_id: string | null; user_agent_sha256: string | null };
  witness: { name: string } & SignerKey;
  issued_at: string;
  signature: SignatureEnvelope;
}

export interface KeyEntry extends SignerKey {
  algorithm: "Ed25519";
  status: "active" | "retired" | "revoked";
  created_at: string;
  revoked_at?: string;
}

/** crp.keys.v1: an organisation's (or witness's) published public keys, e.g. /.well-known/crp-keys.json. */
export interface KeyDocument {
  type: "crp.keys.v1";
  org_id: string;
  name: string;
  keys: KeyEntry[];
}

export interface LineItemDraft {
  id?: string;
  kind: LineItemKind;
  description: string;
  quantity: number;
  unit_amount_minor: number;
}

export interface ChangeOrderDraft {
  id: string;
  number: string;
  sequence: number;
  engagement: Engagement;
  parent_sha256: string | null;
  originator: { org_id: string; name: string };
  counterparty: Counterparty;
  title: string;
  summary: string;
  currency: Currency;
  line_items: LineItemDraft[];
  previous_total_minor: number;
  previous_due_date: string | null;
  delta_days: number;
  terms: string;
  issued_at: string;
  expires_at: string;
}
