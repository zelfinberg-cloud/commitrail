import { buildReceipt, documentSha256, signReceipt, verifyReceipt, type ChangeOrder, type Receipt } from "@crp-protocol/spec";
import type { ChangeOrderRow, Organization, ReceiptRow, Repository, ShareLinkRow } from "../repository";
import { newId, nowIso, sha256 } from "../security/crypto";
import { HttpError } from "../security/http";
import { appendAudit } from "./audit";
import { displayStatus, engagementState } from "./change-orders";
import { ensureWitness } from "./keys";

const TOKEN_RE = /^[A-Za-z0-9_-]{20,128}$/;
const EMAIL = /^[^\s@]{1,64}@[^\s@]{1,190}\.[^\s@]{2,}$/;
const norm = (s: string) => s.normalize("NFC").trim().replace(/\s+/g, " ").toLowerCase();

export type PortalState = "open" | "approved" | "declined" | "expired" | "withdrawn" | "superseded" | "link_expired";

export interface PortalView {
  link: ShareLinkRow;
  co: ChangeOrderRow;
  doc: ChangeOrder;
  org: Organization;
  receipt: ReceiptRow | null;
  state: PortalState;
}

/** Resolves a share token (only its SHA-256 is stored). Unknown and revoked tokens are indistinguishable (404). */
export function resolveToken(repo: Repository, token: string): PortalView {
  const notFound = new HttpError(404, "LINK_NOT_FOUND", "This link is invalid or has been replaced by a newer one.");
  if (!TOKEN_RE.test(token)) throw notFound;
  const link = repo.getShareLinkByHash(sha256(token));
  if (!link) throw notFound;
  const co = repo.getChangeOrderById(link.change_order_id);
  if (!co) throw notFound;
  const receipt = repo.getReceiptForChangeOrder(co.id);
  if (link.revoked_at && !receipt) throw notFound;
  const org = repo.getOrganization(co.org_id)!;
  const ds = displayStatus(co);
  let state: PortalState = ds === "pending" ? "open" : ds;
  if (state === "open" && Date.parse(link.expires_at) < Date.now()) state = "link_expired";
  return { link, co, doc: JSON.parse(co.document_json) as ChangeOrder, org, receipt, state };
}

export function recordOpen(repo: Repository, view: PortalView) {
  repo.touchShareLink(view.link.id, nowIso());
}

export interface DecisionInput { outcome: "approved" | "declined"; name: string; email: string; title: string | null; typedName: string; consent: boolean; reason: string | null }

export function parseDecision(body: unknown): DecisionInput {
  const b = (body && typeof body === "object" && !Array.isArray(body) ? body : {}) as Record<string, unknown>;
  const fail = (field: string, message: string): never => { throw new HttpError(422, "VALIDATION_FAILED", message, { field }); };
  const outcome = b.outcome === "approve" || b.outcome === "approved" ? "approved" : b.outcome === "decline" || b.outcome === "declined" ? "declined" : fail("outcome", "Choose approve or decline.");
  const name = typeof b.name === "string" ? b.name.trim() : "";
  if (name.length < 2 || name.length > 120) fail("name", "Enter your full name.");
  const email = typeof b.email === "string" ? b.email.trim().toLowerCase() : "";
  if (!EMAIL.test(email) || email.length > 254) fail("email", "Enter a valid email address.");
  const title = typeof b.title === "string" && b.title.trim() ? b.title.trim().slice(0, 120) : null;
  const typedName = typeof b.typed_name === "string" ? b.typed_name.trim() : "";
  if (norm(typedName) !== norm(name)) fail("typed_name", "Type your full name exactly as entered above to sign.");
  if (b.consent !== true) fail("consent", "Please confirm the statement to continue.");
  const reason = typeof b.reason === "string" && b.reason.trim() ? b.reason.trim() : null;
  if (reason && reason.length > 2000) fail("reason", "Reason must be at most 2000 characters.");
  return { outcome, name, email, title, typedName, consent: true, reason };
}

/** Records the counterparty decision as a witness-signed CRP-1 receipt. Exactly one decision per change order. */
export function decide(repo: Repository, token: string, input: DecisionInput, userAgent: string | null): { receipt: Receipt; row: ReceiptRow } {
  const out = repo.transaction((): { receipt: Receipt; row: ReceiptRow } | { stale: string; org: string } => {
    const view = resolveToken(repo, token);
    if (view.receipt) throw new HttpError(409, "ALREADY_DECIDED", "A decision has already been recorded for " + view.co.number + ".", { receipt_number: view.receipt.number });
    if (view.state === "withdrawn") throw new HttpError(410, "WITHDRAWN", "This change order was withdrawn by " + view.org.name + ".");
    if (view.state === "expired") throw new HttpError(410, "CHANGE_ORDER_EXPIRED", "This change order expired; ask " + view.org.name + " for a new one.");
    if (view.state === "link_expired") throw new HttpError(410, "LINK_EXPIRED", "This link has expired; ask " + view.org.name + " for a new one.");
    if (view.state === "superseded") throw new HttpError(409, "STALE_CHANGE_ORDER", "This change order is out of date because another change was approved first.");
    const now = nowIso();
    if (input.outcome === "approved") {
      const eng = repo.getEngagement(view.co.org_id, view.co.engagement_id)!;
      if (engagementState(repo, eng).head !== view.doc.parent_sha256) {
        repo.setChangeOrderStatus(view.co.id, "superseded", null);
        return { stale: view.co.id, org: view.org.name };
      }
    }
    const witness = ensureWitness(repo);
    const existing = repo.listReceipts(view.co.org_id).map((r) => r.number);
    const all = existing.reduce((m, n) => Math.max(m, Number(/(\d+)$/.exec(n)?.[1] ?? 0)), 0);
    const number = "CR-" + String(repo.nextCounter("global", "receipt", Math.max(all + 1, 1))).padStart(6, "0");
    const receipt = signReceipt(buildReceipt({
      id: newId(), number, changeOrder: view.doc, outcome: input.outcome, decidedAt: now, method: "share_link",
      signer: { name: input.name, email: input.email, title: input.title }, typedName: input.typedName, reason: input.reason,
      linkId: view.link.id, userAgent, witness: { name: witness.name, publicKey: witness.public_key }, issuedAt: now
    }), witness.private_key);
    const check = verifyReceipt(receipt);
    if (!check.ok) throw new HttpError(500, "RECEIPT_SELF_CHECK_FAILED", "Receipt failed self-verification.");
    const row: ReceiptRow = { id: receipt.id, org_id: view.co.org_id, change_order_id: view.co.id, number, outcome: input.outcome, document_json: JSON.stringify(receipt), document_sha256: documentSha256(receipt), created_at: now };
    repo.insertReceipt(row);
    repo.setChangeOrderStatus(view.co.id, input.outcome, now);
    if (input.outcome === "approved") {
      // Siblings issued against the previous head can no longer be approved: mark them superseded now.
      for (const sib of repo.listChangeOrdersForEngagement(view.co.engagement_id)) {
        if (sib.id !== view.co.id && sib.status === "pending" && sib.parent_sha256 === view.doc.parent_sha256) repo.setChangeOrderStatus(sib.id, "superseded", null);
      }
    }
    appendAudit(repo, { orgId: view.co.org_id, actor: "counterparty:" + sha256(input.email).slice(0, 12), type: "change_order." + input.outcome, resourceType: "change_order", resourceId: view.co.id, metadata: { receipt: number } }, now);
    return { receipt, row };
  });
  // The superseded status is committed before failing closed, so the stale link stays dead.
  if ("stale" in out) throw new HttpError(409, "STALE_CHANGE_ORDER", "This change order is out of date because another change was approved first. " + out.org + " needs to reissue it.");
  return out;
}
