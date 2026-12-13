import type { ApiKey, Repository } from "../repository";
import { HttpError } from "../security/http";
import { newId, nowIso, randomToken, sha256, timingSafeEqualHex } from "../security/crypto";
import { appendAudit } from "./audit";

export const TOKEN_SCOPES = ["change_orders:read", "change_orders:write", "receipts:read", "keys:read"] as const;
export type Scope = (typeof TOKEN_SCOPES)[number];
const PREFIX = "crp_live_";

/** Creates a scoped API token: crp_live_ + 32 base64url chars. Shown once; only SHA-256 is stored. */
export function createApiToken(repo: Repository, orgId: string, input: { name: string; scopes: string[]; expiresInDays?: number | null }, actor: string): { token: string; key: ApiKey } {
  const name = input.name.trim();
  if (!name || name.length > 80) throw new HttpError(422, "INVALID_NAME", "Token name must be 1-80 characters.");
  if (!input.scopes.length || input.scopes.some((s) => !(TOKEN_SCOPES as readonly string[]).includes(s))) throw new HttpError(422, "INVALID_SCOPES", "Choose one or more valid scopes.");
  const days = input.expiresInDays === undefined ? 90 : input.expiresInDays;
  if (days !== null && (!Number.isSafeInteger(days) || days < 1 || days > 365)) throw new HttpError(422, "INVALID_EXPIRY", "Expiry must be between 1 and 365 days.");
  const secret = randomToken(24);
  const token = PREFIX + secret;
  const now = nowIso();
  const key: ApiKey = { id: newId(), org_id: orgId, key_prefix: secret.slice(0, 8), key_hash: sha256(token), scopes: [...new Set(input.scopes)].sort(), name, expires_at: days === null ? null : new Date(Date.now() + days * 86_400_000).toISOString(), last_used_at: null, revoked_at: null, created_at: now };
  repo.transaction(() => {
    repo.insertApiKey(key);
    appendAudit(repo, { orgId, actor, type: "api_token.created", resourceType: "api_key", resourceId: key.id, metadata: { prefix: key.key_prefix, scopes: key.scopes.join(" ") } }, now);
  });
  return { token, key };
}

/** Authenticates a Bearer API token and enforces a scope. Uniform 401 for any invalid token. */
export function authenticateToken(repo: Repository, req: Request, scope: Scope): ApiKey {
  const header = req.headers.get("authorization") ?? "";
  const m = /^Bearer (crp_live_[A-Za-z0-9_-]{32})$/.exec(header);
  const unauthorized = new HttpError(401, "UNAUTHORIZED", "A valid API token is required.");
  if (!m) throw unauthorized;
  const token = m[1]!;
  const key = repo.getApiKeyByPrefix(token.slice(PREFIX.length, PREFIX.length + 8));
  if (!key || !timingSafeEqualHex(key.key_hash, sha256(token))) throw unauthorized;
  if (key.revoked_at || (key.expires_at && Date.parse(key.expires_at) <= Date.now())) throw unauthorized;
  if (!key.scopes.includes(scope)) throw new HttpError(403, "INSUFFICIENT_SCOPE", "This token lacks the " + scope + " scope.");
  repo.touchApiKey(key.id, nowIso());
  return key;
}

export const publicApiKey = (k: ApiKey) => ({ id: k.id, name: k.name, prefix: "crp_live_" + k.key_prefix, scopes: k.scopes, expires_at: k.expires_at, last_used_at: k.last_used_at, revoked_at: k.revoked_at, created_at: k.created_at });
