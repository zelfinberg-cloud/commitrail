import { CRP_VERSION } from "./constants.js";
import { documentSha256, sha256Hex } from "./hash.js";
import { keyIdFor } from "./keys.js";
import { formatDays, formatMoney } from "./money.js";
import type { ChangeOrder, Decision, Receipt, Unsigned } from "./types.js";

/**
 * The exact consent statement shown to the counterparty and embedded in the receipt.
 * It names the change order, engagement, money delta and schedule delta so the decision is unambiguous.
 */
export function consentText(co: ChangeOrder, outcome: "approved" | "declined", signerName: string): string {
  const money = formatMoney(co.pricing.delta_minor, co.currency, { signed: true });
  const total = formatMoney(co.pricing.new_total_minor, co.currency);
  const days = formatDays(co.timeline.delta_days).toLowerCase();
  if (outcome === "approved") {
    return "I, " + signerName.trim() + ", approve change order " + co.number + " (\"" + co.title + "\") from " + co.originator.name + " for the engagement \"" + co.engagement.title + "\". This changes the price by " + money + " to a new total of " + total + " and the schedule by " + days + ". I am authorised to approve this change, and I agree that this decision is recorded as a signed CommitRail receipt.";
  }
  return "I, " + signerName.trim() + ", decline change order " + co.number + " (\"" + co.title + "\") from " + co.originator.name + " for the engagement \"" + co.engagement.title + "\". The proposed change of " + money + " and " + days + " is not accepted, and I agree that this decision is recorded as a signed CommitRail receipt.";
}

export interface ReceiptInput {
  id: string;
  number: string;
  changeOrder: ChangeOrder;
  outcome: "approved" | "declined";
  decidedAt: string;
  method: Decision["method"];
  signer: { name: string; email: string; title?: string | null };
  typedName: string;
  reason?: string | null;
  linkId?: string | null;
  userAgent?: string | null;
  witness: { name: string; publicKey: string };
  issuedAt: string;
}

export function buildReceipt(input: ReceiptInput): Unsigned<Receipt> {
  const text = consentText(input.changeOrder, input.outcome, input.signer.name);
  return {
    crp: CRP_VERSION,
    type: "crp.receipt.v1",
    id: input.id,
    number: input.number,
    change_order: input.changeOrder,
    change_order_sha256: documentSha256(input.changeOrder),
    decision: {
      outcome: input.outcome,
      decided_at: input.decidedAt,
      method: input.method,
      signer: { name: input.signer.name.trim(), email: input.signer.email.trim().toLowerCase(), title: input.signer.title?.trim() || null },
      typed_name: input.typedName.trim(),
      consent: { text, sha256: sha256Hex(text) },
      reason: input.reason?.trim() || null
    },
    evidence: { link_id: input.linkId ?? null, user_agent_sha256: input.userAgent ? sha256Hex(input.userAgent) : null },
    witness: { name: input.witness.name, key_id: keyIdFor(input.witness.publicKey), public_key: input.witness.publicKey },
    issued_at: input.issuedAt
  };
}
