import { sessionOrToken } from "@/server/route-auth";
import { handler, json } from "@/server/security/http";
import { engagementState } from "@/server/services/change-orders";

export const dynamic = "force-dynamic";
export const GET = handler(async (req: Request) => {
  const { repo, org } = await sessionOrToken(req, "change_orders:read", false);
  return json({ data: repo.listEngagements(org.id).map((e) => { const s = engagementState(repo, e); return { ...e, current_total_minor: s.total, current_due_date: s.due, head_sha256: s.head, approved_count: s.approvedCount, pending_count: s.pendingCount }; }) });
});
