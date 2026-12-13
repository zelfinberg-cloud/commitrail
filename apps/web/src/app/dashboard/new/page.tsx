import { AppShell, NotConfigured, PageHeader } from "@/components/app-shell";
import { ChangeOrderEditor } from "@/components/change-order-editor";
import { getSession } from "@/server/auth";
import { engagementState } from "@/server/services/change-orders";

export const metadata = { title: "New change order" };

export default async function NewChangeOrderPage() {
  const s = await getSession();
  if (!s) return <NotConfigured />;
  const { repo, org, user } = s;
  const engagements = repo.listEngagements(org.id).map((e) => {
    const st = engagementState(repo, e);
    return { id: e.id, title: e.title, client_name: e.client_name, client_organization: e.client_organization, client_email: e.client_email, baseline_reference: e.baseline_reference, currency: e.currency, current_total_minor: st.total, current_due_date: st.due, pending: st.pendingCount };
  });
  return (
    <AppShell active="/dashboard/new" orgName={org.name} plan={org.plan} userName={user.name}>
      <PageHeader eyebrow="Draft → sign → send" title="New change order" />
      <ChangeOrderEditor engagements={engagements} orgName={org.name} />
    </AppShell>
  );
}
