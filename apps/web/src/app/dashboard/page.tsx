import Link from "next/link";
import type { ChangeOrder } from "@crp-protocol/spec";
import { AppShell, NotConfigured, PageHeader } from "@/components/app-shell";
import { Card, Delta, Icon, ICONS, StatusPill } from "@/components/ui";
import { date, days, money, relative } from "@/lib/format";
import { getSession } from "@/server/auth";
import { displayStatus, engagementState } from "@/server/services/change-orders";

export const metadata = { title: "Change orders" };

export default async function DashboardPage() {
  const s = await getSession();
  if (!s) return <NotConfigured />;
  const { repo, org, user } = s;
  const now = Date.now();
  const cos = repo.listChangeOrders(org.id);
  const engagements = repo.listEngagements(org.id);
  const engById = new Map(engagements.map((e) => [e.id, e]));
  const rows = cos.map((c) => {
    const links = repo.listShareLinks(c.id);
    return { c, status: displayStatus(c, now), doc: JSON.parse(c.document_json) as ChangeOrder, opens: links.reduce((n, l) => n + l.open_count, 0), receipt: repo.getReceiptForChangeOrder(c.id) };
  });
  const pending = rows.filter((r) => r.status === "pending");
  const decided = rows.filter((r) => r.status === "approved" || r.status === "declined");
  const approved = rows.filter((r) => r.status === "approved");
  const byCurrency = (list: typeof rows) => Object.entries(list.reduce<Record<string, number>>((m, r) => ({ ...m, [r.c.currency]: (m[r.c.currency] ?? 0) + r.c.delta_minor }), {}));
  const hours = decided.map((r) => (Date.parse(r.c.decided_at!) - Date.parse(r.c.issued_at)) / 3_600_000);
  const avgHours = hours.length ? hours.reduce((a, b) => a + b, 0) / hours.length : 0;

  return (
    <AppShell active="/dashboard" orgName={org.name} plan={org.plan} userName={user.name}>
      <PageHeader eyebrow={org.name} title="Change orders">
        <Link href="/dashboard/new" className="btn btn-primary" data-testid="new-change-order"><Icon d={ICONS.plus} />New change order</Link>
      </PageHeader>
      <div className="space-y-6 px-5 py-7 sm:px-10">
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4" data-testid="stats">
          <Stat label="Awaiting client" value={String(pending.length)} sub={byCurrency(pending).map(([c, v]) => money(v, c, true)).join(" · ") || "Nothing outstanding"} tone="pending" />
          <Stat label="Approved changes" value={String(approved.length)} sub={byCurrency(approved).map(([c, v]) => money(v, c, true)).join(" · ") || "—"} tone="approve" />
          <Stat label="Approval rate" value={decided.length ? Math.round((approved.length / decided.length) * 100) + "%" : "—"} sub={decided.length + " decided with signed receipts"} />
          <Stat label="Median time to decision" value={avgHours ? (avgHours < 24 ? avgHours.toFixed(1) + " h" : (avgHours / 24).toFixed(1) + " d") : "—"} sub="From link sent to signed receipt" />
        </div>

        <Card title="All change orders" bodyClass="p-0" action={<span className="text-[13px] text-muted">{cos.length} total</span>}>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[860px] text-[14px]" data-testid="co-table">
              <caption className="sr-only">Change orders</caption>
              <thead>
                <tr className="border-b border-line bg-paper/60 text-left text-[12px] font-medium uppercase tracking-wider text-muted">
                  <th scope="col" className="px-5 py-3 font-medium">Change order</th>
                  <th scope="col" className="px-3 py-3 font-medium">Client</th>
                  <th scope="col" className="px-3 py-3 font-medium">Status</th>
                  <th scope="col" className="px-3 py-3 text-right font-medium">Price</th>
                  <th scope="col" className="px-3 py-3 text-right font-medium">Schedule</th>
                  <th scope="col" className="px-3 py-3 font-medium">Activity</th>
                  <th scope="col" className="px-5 py-3 text-right font-medium">Receipt</th>
                </tr>
              </thead>
              <tbody>
                {rows.map(({ c, status, doc, opens, receipt }) => (
                  <tr key={c.id} className="group border-b border-line/70 last:border-0 hover:bg-paper/50" data-testid={"co-row-" + c.number}>
                    <td className="px-5 py-3.5">
                      <Link href={"/dashboard/co/" + c.id} className="block focus-visible:outline-offset-4">
                        <span className="font-mono text-[12px] text-muted">{c.number}</span>
                        <span className="block font-medium text-ink group-hover:text-rail">{c.title}</span>
                      </Link>
                    </td>
                    <td className="px-3 py-3.5">
                      <span className="block text-ink">{doc.counterparty.organization || doc.counterparty.name}</span>
                      <span className="block max-w-[220px] truncate text-[12.5px] text-muted">{engById.get(c.engagement_id)?.title.split(" — ")[1] ?? doc.engagement.title}</span>
                    </td>
                    <td className="px-3 py-3.5"><StatusPill status={status} /></td>
                    <td className="px-3 py-3.5 text-right"><Delta minor={c.delta_minor} currency={c.currency} /><span className="tabular block text-[12.5px] text-muted">{money(c.new_total_minor, c.currency)}</span></td>
                    <td className="px-3 py-3.5 text-right"><span className="font-medium text-ink">{days(c.delta_days)}</span><span className="block text-[12.5px] text-muted">{doc.timeline.new_due_date ? "due " + date(doc.timeline.new_due_date) : "—"}</span></td>
                    <td className="px-3 py-3.5 text-[13px] text-ink-2">
                      {c.decided_at ? "Decided " + relative(c.decided_at, now) : "Sent " + relative(c.issued_at, now)}
                      <span className="block text-[12.5px] text-muted">{opens ? opens + " link view" + (opens === 1 ? "" : "s") : "Not opened yet"}</span>
                    </td>
                    <td className="whitespace-nowrap px-5 py-3.5 text-right">{receipt ? <span className="font-mono text-[12.5px] text-ink">{receipt.number}</span> : <span className="text-muted">—</span>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>

        <div className="grid gap-4 lg:grid-cols-3" data-testid="engagements">
          {engagements.map((e) => {
            const st = engagementState(repo, e);
            const growth = e.baseline_total_minor ? (st.total - e.baseline_total_minor) / e.baseline_total_minor : 0;
            return (
              <Card key={e.id} className="h-full">
                <p className="text-[12px] font-medium uppercase tracking-wider text-muted">{e.baseline_reference}</p>
                <p className="mt-1 font-semibold text-ink">{e.title}</p>
                <div className="mt-4 flex items-end justify-between">
                  <div>
                    <p className="text-[12px] text-muted">Approved total</p>
                    <p className="tabular text-[20px] font-bold tracking-tight">{money(st.total, e.currency)}</p>
                  </div>
                  <p className={"tabular text-[13px] font-semibold " + (growth >= 0 ? "text-rail" : "text-approve")}>{growth >= 0 ? "+" : ""}{(growth * 100).toFixed(1)}% vs baseline</p>
                </div>
                <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-line" aria-hidden="true">
                  <div className="h-full rounded-full bg-rail" style={{ width: Math.min(100, Math.max(8, (e.baseline_total_minor / Math.max(st.total, e.baseline_total_minor)) * 100)) + "%" }} />
                </div>
                <p className="mt-3 text-[12.5px] text-muted">{st.approvedCount} approved · {st.pendingCount} awaiting · due {date(st.due)}</p>
              </Card>
            );
          })}
        </div>
      </div>
    </AppShell>
  );
}

function Stat({ label, value, sub, tone }: { label: string; value: string; sub: string; tone?: "pending" | "approve" }) {
  return (
    <div className="card p-5">
      <p className="flex items-center gap-2 text-[13px] font-medium text-muted">
        {tone && <span className={"h-2 w-2 rounded-full " + (tone === "pending" ? "bg-[#e8a020]" : "bg-approve")} aria-hidden="true" />}
        {label}
      </p>
      <p className="tabular mt-2 text-[28px] font-bold tracking-[-0.02em] text-ink">{value}</p>
      <p className="tabular mt-1 truncate text-[12.5px] text-muted">{sub}</p>
    </div>
  );
}
