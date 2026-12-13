import { requireUuid, sessionOrToken } from "@/server/route-auth";
import { handler, HttpError, json } from "@/server/security/http";
import { toApi } from "@/server/services/change-orders";

export const dynamic = "force-dynamic";

export const GET = handler(async (req: Request, { params }: { params: Promise<Record<string, string>> }) => {
  const id = requireUuid((await params).id ?? "", "change order");
  const { repo, org } = await sessionOrToken(req, "change_orders:read", false);
  const co = repo.getChangeOrder(org.id, id);
  if (!co) throw new HttpError(404, "NOT_FOUND", "Unknown change order.");
  return json({ data: toApi(repo, co, true) });
});
