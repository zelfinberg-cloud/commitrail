import { getRepository } from "@/server/context";
import { handler, json } from "@/server/security/http";

export const dynamic = "force-dynamic";
export const GET = handler(async () => {
  const repo = await getRepository();
  return json({ status: "ok", database: repo ? "ok" : "unavailable", time: new Date().toISOString() });
});
