import { getRepository } from "@/server/context";
import { handler, json, rateLimit } from "@/server/security/http";
import { receiptSummary } from "@/server/services/change-orders";
import { resolveToken } from "@/server/services/portal";

export const dynamic = "force-dynamic";
export const GET = handler(async (req: Request, { params }: { params: Promise<Record<string, string>> }) => {
  rateLimit(req, "portal", 120);
  const view = resolveToken(await getRepository(), (await params).token ?? "");
  return json({ state: view.state, organization: { name: view.org.name }, change_order: view.doc, receipt: receiptSummary(view.receipt) }, 200, { "Referrer-Policy": "no-referrer", "X-Robots-Tag": "noindex" });
});
