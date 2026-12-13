import type { Metadata } from "next";
import Link from "next/link";
import type { Receipt } from "@crp-protocol/spec";
import { Mark } from "@/components/brand";
import { Impact, LineItems } from "@/components/document-view";
import { PortalDecision } from "@/components/portal-decision";
import { Icon, ICONS } from "@/components/ui";
import { dateTime, initials } from "@/lib/format";
import { getRepository } from "@/server/context";
import { HttpError } from "@/server/security/http";
import { recordOpen, resolveToken, type PortalView } from "@/server/services/portal";

export const metadata: Metadata = { title: "Review change order", robots: { index: false, follow: false } };

export default async function PortalPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const repo = await getRepository();
  let view: PortalView;
  try {
    view = resolveToken(repo, token);
  } catch (e) {
    if (e instanceof HttpError) return <Invalid />;
    throw e;
  }
  recordOpen(repo, view);
  const { doc, org } = view;
  const receipt = view.receipt ? (JSON.parse(view.receipt.document_json) as Receipt) : null;
  return (
    <div className="min-h-screen bg-paper">
      <header className="border-b border-line bg-surface">
        <div className="mx-auto flex h-16 max-w-[820px] items-center justify-between px-5">
          <div className="flex items-center gap-3">
            <span className="flex h-9 w-9 items-center justify-center rounded-[10px] bg-gradient-to-br from-[#ffb86b] to-[#ff7a59] text-[13px] font-bold text-night" aria-hidden="true">{initials(org.name)}</span>
            <div>
              <p className="text-[14.5px] font-semibold leading-tight text-ink">{org.name}</p>
              <p className="text-[12.5px] text-muted">Change order for {doc.counterparty.organization || doc.counterparty.name}</p>
            </div>
          </div>
          <span className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full bg-paper px-3 py-1.5 text-[12px] font-medium text-ink-2 ring-1 ring-line"><Icon d={ICONS.lock} size={13} />Private link<span className="hidden sm:inline"> · no account needed</span></span>
        </div>
      </header>

      <main className="mx-auto max-w-[820px] space-y-5 px-5 py-8">
        <article className="card overflow-hidden" data-testid="portal-document">
          <div className="border-b border-line px-6 py-5">
            <div className="flex flex-wrap items-center gap-2 text-[12.5px] text-muted">
              <span className="font-mono text-ink-2">{doc.number}</span>
              <span aria-hidden="true">·</span>
              <span>{doc.engagement.title}</span>
              <span aria-hidden="true">·</span>
              <span>amends {doc.engagement.baseline_reference}</span>
            </div>
            <h1 className="mt-2 text-[24px] font-bold leading-tight tracking-[-0.02em] text-ink sm:text-[28px]">{doc.title}</h1>
            {doc.summary && <p className="mt-2 max-w-[640px] text-[15px] leading-relaxed text-ink-2">{doc.summary}</p>}
            <p className="mt-3 text-[12.5px] text-muted">Issued {dateTime(doc.issued_at)} · respond by {dateTime(doc.expires_at)}</p>
          </div>
          <div className="space-y-5 px-6 py-5">
            <Impact co={doc} large />
            <LineItems co={doc} />
            {doc.terms && <p className="rounded-[12px] bg-paper px-4 py-3 text-[13.5px] text-ink-2"><span className="font-semibold text-ink">Terms. </span>{doc.terms}</p>}
          </div>
        </article>

        <PortalDecision token={token} state={view.state} co={doc} orgName={org.name} receipt={receipt} />

        <footer className="flex flex-col items-center gap-3 pb-10 pt-4 text-center" data-testid="verified-by">
          <Link href="/?ref=client-link" className="inline-flex items-center gap-2 rounded-full bg-surface px-4 py-2 text-[13px] font-medium text-ink ring-1 ring-line hover:ring-line-2">
            <Mark size={18} />Verified by CommitRail
          </Link>
          <p className="max-w-[460px] text-[12.5px] leading-relaxed text-muted">Signed with Ed25519 over RFC 8785 canonical JSON. Anyone can verify the receipt offline with the open CRP-1 tools — no CommitRail account required.</p>
          <Link href="/?ref=client-link#pricing" className="text-[12.5px] font-semibold text-rail hover:underline">Send your own change orders — free →</Link>
        </footer>
      </main>
    </div>
  );
}

function Invalid() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-paper px-6">
      <div className="card max-w-md p-8 text-center" data-testid="portal-invalid">
        <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-paper text-muted ring-1 ring-line"><Icon d={ICONS.link} /></span>
        <h1 className="mt-4 text-[19px] font-semibold">This link is no longer valid</h1>
        <p className="mt-2 text-[14px] text-muted">It may have been replaced by a newer link or withdrawn. Ask the sender for a fresh link.</p>
        <Link href="/" className="mt-6 inline-flex items-center gap-2 text-[13px] font-medium text-ink"><Mark size={18} />CommitRail</Link>
      </div>
    </div>
  );
}
