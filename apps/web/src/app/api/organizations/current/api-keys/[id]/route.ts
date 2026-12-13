import { requireSession } from "@/server/auth";
import { requireUuid } from "@/server/route-auth";
import { handler, HttpError, json } from "@/server/security/http";
import { nowIso } from "@/server/security/crypto";
import { appendAudit } from "@/server/services/audit";

export const DELETE = handler(async (req: Request, { params }: { params: Promise<Record<string, string>> }) => {
  const id = requireUuid((await params).id ?? "", "API token");
  const { repo, org, user } = await requireSession(req, true);
  if (!repo.revokeApiKey(org.id, id, nowIso())) throw new HttpError(404, "NOT_FOUND", "Unknown or already revoked token.");
  appendAudit(repo, { orgId: org.id, actor: "user:" + user.id, type: "api_token.revoked", resourceType: "api_key", resourceId: id });
  return json({ revoked: true });
});
