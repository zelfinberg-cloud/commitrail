import { getRepository } from "@/server/context";
import { handler, json, rateLimit, readJsonBody, requireSameOrigin } from "@/server/security/http";
import { decide, parseDecision } from "@/server/services/portal";

/** Zero-login decision endpoint: possession of the share link is the capability. */
export const POST = handler(async (req: Request, { params }: { params: Promise<Record<string, string>> }) => {
  rateLimit(req, "portal-decision", 20);
  requireSameOrigin(req);
  const input = parseDecision(await readJsonBody(req, 16 * 1024));
  const { receipt, row } = decide(await getRepository(), (await params).token ?? "", input, req.headers.get("user-agent"));
  return json({ receipt: { id: row.id, number: row.number, outcome: row.outcome, document_sha256: row.document_sha256 }, document: receipt }, 201, { "Referrer-Policy": "no-referrer" });
});
