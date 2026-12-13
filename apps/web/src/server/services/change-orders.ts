import { buildChangeOrder, documentSha256, signChangeOrder, verifyChangeOrder, CURRENCIES, LINE_ITEM_KINDS, dayNumber, type ChangeOrder, type Currency, type LineItemDraft } from "@crp-protocol/spec";
import { config } from "../config";
import type { ChangeOrderRow, EngagementRow, Organization, Plan, ReceiptRow, Repository, ShareLinkRow } from "../repository";
import { newId, nowIso, randomToken, sha256 } from "../security/crypto";
import { HttpError } from "../security/http";
import { appendAudit } from "./audit";
import { ensureOrgKey } from "./keys";

export const PLAN_ENGAGEMENTS: Record<Plan, number> = { free: 1, solo: 5, studio: 15, agency: 100, network: Number.POSITIVE_INFINITY };
const EMAIL = /^[^\s@]{1,64}@[^\s@]{1,190}\.[^\s@]{2,}$/;

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => !!v && typeof v === "object" && !Array.isArray(v);
const bad = (field: string, message: string): never => { throw new HttpError(422, "VALIDATION_FAILED", message, { field }); };
function text(v: unknown, field: string, min: number, max: number): string {
  if (typeof v !== "string") return bad(field, field + " is required.");
  const s = v.trim();
  if (s.length < min) return bad(field, field + (min > 1 ? " must be at least " + min + " characters." : " is required."));
  if (s.length > max) return bad(field, field + " must be at most " + max + " characters.");
  return s;
}
function int(v: unknown, field: string, min: number, max: number): number {
  if (typeof v !== "number" || !Number.isSafeInteger(v) || v < min || v > max) return bad(field, field + " must be a whole number between " + min + " and " + max + ".");
  return v;
}

export type DisplayStatus = ChangeOrderRow["status"] | "expired";
export const displayStatus = (c: ChangeOrderRow, now = Date.now()): DisplayStatus => (c.status === "pending" && Date.parse(c.expires_at) < now ? "expired" : c.status);

/** Current head of an engagement's approved chain: parent hash, running total, due date and next sequence. */
export function engagementState(repo: Repository, eng: EngagementRow) {
  const cos = repo.listChangeOrdersForEngagement(eng.id);
  const approved = cos.filter((c) => c.status === "approved");
  const last = approved[approved.length - 1];
  const lastDoc = last ? (JSON.parse(last.document_json) as ChangeOrder) : null;
  return {
    head: last?.document_sha256 ?? null,
    total: lastDoc ? lastDoc.pricing.new_total_minor : eng.baseline_total_minor,
    due: lastDoc ? lastDoc.timeline.new_due_date : eng.due_date,
    nextSequence: (cos[cos.length - 1]?.sequence ?? 0) + 1,
    approvedCount: approved.length,
    pendingCount: cos.filter((c) => c.status === "pending").length
  };
}

function nextNumber(repo: Repository, scope: string, name: string, existing: string[], prefix: string, pad: number): string {
  const max = existing.reduce((m, n) => Math.max(m, Number(/(\d+)$/.exec(n)?.[1] ?? 0)), 0);
  return prefix + String(repo.nextCounter(scope, name, max + 1)).padStart(pad, "0");
}

export function createShareLink(repo: Repository, co: ChangeOrderRow, actor: string, token = randomToken(32)): { token: string; url: string; link: ShareLinkRow } {
  const now = nowIso();
  const linkExpiry = Math.min(Date.parse(co.expires_at), Date.now() + config.shareLinkDays * 86_400_000);
  const link: ShareLinkRow = { id: newId(), change_order_id: co.id, token_sha256: sha256(token), created_at: now, expires_at: new Date(linkExpiry).toISOString().replace(/\.\d{3}Z$/, "Z"), revoked_at: null, first_opened_at: null, last_opened_at: null, open_count: 0 };
  repo.transaction(() => {
    repo.revokeShareLinks(co.id, now);
    repo.insertShareLink(link);
    appendAudit(repo, { orgId: co.org_id, actor, type: "share_link.created", resourceType: "change_order", resourceId: co.id, metadata: { link_id: link.id } }, now);
  });
  return { token, url: config.appUrl + "/a/" + token, link };
}

export interface CreateInput {
  engagementId: string | null;
  engagement: { title: string; client_name: string; client_organization: string; client_email: string; baseline_reference: string; baseline_total_minor: number; currency: Currency; due_date: string | null } | null;
  title: string;
  summary: string;
  terms: string;
  lineItems: LineItemDraft[];
  deltaDays: number;
  expiresInDays: number;
}

/** Validates an untrusted JSON body into a CreateInput with field-level 422 errors. */
export function parseCreateInput(body: unknown): CreateInput {
  if (!isObj(body)) return bad("body", "Request body must be a JSON object.");
  let engagement: CreateInput["engagement"] = null;
  const engagementId = typeof body.engagement_id === "string" && body.engagement_id ? body.engagement_id : null;
  if (!engagementId) {
    const e = body.engagement;
    if (!isObj(e)) return bad("engagement", "Choose an engagement or describe a new one.");
    const currency = e.currency;
    if (typeof currency !== "string" || !(CURRENCIES as readonly string[]).includes(currency)) return bad("engagement.currency", "Currency must be one of " + CURRENCIES.join(", ") + ".");
    const due = e.due_date === null || e.due_date === undefined || e.due_date === "" ? null : e.due_date;
    if (due !== null && (typeof due !== "string" || dayNumber(due) === null)) return bad("engagement.due_date", "Due date must be YYYY-MM-DD.");
    const email = text(e.client_email, "engagement.client_email", 3, 254).toLowerCase();
    if (!EMAIL.test(email)) return bad("engagement.client_email", "Enter a valid client email.");
    engagement = {
      title: text(e.title, "engagement.title", 1, 160), client_name: text(e.client_name, "engagement.client_name", 2, 120), client_organization: typeof e.client_organization === "string" ? e.client_organization.trim().slice(0, 120) : "",
      client_email: email, baseline_reference: text(e.baseline_reference, "engagement.baseline_reference", 1, 120), baseline_total_minor: int(e.baseline_total_minor, "engagement.baseline_total_minor", 0, 100_000_000_000), currency: currency as Currency, due_date: due as string | null
    };
  }
  if (!Array.isArray(body.line_items) || body.line_items.length < 1 || body.line_items.length > 100) return bad("line_items", "Add between 1 and 100 line items.");
  const lineItems: LineItemDraft[] = body.line_items.map((li, i) => {
    if (!isObj(li)) return bad("line_items." + i, "Invalid line item.");
    if (typeof li.kind !== "string" || !(LINE_ITEM_KINDS as readonly string[]).includes(li.kind)) return bad("line_items." + i + ".kind", "Line type must be add, remove or change.");
    const kind = li.kind as LineItemDraft["kind"];
    return { kind, description: text(li.description, "line_items." + i + ".description", 1, 500), quantity: int(li.quantity, "line_items." + i + ".quantity", 1, 100_000), unit_amount_minor: int(li.unit_amount_minor, "line_items." + i + ".unit_amount_minor", kind === "change" ? -100_000_000_000 : 0, 100_000_000_000) };
  });
  return {
    engagementId, engagement,
    title: text(body.title, "title", 1, 160), summary: typeof body.summary === "string" ? body.summary.trim().slice(0, 4000) : "", terms: typeof body.terms === "string" ? body.terms.trim().slice(0, 4000) : "",
    lineItems, deltaDays: int(body.delta_days ?? 0, "delta_days", -3650, 3650), expiresInDays: int(body.expires_in_days ?? 14, "expires_in_days", 1, 90)
  };
}

/** Creates, signs and stores a change order, and issues a fresh client share link. */
export function createChangeOrder(repo: Repository, org: Organization, input: CreateInput, actor: string) {
  return repo.transaction(() => {
    let eng: EngagementRow | null;
    if (input.engagementId) {
      eng = repo.getEngagement(org.id, input.engagementId);
      if (!eng) throw new HttpError(404, "NOT_FOUND", "Unknown engagement.");
    } else {
      const limit = PLAN_ENGAGEMENTS[org.plan];
      if (repo.listEngagements(org.id).length >= limit) throw new HttpError(402, "PLAN_LIMIT", "Your " + org.plan + " plan includes " + limit + " engagement" + (limit === 1 ? "" : "s") + ". Upgrade to add more.");
      const e = input.engagement!;
      eng = { id: newId(), org_id: org.id, title: e.title, client_name: e.client_name, client_organization: e.client_organization, client_email: e.client_email, baseline_reference: e.baseline_reference, baseline_total_minor: e.baseline_total_minor, currency: e.currency, due_date: e.due_date, created_at: nowIso() };
      repo.insertEngagement(eng);
      appendAudit(repo, { orgId: org.id, actor, type: "engagement.created", resourceType: "engagement", resourceId: eng.id });
    }
    const state = engagementState(repo, eng);
    if (!state.due && input.deltaDays !== 0) throw new HttpError(422, "VALIDATION_FAILED", "This engagement has no due date, so the schedule change must be 0 days.", { field: "delta_days" });
    const key = ensureOrgKey(repo, org.id);
    const now = nowIso();
    const number = nextNumber(repo, org.id, "change_order", repo.listChangeOrders(org.id).map((c) => c.number), "CO-", 4);
    const id = newId();
    const unsigned = buildChangeOrder({
      id, number, sequence: state.nextSequence,
      engagement: { id: eng.id, title: eng.title, baseline_reference: eng.baseline_reference, baseline_sha256: null, baseline_total_minor: eng.baseline_total_minor },
      parent_sha256: state.head, originator: { org_id: org.id, name: org.name },
      counterparty: { name: eng.client_name, organization: eng.client_organization, email: eng.client_email },
      title: input.title, summary: input.summary, currency: eng.currency as Currency, line_items: input.lineItems,
      previous_total_minor: state.total, previous_due_date: state.due, delta_days: input.deltaDays,
      terms: input.terms || "All other terms of the baseline agreement are unchanged.", issued_at: now,
      expires_at: new Date(Date.now() + input.expiresInDays * 86_400_000).toISOString().replace(/\.\d{3}Z$/, "Z")
    }, key.public_key);
    if (unsigned.pricing.new_total_minor < 0) throw new HttpError(422, "VALIDATION_FAILED", "The change would make the engagement total negative.", { field: "line_items" });
    const doc = signChangeOrder(unsigned, key.private_key);
    const rep = verifyChangeOrder(doc);
    if (!rep.ok) throw new HttpError(422, "INVALID_CHANGE_ORDER", "The change order failed protocol validation.", rep.checks.filter((c) => c.status === "fail"));
    const row: ChangeOrderRow = {
      id, org_id: org.id, engagement_id: eng.id, number, sequence: doc.sequence, status: "pending", title: doc.title, currency: doc.currency,
      delta_minor: doc.pricing.delta_minor, new_total_minor: doc.pricing.new_total_minor, delta_days: doc.timeline.delta_days,
      document_json: JSON.stringify(doc), document_sha256: documentSha256(doc), parent_sha256: doc.parent_sha256, issued_at: doc.issued_at, expires_at: doc.expires_at, decided_at: null, created_at: now
    };
    repo.insertChangeOrder(row);
    appendAudit(repo, { orgId: org.id, actor, type: "change_order.issued", resourceType: "change_order", resourceId: id, metadata: { number, delta_minor: row.delta_minor, currency: row.currency } }, now);
    const share = createShareLink(repo, row, actor);
    return { row, share };
  });
}

export function withdrawChangeOrder(repo: Repository, org: Organization, id: string, actor: string): ChangeOrderRow {
  return repo.transaction(() => {
    const co = repo.getChangeOrder(org.id, id);
    if (!co) throw new HttpError(404, "NOT_FOUND", "Unknown change order.");
    if (co.status !== "pending") throw new HttpError(409, "NOT_PENDING", "Only pending change orders can be withdrawn.");
    const now = nowIso();
    repo.setChangeOrderStatus(co.id, "withdrawn", null);
    repo.revokeShareLinks(co.id, now);
    appendAudit(repo, { orgId: org.id, actor, type: "change_order.withdrawn", resourceType: "change_order", resourceId: co.id }, now);
    return { ...co, status: "withdrawn" };
  });
}

export function receiptSummary(r: ReceiptRow | null) {
  return r ? { id: r.id, number: r.number, outcome: r.outcome, document_sha256: r.document_sha256, created_at: r.created_at } : null;
}

export function toApi(repo: Repository, c: ChangeOrderRow, includeDocument = false) {
  const links = repo.listShareLinks(c.id);
  const receipt = repo.getReceiptForChangeOrder(c.id);
  return {
    id: c.id, number: c.number, status: displayStatus(c), title: c.title, engagement_id: c.engagement_id, sequence: c.sequence, currency: c.currency,
    delta_minor: c.delta_minor, new_total_minor: c.new_total_minor, delta_days: c.delta_days, issued_at: c.issued_at, expires_at: c.expires_at, decided_at: c.decided_at,
    document_sha256: c.document_sha256, parent_sha256: c.parent_sha256,
    link: { active: links.some((l) => !l.revoked_at && Date.parse(l.expires_at) > Date.now()), opens: links.reduce((n, l) => n + l.open_count, 0), last_opened_at: links.map((l) => l.last_opened_at).filter(Boolean).sort().pop() ?? null },
    receipt: receiptSummary(receipt),
    ...(includeDocument ? { document: JSON.parse(c.document_json) as ChangeOrder } : {})
  };
}
