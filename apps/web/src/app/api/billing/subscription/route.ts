import { requireSession } from "@/server/auth";
import { handler, json } from "@/server/security/http";
import { billingConfigured } from "@/server/services/billing";

export const dynamic = "force-dynamic";
export const GET = handler(async (req: Request) => {
  const { repo, org } = await requireSession(req);
  return json({ plan: org.plan, billing_configured: billingConfigured(), subscription: repo.getSubscription(org.id) });
});
