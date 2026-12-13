import { requireSession } from "@/server/auth";
import { handler, HttpError, json, readJsonBody } from "@/server/security/http";
import { createApiToken, publicApiKey } from "@/server/services/api-tokens";

export const dynamic = "force-dynamic";
export const GET = handler(async (req: Request) => {
  const { repo, org } = await requireSession(req);
  return json({ data: repo.listApiKeys(org.id).map(publicApiKey) });
});
export const POST = handler(async (req: Request) => {
  const { repo, org, user } = await requireSession(req, true);
  if (org.plan !== "agency" && org.plan !== "network" && org.plan !== "studio") throw new HttpError(402, "PLAN_REQUIRED", "API tokens are available on Studio plans and above.");
  const b = (await readJsonBody(req, 16 * 1024)) as { name?: unknown; scopes?: unknown; expires_in_days?: unknown };
  const { token, key } = createApiToken(repo, org.id, { name: typeof b.name === "string" ? b.name : "", scopes: Array.isArray(b.scopes) ? b.scopes.filter((s): s is string => typeof s === "string") : [], expiresInDays: typeof b.expires_in_days === "number" ? b.expires_in_days : b.expires_in_days === null ? null : undefined }, "user:" + user.id);
  return json({ token, data: publicApiKey(key) }, 201);
});
