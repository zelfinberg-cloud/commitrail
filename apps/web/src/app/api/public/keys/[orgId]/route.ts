import { getRepository } from "@/server/context";
import { requireUuid } from "@/server/route-auth";
import { handler, HttpError, json } from "@/server/security/http";
import { orgKeyDocument } from "@/server/services/keys";

export const dynamic = "force-dynamic";
/** Public originator key document for an organisation (crp.keys.v1). */
export const GET = handler(async (_req: Request, { params }: { params: Promise<Record<string, string>> }) => {
  const id = requireUuid((await params).orgId ?? "", "organisation");
  const repo = await getRepository();
  const org = repo.getOrganization(id);
  if (!org) throw new HttpError(404, "NOT_FOUND", "Unknown organisation.");
  return json(orgKeyDocument(repo, org), 200, { "Cache-Control": "public, max-age=300", "Access-Control-Allow-Origin": "*" });
});
