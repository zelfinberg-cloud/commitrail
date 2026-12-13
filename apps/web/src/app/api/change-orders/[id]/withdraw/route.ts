import { requireUuid, sessionOrToken } from "@/server/route-auth";
import { handler, json } from "@/server/security/http";
import { toApi, withdrawChangeOrder } from "@/server/services/change-orders";

export const POST = handler(async (req: Request, { params }: { params: Promise<Record<string, string>> }) => {
  const id = requireUuid((await params).id ?? "", "change order");
  const { repo, org, actor } = await sessionOrToken(req, "change_orders:write", true);
  return json({ data: toApi(repo, withdrawChangeOrder(repo, org, id, actor)) });
});
