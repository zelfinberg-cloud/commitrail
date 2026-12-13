import Link from "next/link";
import { notFound } from "next/navigation";
import type { ChangeOrder, Receipt } from "@crp-protocol/spec";
import { AppShell, NotConfigured, PageHeader } from "@/components/app-shell";
import { Impact, LineItems } from "@/components/document-view";
import { LinkActions } from "@/components/link-actions";
import { Card, Icon, ICONS, StatusPill } from "@/components/ui";
import { dateTime, short } from "@/lib/format";
import { getSession } from "@/server/auth";
import { UUID_RE } from "@/server/route-auth";
import { displayStatus } from "@/server/services/change-orders";

export const metadata = { title: "Change order" };

export default async function ChangeOrderPage({ params }: { params: Promise<{ id: string }> }) {
  const s = await getSession();
  if (!s) return <NotConfigured />;
  const { id } = await params;
  if (!UUID_RE.test(id)) notFound();
  const { repo, org, user } = s;
  const row = repo.getChangeOrder(org.id, id);
  if (!row) notFound();
  const doc = JSON.parse(row.document_json) as ChangeOrder;
  const status = displayStatus(row);
  const links = repo.listShareLinks(row.id);
  const receiptRow = repo.getReceiptForChangeOrder(row.id);
  const receipt = receiptRow ? (JSON.parse(receiptRow.document_json) as Receipt) : null;
  const opened = links.map((l) => l.first_opened_at).filter((x): x is string => !!x).sort()[0];
  const events = [
    { at: doc.issued_at, label: "Signed & issued by " + org.name, icon: ICONS.lock },
    ...(opened ? [{ at: opened, label: "Client opened the link", icon: ICONS.eye }] : []),
    ...(receipt ? [{ at: receipt.decision.decided_at, label: (receipt.decision.outcome === "approved" ? "Approved" : "Declined") + " by " + receipt.decision.signer.name, icon: receipt.decision.outcome === "approved" ? ICONS.check : ICONS.x }] : []),
    ...(status === "withdrawn" ? [{ at: "", label: "Withdrawn", icon: ICONS.undo }] : [])
  ];
  return (
    <AppShell active="/dashboard" orgName={org.name} plan={org.plan} userName={user.name}>
      <PageHeader eyebrow={doc.number + " · " + doc.engagement.title} title={doc.title}>
        <div className="flex items-center gap-3"><StatusPill status={status} /><Link href="/dashboard" className="btn btn-secondary">All change orders</Link></div>
      </PageHeader>
      <div className="grid gap-6 px-5 py-7 sm:px-10 xl:grid-cols-[minmax(0,1fr)_360px]">
        <div className="space-y-6">
          <Card title="Signed change order" action={<span className="text-[12.5px] text-muted">to {doc.counterparty.name}, {doc.counterparty.organization}</span>}>
            {doc.summary && <p className="mb-5 text-[14.5px] leading-relaxed text-ink-2">{doc.summary}</p>}
            <Impact co={doc} />
            <div className="mt-5"><LineItems co={doc} /></div>
          </Card>
          <Card title="Integrity">
            <dl className="grid gap-4 text-[13px] sm:grid-cols-2">
              <div><dt className="text-muted">Document SHA-256</dt><dd className="hash mt-0.5 text-ink">{row.document_sha256}</dd></div>
              <div><dt className="text-muted">Parent (previous approved change)</dt><dd className="hash mt-0.5 text-ink">{row.parent_sha256 ?? "Baseline " + doc.engagement.baseline_reference}</dd></div>
              <div><dt className="text-muted">Originator key</dt><dd className="hash mt-0.5 text-ink">{doc.originator.key_id}</dd></div>
              <div><dt className="text-muted">Sequence in engagement</dt><dd className="mt-0.5 text-ink">#{doc.sequence}</dd></div>
            </dl>
          </Card>
        </div>
        <div className="space-y-6">
          {receipt ? (
            <Card title="Receipt">
              <div data-testid="receipt-card">
                <p className="font-mono text-[13px] text-muted">{receipt.number}</p>
                <p className={"mt-1 text-[18px] font-bold " + (receipt.decision.outcome === "approved" ? "text-approve" : "text-decline")}>{receipt.decision.outcome === "approved" ? "Approved" : "Declined"}</p>
                <p className="mt-1 text-[13.5px] text-ink-2">{receipt.decision.signer.name} · {receipt.decision.signer.email}</p>
                {receipt.decision.reason && <p className="mt-3 rounded-[10px] bg-paper px-3 py-2 text-[13.5px] text-ink-2">“{receipt.decision.reason}”</p>}
                <p className="hash mt-3 text-muted">sha256 {short(receiptRow!.document_sha256, 24)}</p>
                <div className="mt-4 flex flex-wrap gap-2">
                  <a className="btn btn-secondary !py-2" href={"/api/change-orders/" + row.id + "/receipt"} download><Icon d={ICONS.download} size={16} />Download</a>
                  <Link className="btn btn-secondary !py-2" href="/verify"><Icon d={ICONS.shieldCheck} size={16} />Verify</Link>
                </div>
              </div>
            </Card>
          ) : (
            <Card title="Client link">
              <LinkActions id={row.id} pending={status === "pending"} opens={links.reduce((n, l) => n + l.open_count, 0)} />
            </Card>
          )}
          <Card title="Timeline">
            <ol className="space-y-4">
              {events.map((e, i) => (
                <li key={i} className="flex gap-3">
                  <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-paper text-ink-2 ring-1 ring-line"><Icon d={e.icon} size={14} /></span>
                  <div><p className="text-[14px] text-ink">{e.label}</p>{e.at && <p className="text-[12.5px] text-muted">{dateTime(e.at)}</p>}</div>
                </li>
              ))}
            </ol>
          </Card>
        </div>
      </div>
    </AppShell>
  );
}
