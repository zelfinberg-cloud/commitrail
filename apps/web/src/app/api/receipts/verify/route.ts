import { verifyDocument, type KeyDocument } from "@crp-protocol/spec";
import { getRepository } from "@/server/context";
import { handler, json, rateLimit, readJsonBody } from "@/server/security/http";
import { orgKeyDocument, witnessKeyDocument } from "@/server/services/keys";

/** Public, stateless verification. With pin=true the server's published witness and originator keys are pinned. */
export const POST = handler(async (req: Request) => {
  rateLimit(req, "verify", 60);
  const body = await readJsonBody(req, 1024 * 1024);
  const url = new URL(req.url);
  let trustedKeys: KeyDocument[] | undefined;
  if (url.searchParams.get("pin") === "true") {
    const repo = await getRepository();
    const doc = body as { change_order?: { originator?: { org_id?: string } }; originator?: { org_id?: string } };
    const orgId = doc.change_order?.originator?.org_id ?? doc.originator?.org_id;
    const org = typeof orgId === "string" ? repo.getOrganization(orgId) : null;
    trustedKeys = [witnessKeyDocument(repo), ...(org ? [orgKeyDocument(repo, org)] : [])];
  }
  return json(verifyDocument(body, { trustedKeys }));
});
