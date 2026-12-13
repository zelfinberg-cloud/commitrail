import { getRepository } from "@/server/context";
import { handler, HttpError, rateLimit } from "@/server/security/http";
import { resolveToken } from "@/server/services/portal";

export const GET = handler(async (req: Request, { params }: { params: Promise<Record<string, string>> }) => {
  rateLimit(req, "portal", 120);
  const view = resolveToken(await getRepository(), (await params).token ?? "");
  if (!view.receipt) throw new HttpError(404, "NOT_FOUND", "No decision has been recorded yet.");
  return new Response(JSON.stringify(JSON.parse(view.receipt.document_json), null, 2) + "\n", { headers: { "Content-Type": "application/json; charset=utf-8", "Content-Disposition": 'attachment; filename="' + view.receipt.number + '.crp.json"', "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" } });
});
