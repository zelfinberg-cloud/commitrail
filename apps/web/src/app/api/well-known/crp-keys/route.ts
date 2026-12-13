import { getRepository } from "@/server/context";
import { handler, json } from "@/server/security/http";
import { ensureWitness, witnessKeyDocument } from "@/server/services/keys";

export const dynamic = "force-dynamic";
/** /.well-known/crp-keys.json: this deployment's witness keys (crp.keys.v1). */
export const GET = handler(async () => {
  const repo = await getRepository();
  ensureWitness(repo);
  return json(witnessKeyDocument(repo), 200, { "Cache-Control": "public, max-age=300", "Access-Control-Allow-Origin": "*" });
});
