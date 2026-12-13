export const CRP_VERSION = "1.0" as const;

export const ARTIFACT_TYPES = {
  changeOrder: "crp.change_order.v1",
  receipt: "crp.receipt.v1",
  keys: "crp.keys.v1"
} as const;

export type SignedKind = "change_order" | "receipt";

/** Domain separation: the signed bytes are SEPARATOR + "\n" + JCS(artifact without signature). */
export const DOMAIN_SEPARATORS: Record<SignedKind, string> = {
  change_order: "CRP-1/change_order/v1",
  receipt: "CRP-1/receipt/v1"
};

export const CURRENCIES = ["USD", "GBP", "EUR", "AUD", "CAD", "NZD"] as const;
export type Currency = (typeof CURRENCIES)[number];

export const LINE_ITEM_KINDS = ["add", "remove", "change"] as const;
export type LineItemKind = (typeof LINE_ITEM_KINDS)[number];

export const OUTCOMES = ["approved", "declined"] as const;
export type Outcome = (typeof OUTCOMES)[number];

export const DECISION_METHODS = ["share_link", "offline", "in_person"] as const;
export type DecisionMethod = (typeof DECISION_METHODS)[number];

export const LIMITS = {
  maxLineItems: 100,
  maxQuantity: 100_000,
  maxAmountMinor: 100_000_000_000,
  maxText: 4000,
  maxTitle: 160,
  maxName: 120
} as const;
