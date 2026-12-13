import { requireSession } from "@/server/auth";
import { handler, json } from "@/server/security/http";
import { createCustomerPortal } from "@/server/services/billing";

export const POST = handler(async (req: Request) => {
  const { repo, org } = await requireSession(req, true);
  return json(await createCustomerPortal(repo, org.id));
});
