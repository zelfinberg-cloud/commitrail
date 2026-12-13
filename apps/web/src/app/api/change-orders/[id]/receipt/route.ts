import { requireUuid, sessionOrToken } from "@/server/route-auth";
import { handler, HttpError } from "@/server/security/http";

export const GET = handler(async (req: Request, { params }: { params: Promise<Record<string, string>> }) => {
  const id = requireUuid((await params).id ?? "", "change order");
  const { repo, org } = await sessionOrToken(req, "receipts:read", false);
  const co = repo.getChangeOrder(org.id, id);
  const r = co ? repo.getReceiptForChangeOrder(co.id) : null;
  if (!r) throw new HttpError(404, "NOT_FOUND", "No receipt has been recorded for this change order yet.");
  return new Response(JSON.stringify(JSON.parse(r.document_json), null, 2) + "\n", { headers: { "Content-Type": "application/json; charset=utf-8", "Content-Disposition": 'attachment; filename="' + r.number + '.crp.json"', "Cache-Control": "no-store" } });
});
