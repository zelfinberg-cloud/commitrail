import { getSession } from "./auth";
import { getRepository } from "./context";
import type { Organization, Repository } from "./repository";
import { HttpError, requireSameOrigin } from "./security/http";
import { authenticateToken, type Scope } from "./services/api-tokens";

/** Session (browser, CSRF-checked for mutations) or scoped Bearer API token (CLI, CI, integrations). */
export async function sessionOrToken(req: Request, scope: Scope, mutation: boolean): Promise<{ repo: Repository; org: Organization; actor: string }> {
  if (req.headers.has("authorization")) {
    const repo = await getRepository();
    const key = authenticateToken(repo, req, scope);
    const org = repo.getOrganization(key.org_id);
    if (!org) throw new HttpError(401, "UNAUTHORIZED", "A valid API token is required.");
    return { repo, org, actor: "api_token:" + key.key_prefix };
  }
  if (mutation) requireSameOrigin(req);
  const s = await getSession();
  if (!s) throw new HttpError(401, "UNAUTHENTICATED", "Sign-in or an API token is required.");
  return { repo: s.repo, org: s.org, actor: "user:" + s.user.id };
}

export const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

export function requireUuid(id: string, what = "resource"): string {
  if (!UUID_RE.test(id)) throw new HttpError(404, "NOT_FOUND", "Unknown " + what + ".");
  return id;
}
