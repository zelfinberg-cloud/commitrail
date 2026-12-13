import { requireUuid, sessionOrToken } from "@/server/route-auth";
import { handler, HttpError, json } from "@/server/security/http";
import { createShareLink, displayStatus } from "@/server/services/change-orders";

/** Issues a fresh client link and revokes previous ones (tokens are never stored, only their SHA-256). */
export const POST = handler(async (req: Request, { params }: { params: Promise<Record<string, string>> }) => {
  const id = requireUuid((await params).id ?? "", "change order");
  const { repo, org, actor } = await sessionOrToken(req, "change_orders:write", true);
  const co = repo.getChangeOrder(org.id, id);
  if (!co) throw new HttpError(404, "NOT_FOUND", "Unknown change order.");
  if (displayStatus(co) !== "pending") throw new HttpError(409, "NOT_PENDING", "Links can only be issued for pending change orders.");
  const share = createShareLink(repo, co, actor);
  return json({ share_url: share.url, share_token: share.token, expires_at: share.link.expires_at }, 201);
});
