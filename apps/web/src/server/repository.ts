import type { DatabaseSync } from "node:sqlite";

export type Plan = "free" | "solo" | "studio" | "agency" | "network";
export type ChangeOrderStatus = "pending" | "approved" | "declined" | "superseded" | "withdrawn";

export interface Organization { id: string; name: string; slug: string; location: string | null; contact_email: string | null; plan: Plan; created_at: string }
export interface User { id: string; org_id: string; email: string; name: string; role: "owner" | "admin" | "member"; created_at: string }
export interface SigningKeyRow { id: string; org_id: string; key_id: string; public_key: string; private_key_enc: string; status: "active" | "retired" | "revoked"; created_at: string; revoked_at: string | null }
export interface WitnessKeyRow { key_id: string; name: string; org_id: string; public_key: string; private_key_enc: string; status: "active" | "retired" | "revoked"; created_at: string }
export interface EngagementRow { id: string; org_id: string; title: string; client_name: string; client_organization: string; client_email: string; baseline_reference: string; baseline_total_minor: number; currency: string; due_date: string | null; created_at: string }
export interface ChangeOrderRow { id: string; org_id: string; engagement_id: string; number: string; sequence: number; status: ChangeOrderStatus; title: string; currency: string; delta_minor: number; new_total_minor: number; delta_days: number; document_json: string; document_sha256: string; parent_sha256: string | null; issued_at: string; expires_at: string; decided_at: string | null; created_at: string }
export interface ShareLinkRow { id: string; change_order_id: string; token_sha256: string; created_at: string; expires_at: string; revoked_at: string | null; first_opened_at: string | null; last_opened_at: string | null; open_count: number }
export interface ReceiptRow { id: string; org_id: string; change_order_id: string; number: string; outcome: "approved" | "declined"; document_json: string; document_sha256: string; created_at: string }
export interface ApiKey { id: string; org_id: string; key_prefix: string; key_hash: string; scopes: string[]; name: string; expires_at: string | null; last_used_at: string | null; revoked_at: string | null; created_at: string }
export interface Subscription { id: string; org_id: string; paddle_customer_id: string | null; paddle_subscription_id: string; paddle_price_id: string | null; status: string; current_period_end: string | null; cancel_at_period_end: boolean; last_event_occurred_at: string | null; updated_at: string }
export interface AuditEvent { id: string; org_id: string | null; actor: string; type: string; resource_type: string; resource_id: string; metadata: Record<string, string | number | boolean | null>; created_at: string }

/** Storage boundary. The SQLite adapter ships today; a Postgres adapter can implement the same interface. */
export interface Repository {
  transaction<T>(fn: () => T): T;
  insertOrganization(o: Organization): void;
  getOrganization(id: string): Organization | null;
  setOrganizationPlan(id: string, plan: Plan): void;
  insertUser(u: User): void;
  getOwner(orgId: string): User | null;
  insertSigningKey(k: SigningKeyRow): void;
  listSigningKeys(orgId: string): SigningKeyRow[];
  activeSigningKey(orgId: string): SigningKeyRow | null;
  insertWitnessKey(k: WitnessKeyRow): void;
  activeWitnessKey(): WitnessKeyRow | null;
  listWitnessKeys(): WitnessKeyRow[];
  insertEngagement(e: EngagementRow): void;
  getEngagement(orgId: string, id: string): EngagementRow | null;
  listEngagements(orgId: string): EngagementRow[];
  insertChangeOrder(c: ChangeOrderRow): void;
  getChangeOrder(orgId: string, id: string): ChangeOrderRow | null;
  getChangeOrderById(id: string): ChangeOrderRow | null;
  listChangeOrders(orgId: string): ChangeOrderRow[];
  listChangeOrdersForEngagement(engagementId: string): ChangeOrderRow[];
  setChangeOrderStatus(id: string, status: ChangeOrderStatus, decidedAt: string | null): void;
  insertShareLink(l: ShareLinkRow): void;
  getShareLinkByHash(hash: string): ShareLinkRow | null;
  listShareLinks(changeOrderId: string): ShareLinkRow[];
  revokeShareLinks(changeOrderId: string, at: string): void;
  touchShareLink(id: string, at: string): void;
  insertReceipt(r: ReceiptRow): void;
  getReceiptForChangeOrder(changeOrderId: string): ReceiptRow | null;
  listReceipts(orgId: string): ReceiptRow[];
  nextCounter(scope: string, name: string, start: number): number;
  insertApiKey(k: ApiKey): void;
  listApiKeys(orgId: string): ApiKey[];
  getApiKeyByPrefix(prefix: string): ApiKey | null;
  revokeApiKey(orgId: string, id: string, at: string): boolean;
  touchApiKey(id: string, at: string): void;
  getSubscription(orgId: string): Subscription | null;
  getSubscriptionByPaddleId(id: string): Subscription | null;
  upsertSubscription(s: Subscription): void;
  insertWebhookEvent(e: { event_id: string; event_type: string; occurred_at: string; received_at: string }): boolean;
  completeWebhookEvent(id: string, status: string, detail: string): void;
  insertAudit(e: AuditEvent): void;
  listAudit(orgId: string, limit: number): AuditEvent[];
}

type Row = Record<string, unknown>;
const plain = <T>(r: unknown): T => ({ ...(r as Row) }) as T;

export class SqliteRepository implements Repository {
  private depth = 0;
  constructor(private readonly db: DatabaseSync) {}

  transaction<T>(fn: () => T): T {
    if (this.depth > 0) return fn();
    this.db.exec("BEGIN IMMEDIATE");
    this.depth++;
    try {
      const out = fn();
      this.db.exec("COMMIT");
      return out;
    } catch (e) {
      this.db.exec("ROLLBACK");
      throw e;
    } finally {
      this.depth--;
    }
  }
  private one<T>(sql: string, ...p: (string | number | null)[]): T | null {
    const r = this.db.prepare(sql).get(...p);
    return r ? plain<T>(r) : null;
  }
  private many<T>(sql: string, ...p: (string | number | null)[]): T[] {
    return this.db.prepare(sql).all(...p).map((r) => plain<T>(r));
  }
  private run(sql: string, ...p: (string | number | null)[]) {
    return this.db.prepare(sql).run(...p);
  }

  insertOrganization(o: Organization) { this.run("INSERT INTO organizations (id,name,slug,location,contact_email,plan,created_at) VALUES (?,?,?,?,?,?,?)", o.id, o.name, o.slug, o.location, o.contact_email, o.plan, o.created_at); }
  getOrganization(id: string) { return this.one<Organization>("SELECT * FROM organizations WHERE id = ?", id); }
  setOrganizationPlan(id: string, plan: Plan) { this.run("UPDATE organizations SET plan = ? WHERE id = ?", plan, id); }
  insertUser(u: User) { this.run("INSERT INTO users (id,org_id,email,name,role,created_at) VALUES (?,?,?,?,?,?)", u.id, u.org_id, u.email, u.name, u.role, u.created_at); }
  getOwner(orgId: string) { return this.one<User>("SELECT * FROM users WHERE org_id = ? AND role = 'owner' ORDER BY created_at LIMIT 1", orgId); }

  insertSigningKey(k: SigningKeyRow) { this.run("INSERT INTO signing_keys (id,org_id,key_id,public_key,private_key_enc,status,created_at,revoked_at) VALUES (?,?,?,?,?,?,?,?)", k.id, k.org_id, k.key_id, k.public_key, k.private_key_enc, k.status, k.created_at, k.revoked_at); }
  listSigningKeys(orgId: string) { return this.many<SigningKeyRow>("SELECT * FROM signing_keys WHERE org_id = ? ORDER BY created_at", orgId); }
  activeSigningKey(orgId: string) { return this.one<SigningKeyRow>("SELECT * FROM signing_keys WHERE org_id = ? AND status = 'active' ORDER BY created_at DESC LIMIT 1", orgId); }
  insertWitnessKey(k: WitnessKeyRow) { this.run("INSERT INTO witness_keys (key_id,name,org_id,public_key,private_key_enc,status,created_at) VALUES (?,?,?,?,?,?,?)", k.key_id, k.name, k.org_id, k.public_key, k.private_key_enc, k.status, k.created_at); }
  activeWitnessKey() { return this.one<WitnessKeyRow>("SELECT * FROM witness_keys WHERE status = 'active' ORDER BY created_at DESC LIMIT 1"); }
  listWitnessKeys() { return this.many<WitnessKeyRow>("SELECT * FROM witness_keys ORDER BY created_at"); }

  insertEngagement(e: EngagementRow) { this.run("INSERT INTO engagements (id,org_id,title,client_name,client_organization,client_email,baseline_reference,baseline_total_minor,currency,due_date,created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)", e.id, e.org_id, e.title, e.client_name, e.client_organization, e.client_email, e.baseline_reference, e.baseline_total_minor, e.currency, e.due_date, e.created_at); }
  getEngagement(orgId: string, id: string) { return this.one<EngagementRow>("SELECT * FROM engagements WHERE org_id = ? AND id = ?", orgId, id); }
  listEngagements(orgId: string) { return this.many<EngagementRow>("SELECT * FROM engagements WHERE org_id = ? ORDER BY created_at", orgId); }

  insertChangeOrder(c: ChangeOrderRow) { this.run("INSERT INTO change_orders (id,org_id,engagement_id,number,sequence,status,title,currency,delta_minor,new_total_minor,delta_days,document_json,document_sha256,parent_sha256,issued_at,expires_at,decided_at,created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)", c.id, c.org_id, c.engagement_id, c.number, c.sequence, c.status, c.title, c.currency, c.delta_minor, c.new_total_minor, c.delta_days, c.document_json, c.document_sha256, c.parent_sha256, c.issued_at, c.expires_at, c.decided_at, c.created_at); }
  getChangeOrder(orgId: string, id: string) { return this.one<ChangeOrderRow>("SELECT * FROM change_orders WHERE org_id = ? AND id = ?", orgId, id); }
  getChangeOrderById(id: string) { return this.one<ChangeOrderRow>("SELECT * FROM change_orders WHERE id = ?", id); }
  listChangeOrders(orgId: string) { return this.many<ChangeOrderRow>("SELECT * FROM change_orders WHERE org_id = ? ORDER BY issued_at DESC, number DESC", orgId); }
  listChangeOrdersForEngagement(engagementId: string) { return this.many<ChangeOrderRow>("SELECT * FROM change_orders WHERE engagement_id = ? ORDER BY sequence", engagementId); }
  setChangeOrderStatus(id: string, status: ChangeOrderStatus, decidedAt: string | null) { this.run("UPDATE change_orders SET status = ?, decided_at = ? WHERE id = ?", status, decidedAt, id); }

  insertShareLink(l: ShareLinkRow) { this.run("INSERT INTO share_links (id,change_order_id,token_sha256,created_at,expires_at,revoked_at,first_opened_at,last_opened_at,open_count) VALUES (?,?,?,?,?,?,?,?,?)", l.id, l.change_order_id, l.token_sha256, l.created_at, l.expires_at, l.revoked_at, l.first_opened_at, l.last_opened_at, l.open_count); }
  getShareLinkByHash(hash: string) { return this.one<ShareLinkRow>("SELECT * FROM share_links WHERE token_sha256 = ?", hash); }
  listShareLinks(changeOrderId: string) { return this.many<ShareLinkRow>("SELECT * FROM share_links WHERE change_order_id = ? ORDER BY created_at DESC", changeOrderId); }
  revokeShareLinks(changeOrderId: string, at: string) { this.run("UPDATE share_links SET revoked_at = ? WHERE change_order_id = ? AND revoked_at IS NULL", at, changeOrderId); }
  touchShareLink(id: string, at: string) { this.run("UPDATE share_links SET open_count = open_count + 1, last_opened_at = ?, first_opened_at = COALESCE(first_opened_at, ?) WHERE id = ?", at, at, id); }

  insertReceipt(r: ReceiptRow) { this.run("INSERT INTO receipts (id,org_id,change_order_id,number,outcome,document_json,document_sha256,created_at) VALUES (?,?,?,?,?,?,?,?)", r.id, r.org_id, r.change_order_id, r.number, r.outcome, r.document_json, r.document_sha256, r.created_at); }
  getReceiptForChangeOrder(changeOrderId: string) { return this.one<ReceiptRow>("SELECT * FROM receipts WHERE change_order_id = ?", changeOrderId); }
  listReceipts(orgId: string) { return this.many<ReceiptRow>("SELECT * FROM receipts WHERE org_id = ? ORDER BY created_at DESC", orgId); }

  nextCounter(scope: string, name: string, start: number): number {
    return this.transaction(() => {
      const cur = this.one<{ value: number }>("SELECT value FROM counters WHERE scope = ? AND name = ?", scope, name);
      const next = cur ? cur.value + 1 : start;
      this.run("INSERT INTO counters (scope,name,value) VALUES (?,?,?) ON CONFLICT(scope,name) DO UPDATE SET value = excluded.value", scope, name, next);
      return next;
    });
  }

  private apiKey(r: Row | null): ApiKey | null {
    return r ? ({ ...(r as unknown as ApiKey), scopes: String(r.scopes).split(" ").filter(Boolean) }) : null;
  }
  insertApiKey(k: ApiKey) { this.run("INSERT INTO api_keys (id,org_id,key_prefix,key_hash,scopes,name,expires_at,last_used_at,revoked_at,created_at) VALUES (?,?,?,?,?,?,?,?,?,?)", k.id, k.org_id, k.key_prefix, k.key_hash, k.scopes.join(" "), k.name, k.expires_at, k.last_used_at, k.revoked_at, k.created_at); }
  listApiKeys(orgId: string) { return this.many<Row>("SELECT * FROM api_keys WHERE org_id = ? ORDER BY created_at DESC", orgId).map((r) => this.apiKey(r)!); }
  getApiKeyByPrefix(prefix: string) { return this.apiKey(this.one<Row>("SELECT * FROM api_keys WHERE key_prefix = ?", prefix)); }
  revokeApiKey(orgId: string, id: string, at: string) { return Number(this.run("UPDATE api_keys SET revoked_at = ? WHERE org_id = ? AND id = ? AND revoked_at IS NULL", at, orgId, id).changes) > 0; }
  touchApiKey(id: string, at: string) { this.run("UPDATE api_keys SET last_used_at = ? WHERE id = ?", at, id); }

  private sub(r: Row | null): Subscription | null {
    return r ? ({ ...(r as unknown as Subscription), cancel_at_period_end: Boolean(r.cancel_at_period_end) }) : null;
  }
  getSubscription(orgId: string) { return this.sub(this.one<Row>("SELECT * FROM subscriptions WHERE org_id = ?", orgId)); }
  getSubscriptionByPaddleId(id: string) { return this.sub(this.one<Row>("SELECT * FROM subscriptions WHERE paddle_subscription_id = ?", id)); }
  upsertSubscription(s: Subscription) {
    this.run("INSERT INTO subscriptions (id,org_id,paddle_customer_id,paddle_subscription_id,paddle_price_id,status,current_period_end,cancel_at_period_end,last_event_occurred_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?) ON CONFLICT(org_id) DO UPDATE SET paddle_customer_id=excluded.paddle_customer_id, paddle_subscription_id=excluded.paddle_subscription_id, paddle_price_id=excluded.paddle_price_id, status=excluded.status, current_period_end=excluded.current_period_end, cancel_at_period_end=excluded.cancel_at_period_end, last_event_occurred_at=excluded.last_event_occurred_at, updated_at=excluded.updated_at",
      s.id, s.org_id, s.paddle_customer_id, s.paddle_subscription_id, s.paddle_price_id, s.status, s.current_period_end, s.cancel_at_period_end ? 1 : 0, s.last_event_occurred_at, s.updated_at);
  }
  insertWebhookEvent(e: { event_id: string; event_type: string; occurred_at: string; received_at: string }) {
    return Number(this.run("INSERT OR IGNORE INTO webhook_events (event_id,event_type,occurred_at,received_at) VALUES (?,?,?,?)", e.event_id, e.event_type, e.occurred_at, e.received_at).changes) > 0;
  }
  completeWebhookEvent(id: string, status: string, detail: string) { this.run("UPDATE webhook_events SET status = ?, detail = ? WHERE event_id = ?", status, detail, id); }

  insertAudit(e: AuditEvent) { this.run("INSERT INTO audit_events (id,org_id,actor,type,resource_type,resource_id,metadata,created_at) VALUES (?,?,?,?,?,?,?,?)", e.id, e.org_id, e.actor, e.type, e.resource_type, e.resource_id, JSON.stringify(e.metadata), e.created_at); }
  listAudit(orgId: string, limit: number) { return this.many<Row>("SELECT * FROM audit_events WHERE org_id = ? ORDER BY created_at DESC LIMIT ?", orgId, limit).map((r) => ({ ...(r as unknown as AuditEvent), metadata: JSON.parse(String(r.metadata)) })); }
}
