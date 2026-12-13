import { requireSession } from "@/server/auth";
import { handler, json, readJsonBody } from "@/server/security/http";
import { createCheckout } from "@/server/services/billing";

export const POST = handler(async (req: Request) => {
  const { org } = await requireSession(req, true);
  const b = (await readJsonBody(req, 4096)) as { plan?: unknown };
  return json(await createCheckout(org.id, typeof b.plan === "string" ? b.plan : ""));
});
