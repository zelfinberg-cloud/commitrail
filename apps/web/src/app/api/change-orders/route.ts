import { sessionOrToken } from "@/server/route-auth";
import { handler, json, rateLimit, readJsonBody } from "@/server/security/http";
import { createChangeOrder, parseCreateInput, toApi } from "@/server/services/change-orders";

export const dynamic = "force-dynamic";

export const GET = handler(async (req: Request) => {
  const { repo, org } = await sessionOrToken(req, "change_orders:read", false);
  return json({ data: repo.listChangeOrders(org.id).map((c) => toApi(repo, c)) });
});

export const POST = handler(async (req: Request) => {
  rateLimit(req, "co-create", 60);
  const { repo, org, actor } = await sessionOrToken(req, "change_orders:write", true);
  const input = parseCreateInput(await readJsonBody(req, 256 * 1024));
  const { row, share } = createChangeOrder(repo, org, input, actor);
  return json({ data: toApi(repo, row, true), share_url: share.url, share_token: share.token }, 201);
});
