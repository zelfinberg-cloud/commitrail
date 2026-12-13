import { CRP_VERSION, LIMITS } from "./constants.js";
import { keyIdFor } from "./keys.js";
import { addDays } from "./money.js";
import type { ChangeOrder, ChangeOrderDraft, LineItem, Unsigned } from "./types.js";
import { deterministicUuid } from "./hash.js";

export function lineAmount(kind: LineItem["kind"], quantity: number, unit: number): number {
  const v = quantity * unit;
  return kind === "remove" ? -v : v;
}

/**
 * Builds an unsigned CRP-1 change order from a draft. All money is integer minor units; line amounts,
 * the delta, the new total and the new due date are computed here, never trusted from input.
 */
export function buildChangeOrder(draft: ChangeOrderDraft, originatorPublicKey: string): Unsigned<ChangeOrder> {
  const items: LineItem[] = draft.line_items.map((li, i) => ({
    id: li.id ?? deterministicUuid(draft.id + ":line:" + i),
    kind: li.kind,
    description: li.description.trim(),
    quantity: li.quantity,
    unit_amount_minor: li.unit_amount_minor,
    amount_minor: lineAmount(li.kind, li.quantity, li.unit_amount_minor)
  }));
  const delta = items.reduce((s, li) => s + li.amount_minor, 0);
  return {
    crp: CRP_VERSION,
    type: "crp.change_order.v1",
    id: draft.id,
    number: draft.number,
    sequence: draft.sequence,
    engagement: { ...draft.engagement },
    parent_sha256: draft.parent_sha256,
    originator: { org_id: draft.originator.org_id, name: draft.originator.name.trim(), key_id: keyIdFor(originatorPublicKey), public_key: originatorPublicKey },
    counterparty: { name: draft.counterparty.name.trim(), organization: draft.counterparty.organization.trim(), email: draft.counterparty.email.trim().toLowerCase() },
    title: draft.title.trim(),
    summary: draft.summary.trim(),
    currency: draft.currency,
    line_items: items,
    pricing: { previous_total_minor: draft.previous_total_minor, delta_minor: delta, new_total_minor: draft.previous_total_minor + delta },
    timeline: {
      previous_due_date: draft.previous_due_date,
      delta_days: draft.delta_days,
      new_due_date: draft.previous_due_date ? addDays(draft.previous_due_date, draft.delta_days) : null
    },
    terms: draft.terms.trim(),
    issued_at: draft.issued_at,
    expires_at: draft.expires_at
  };
}

export { LIMITS };
