import { CURRENCIES, DECISION_METHODS, LIMITS, LINE_ITEM_KINDS, OUTCOMES } from "./constants.js";
import { lineAmount } from "./change-order.js";
import { dayNumber, isUtcTimestamp } from "./money.js";

export interface Issue { path: string; code: string; message: string }

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => !!v && typeof v === "object" && !Array.isArray(v);
const HEX64 = /^[0-9a-f]{64}$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const KEY_ID = /^ed25519:[0-9a-f]{16}$/;
const B64_32 = /^[A-Za-z0-9_-]{43}$/;
const B64_64 = /^[A-Za-z0-9_-]{86}$/;
const EMAIL = /^[^\s@]{1,64}@[^\s@]{1,190}\.[^\s@]{2,}$/;

class V {
  issues: Issue[] = [];
  add(path: string, code: string, message: string) { this.issues.push({ path, code, message }); }
  keys(o: Obj, path: string, allowed: string[], required: string[] = allowed) {
    for (const k of required) if (!(k in o)) this.add(path + "." + k, "REQUIRED", "Missing required property.");
    for (const k of Object.keys(o)) if (!allowed.includes(k)) this.add(path + "." + k, "UNKNOWN_PROPERTY", "Unknown property.");
  }
  str(v: unknown, path: string, opts: { min?: number; max?: number; re?: RegExp; nullable?: boolean } = {}): v is string {
    if (v === null && opts.nullable) return true;
    if (typeof v !== "string") { this.add(path, "TYPE", "Expected a string."); return false; }
    if (v.length < (opts.min ?? 0)) this.add(path, "TOO_SHORT", "Must be at least " + (opts.min ?? 0) + " characters.");
    if (v.length > (opts.max ?? LIMITS.maxText)) this.add(path, "TOO_LONG", "Must be at most " + (opts.max ?? LIMITS.maxText) + " characters.");
    if (opts.re && !opts.re.test(v)) this.add(path, "FORMAT", "Invalid format.");
    return true;
  }
  int(v: unknown, path: string, min: number, max: number): v is number {
    if (typeof v !== "number" || !Number.isSafeInteger(v)) { this.add(path, "TYPE", "Expected an integer."); return false; }
    if (v < min || v > max) { this.add(path, "RANGE", "Must be between " + min + " and " + max + "."); return false; }
    return true;
  }
  ts(v: unknown, path: string) { if (!isUtcTimestamp(v)) this.add(path, "FORMAT", "Expected an RFC 3339 UTC timestamp (YYYY-MM-DDTHH:MM:SSZ)."); }
  date(v: unknown, path: string, nullable = false) {
    if (v === null && nullable) return;
    if (typeof v !== "string" || dayNumber(v) === null) this.add(path, "FORMAT", "Expected a calendar date (YYYY-MM-DD).");
  }
  oneOf(v: unknown, path: string, values: readonly string[]) { if (typeof v !== "string" || !values.includes(v)) this.add(path, "ENUM", "Must be one of " + values.join(", ") + "."); }
  sig(v: unknown, path: string) {
    if (!isObj(v)) return this.add(path, "TYPE", "Expected a signature object.");
    this.keys(v, path, ["algorithm", "encoding", "value"]);
    if (v.algorithm !== "Ed25519") this.add(path + ".algorithm", "ENUM", "Must be Ed25519.");
    if (v.encoding !== "base64url") this.add(path + ".encoding", "ENUM", "Must be base64url.");
    this.str(v.value, path + ".value", { re: B64_64 });
  }
}

/** Structural validation of a CRP-1 change order (schema-equivalent). Arithmetic is checked separately. */
export function validateChangeOrderShape(input: unknown, opts: { allowUnsigned?: boolean } = {}): Issue[] {
  const path = "$";
  const v = new V();
  if (!isObj(input)) { v.add(path, "TYPE", "Change order must be a JSON object."); return v.issues; }
  const co = input;
  const fields = ["crp", "type", "id", "number", "sequence", "engagement", "parent_sha256", "originator", "counterparty", "title", "summary", "currency", "line_items", "pricing", "timeline", "terms", "issued_at", "expires_at", "signature"];
  v.keys(co, path, fields, opts.allowUnsigned ? fields.filter((k) => k !== "signature") : fields);
  if (co.crp !== "1.0") v.add(path + ".crp", "UNSUPPORTED_VERSION", "Only CRP 1.0 is supported.");
  if (co.type !== "crp.change_order.v1") v.add(path + ".type", "WRONG_TYPE", "Expected crp.change_order.v1.");
  v.str(co.id, path + ".id", { re: UUID });
  v.str(co.number, path + ".number", { min: 1, max: 40 });
  v.int(co.sequence, path + ".sequence", 1, 1_000_000);
  if (!isObj(co.engagement)) v.add(path + ".engagement", "TYPE", "Expected an object.");
  else {
    const e = co.engagement;
    v.keys(e, path + ".engagement", ["id", "title", "baseline_reference", "baseline_sha256", "baseline_total_minor"]);
    v.str(e.id, path + ".engagement.id", { re: UUID });
    v.str(e.title, path + ".engagement.title", { min: 1, max: LIMITS.maxTitle });
    v.str(e.baseline_reference, path + ".engagement.baseline_reference", { min: 1, max: 120 });
    v.str(e.baseline_sha256, path + ".engagement.baseline_sha256", { re: HEX64, nullable: true });
    v.int(e.baseline_total_minor, path + ".engagement.baseline_total_minor", 0, LIMITS.maxAmountMinor);
  }
  v.str(co.parent_sha256, path + ".parent_sha256", { re: HEX64, nullable: true });
  if (!isObj(co.originator)) v.add(path + ".originator", "TYPE", "Expected an object.");
  else {
    v.keys(co.originator, path + ".originator", ["org_id", "name", "key_id", "public_key"]);
    v.str(co.originator.org_id, path + ".originator.org_id", { re: UUID });
    v.str(co.originator.name, path + ".originator.name", { min: 1, max: LIMITS.maxName });
    v.str(co.originator.key_id, path + ".originator.key_id", { re: KEY_ID });
    v.str(co.originator.public_key, path + ".originator.public_key", { re: B64_32 });
  }
  if (!isObj(co.counterparty)) v.add(path + ".counterparty", "TYPE", "Expected an object.");
  else {
    v.keys(co.counterparty, path + ".counterparty", ["name", "organization", "email"]);
    v.str(co.counterparty.name, path + ".counterparty.name", { min: 1, max: LIMITS.maxName });
    v.str(co.counterparty.organization, path + ".counterparty.organization", { max: LIMITS.maxName });
    v.str(co.counterparty.email, path + ".counterparty.email", { re: EMAIL, max: 254 });
  }
  v.str(co.title, path + ".title", { min: 1, max: LIMITS.maxTitle });
  v.str(co.summary, path + ".summary", { max: LIMITS.maxText });
  v.oneOf(co.currency, path + ".currency", CURRENCIES);
  if (!Array.isArray(co.line_items)) v.add(path + ".line_items", "TYPE", "Expected an array.");
  else {
    if (co.line_items.length < 1 || co.line_items.length > LIMITS.maxLineItems) v.add(path + ".line_items", "RANGE", "Between 1 and " + LIMITS.maxLineItems + " line items are required.");
    co.line_items.forEach((li, i) => {
      const p = path + ".line_items[" + i + "]";
      if (!isObj(li)) return v.add(p, "TYPE", "Expected an object.");
      v.keys(li, p, ["id", "kind", "description", "quantity", "unit_amount_minor", "amount_minor"]);
      v.str(li.id, p + ".id", { re: UUID });
      v.oneOf(li.kind, p + ".kind", LINE_ITEM_KINDS);
      v.str(li.description, p + ".description", { min: 1, max: 500 });
      v.int(li.quantity, p + ".quantity", 1, LIMITS.maxQuantity);
      v.int(li.unit_amount_minor, p + ".unit_amount_minor", li.kind === "change" ? -LIMITS.maxAmountMinor : 0, LIMITS.maxAmountMinor);
      v.int(li.amount_minor, p + ".amount_minor", -LIMITS.maxAmountMinor, LIMITS.maxAmountMinor);
    });
  }
  if (!isObj(co.pricing)) v.add(path + ".pricing", "TYPE", "Expected an object.");
  else {
    v.keys(co.pricing, path + ".pricing", ["previous_total_minor", "delta_minor", "new_total_minor"]);
    v.int(co.pricing.previous_total_minor, path + ".pricing.previous_total_minor", 0, LIMITS.maxAmountMinor);
    v.int(co.pricing.delta_minor, path + ".pricing.delta_minor", -LIMITS.maxAmountMinor, LIMITS.maxAmountMinor);
    v.int(co.pricing.new_total_minor, path + ".pricing.new_total_minor", 0, LIMITS.maxAmountMinor);
  }
  if (!isObj(co.timeline)) v.add(path + ".timeline", "TYPE", "Expected an object.");
  else {
    v.keys(co.timeline, path + ".timeline", ["previous_due_date", "delta_days", "new_due_date"]);
    v.date(co.timeline.previous_due_date, path + ".timeline.previous_due_date", true);
    v.int(co.timeline.delta_days, path + ".timeline.delta_days", -3650, 3650);
    v.date(co.timeline.new_due_date, path + ".timeline.new_due_date", true);
  }
  v.str(co.terms, path + ".terms", { max: LIMITS.maxText });
  v.ts(co.issued_at, path + ".issued_at");
  v.ts(co.expires_at, path + ".expires_at");
  if ("signature" in co) v.sig(co.signature, path + ".signature");
  return v.issues;
}

/** Arithmetic and temporal consistency of a structurally valid change order. */
export function checkChangeOrderMath(co: Obj): Issue[] {
  const out: Issue[] = [];
  const items = (co.line_items as Obj[]) ?? [];
  let sum = 0;
  items.forEach((li, i) => {
    const expected = lineAmount(li.kind as "add", li.quantity as number, li.unit_amount_minor as number);
    if (li.amount_minor !== expected) out.push({ path: "$.line_items[" + i + "].amount_minor", code: "LINE_AMOUNT_MISMATCH", message: "Line amount must equal quantity x unit amount (negated for removals); expected " + expected + "." });
    sum += li.amount_minor as number;
  });
  const p = co.pricing as Obj;
  if (p.delta_minor !== sum) out.push({ path: "$.pricing.delta_minor", code: "DELTA_MISMATCH", message: "Delta must equal the sum of line amounts (" + sum + ")." });
  if ((p.previous_total_minor as number) + (p.delta_minor as number) !== p.new_total_minor) out.push({ path: "$.pricing.new_total_minor", code: "TOTAL_MISMATCH", message: "New total must equal previous total plus delta." });
  const e = co.engagement as Obj;
  if (co.parent_sha256 === null && p.previous_total_minor !== e.baseline_total_minor) out.push({ path: "$.pricing.previous_total_minor", code: "BASELINE_MISMATCH", message: "The first change order must start from the engagement baseline total." });
  const t = co.timeline as Obj;
  if ((t.previous_due_date === null) !== (t.new_due_date === null)) out.push({ path: "$.timeline", code: "TIMELINE_INCOMPLETE", message: "Previous and new due dates must both be set or both be null." });
  else if (t.previous_due_date !== null) {
    const a = dayNumber(t.previous_due_date as string);
    const b = dayNumber(t.new_due_date as string);
    if (a !== null && b !== null && b - a !== t.delta_days) out.push({ path: "$.timeline.new_due_date", code: "TIMELINE_MISMATCH", message: "New due date must be previous due date plus delta_days." });
  } else if (t.delta_days !== 0) out.push({ path: "$.timeline.delta_days", code: "TIMELINE_MISMATCH", message: "delta_days must be 0 when no due date is set." });
  if (Date.parse(co.expires_at as string) <= Date.parse(co.issued_at as string)) out.push({ path: "$.expires_at", code: "EXPIRY_BEFORE_ISSUE", message: "expires_at must be after issued_at." });
  return out;
}

/** Structural validation of a CRP-1 receipt envelope (the embedded change order is validated separately). */
export function validateReceiptShape(input: unknown): Issue[] {
  const v = new V();
  if (!isObj(input)) { v.add("$", "TYPE", "Receipt must be a JSON object."); return v.issues; }
  const r = input;
  v.keys(r, "$", ["crp", "type", "id", "number", "change_order", "change_order_sha256", "decision", "evidence", "witness", "issued_at", "signature"]);
  if (r.crp !== "1.0") v.add("$.crp", "UNSUPPORTED_VERSION", "Only CRP 1.0 is supported.");
  if (r.type !== "crp.receipt.v1") v.add("$.type", "WRONG_TYPE", "Expected crp.receipt.v1.");
  v.str(r.id, "$.id", { re: UUID });
  v.str(r.number, "$.number", { min: 1, max: 40 });
  v.str(r.change_order_sha256, "$.change_order_sha256", { re: HEX64 });
  if (!isObj(r.decision)) v.add("$.decision", "TYPE", "Expected an object.");
  else {
    const d = r.decision;
    v.keys(d, "$.decision", ["outcome", "decided_at", "method", "signer", "typed_name", "consent", "reason"]);
    v.oneOf(d.outcome, "$.decision.outcome", OUTCOMES);
    v.ts(d.decided_at, "$.decision.decided_at");
    v.oneOf(d.method, "$.decision.method", DECISION_METHODS);
    if (!isObj(d.signer)) v.add("$.decision.signer", "TYPE", "Expected an object.");
    else {
      v.keys(d.signer, "$.decision.signer", ["name", "email", "title"]);
      v.str(d.signer.name, "$.decision.signer.name", { min: 2, max: LIMITS.maxName });
      v.str(d.signer.email, "$.decision.signer.email", { re: EMAIL, max: 254 });
      v.str(d.signer.title, "$.decision.signer.title", { max: LIMITS.maxName, nullable: true });
    }
    v.str(d.typed_name, "$.decision.typed_name", { min: 2, max: LIMITS.maxName });
    if (!isObj(d.consent)) v.add("$.decision.consent", "TYPE", "Expected an object.");
    else {
      v.keys(d.consent, "$.decision.consent", ["text", "sha256"]);
      v.str(d.consent.text, "$.decision.consent.text", { min: 20, max: LIMITS.maxText });
      v.str(d.consent.sha256, "$.decision.consent.sha256", { re: HEX64 });
    }
    v.str(d.reason, "$.decision.reason", { max: 2000, nullable: true });
  }
  if (!isObj(r.evidence)) v.add("$.evidence", "TYPE", "Expected an object.");
  else {
    v.keys(r.evidence, "$.evidence", ["link_id", "user_agent_sha256"]);
    v.str(r.evidence.link_id, "$.evidence.link_id", { re: UUID, nullable: true });
    v.str(r.evidence.user_agent_sha256, "$.evidence.user_agent_sha256", { re: HEX64, nullable: true });
  }
  if (!isObj(r.witness)) v.add("$.witness", "TYPE", "Expected an object.");
  else {
    v.keys(r.witness, "$.witness", ["name", "key_id", "public_key"]);
    v.str(r.witness.name, "$.witness.name", { min: 1, max: LIMITS.maxName });
    v.str(r.witness.key_id, "$.witness.key_id", { re: KEY_ID });
    v.str(r.witness.public_key, "$.witness.public_key", { re: B64_32 });
  }
  v.ts(r.issued_at, "$.issued_at");
  v.sig(r.signature, "$.signature");
  if (!isObj(r.change_order)) v.add("$.change_order", "TYPE", "Expected the signed change order object.");
  return v.issues;
}
