import { fingerprint } from "@crp-protocol/spec";
import { AppShell, NotConfigured, PageHeader } from "@/components/app-shell";
import { ApiTokens } from "@/components/api-tokens";
import { BillingActions } from "@/components/billing-actions";
import { Card, Icon, ICONS } from "@/components/ui";
import { dateTime } from "@/lib/format";
import { getSession } from "@/server/auth";
import { publicApiKey } from "@/server/services/api-tokens";
import { billingConfigured, PLANS } from "@/server/services/billing";
import { PLAN_ENGAGEMENTS } from "@/server/services/change-orders";
import { ensureWitness } from "@/server/services/keys";

export const metadata = { title: "Settings & billing" };

export default async function SettingsPage() {
  const s = await getSession();
  if (!s) return <NotConfigured />;
  const { repo, org, user } = s;
  const keys = repo.listSigningKeys(org.id);
  const witness = ensureWitness(repo);
  const used = repo.listEngagements(org.id).length;
  const limit = PLAN_ENGAGEMENTS[org.plan];
  return (
    <AppShell active="/settings" orgName={org.name} plan={org.plan} userName={user.name}>
      <PageHeader eyebrow="Workspace" title="Settings & billing" />
      <div className="grid gap-6 px-5 py-7 sm:px-10 xl:grid-cols-2">
        <Card title="Workspace">
          <dl className="grid gap-4 text-[14px] sm:grid-cols-2">
            <div><dt className="text-muted">Organisation</dt><dd className="font-medium text-ink">{org.name}</dd></div>
            <div><dt className="text-muted">Location</dt><dd className="text-ink">{org.location ?? "—"}</dd></div>
            <div><dt className="text-muted">Owner</dt><dd className="text-ink">{user.name} · {user.email}</dd></div>
            <div><dt className="text-muted">Engagements</dt><dd className="tabular text-ink">{used} of {Number.isFinite(limit) ? limit : "unlimited"} on {org.plan}</dd></div>
          </dl>
        </Card>
        <Card title="Signing keys" action={<a className="text-[13px] font-medium text-rail hover:underline" href={"/api/public/keys/" + org.id}>Public key document</a>}>
          <ul className="space-y-4" data-testid="signing-keys">
            {keys.map((k) => (
              <li key={k.id} className="rounded-[12px] border border-line p-4">
                <div className="flex items-center justify-between"><p className="flex items-center gap-2 font-mono text-[13px] font-semibold text-ink"><Icon d={ICONS.key} size={15} />{k.key_id}</p><span className="rounded-full bg-approve-bg px-2 py-0.5 text-[11.5px] font-semibold text-approve">{k.status}</span></div>
                <p className="hash mt-2 text-muted">{fingerprint(k.public_key)}</p>
                <p className="mt-1 text-[12.5px] text-muted">Originator key · created {dateTime(k.created_at)}</p>
              </li>
            ))}
            <li className="rounded-[12px] border border-line p-4">
              <p className="flex items-center gap-2 font-mono text-[13px] font-semibold text-ink"><Icon d={ICONS.shieldCheck} size={15} />{witness.key_id}</p>
              <p className="mt-1 text-[12.5px] text-muted">Witness key · {witness.name} · published at <a className="text-rail hover:underline" href="/.well-known/crp-keys.json">/.well-known/crp-keys.json</a></p>
              {witness.demo && <p className="mt-2 rounded-[8px] bg-pending-bg px-2.5 py-1.5 text-[12.5px] text-pending">Demo witness key (intentionally public). Set CRP_WITNESS_PRIVATE_KEY before using receipts for real work.</p>}
            </li>
          </ul>
        </Card>
        <Card title="API tokens" className="xl:col-span-2">
          <ApiTokens initial={repo.listApiKeys(org.id).map(publicApiKey)} />
        </Card>
        <Card title="Plan & billing" className="xl:col-span-2" id="billing">
          {!billingConfigured() && <p className="mb-4 flex items-start gap-2 rounded-[10px] bg-paper px-3 py-2.5 text-[13px] text-ink-2 ring-1 ring-line" data-testid="billing-not-configured"><Icon d={ICONS.alert} size={15} className="mt-0.5 text-pending" />Billing runs through Paddle (merchant of record) and is not configured on this server. Checkout returns 503 until PADDLE_API_KEY, PADDLE_WEBHOOK_SECRET and PADDLE_PRICE_* are set.</p>}
          <BillingActions plans={PLANS} current={org.plan} />
        </Card>
      </div>
    </AppShell>
  );
}
