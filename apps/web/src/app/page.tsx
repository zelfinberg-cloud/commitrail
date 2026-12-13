import Link from "next/link";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { Receipt } from "@crp-protocol/spec";
import { SiteFooter, SiteNav } from "@/components/brand";
import { LiveVerifier } from "@/components/live-verifier";
import { Icon, ICONS } from "@/components/ui";
import { config } from "@/server/config";
import { PLANS } from "@/server/services/billing";

const DEMO_TOKEN = "demo_crp1_atlas_co0003_Vx7Qm2kR9tLw4Zp8";

export default function Home() {
  const receipt = JSON.parse(readFileSync(join(config.demoDir, "receipts", "CR-000184.crp.json"), "utf8")) as Receipt;
  return (
    <div className="bg-paper">
      <SiteNav />
      <section className="relative overflow-hidden bg-night text-white">
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(60%_60%_at_75%_10%,rgba(59,91,253,0.35),transparent_60%),radial-gradient(40%_40%_at_10%_90%,rgba(91,227,181,0.12),transparent_60%)]" aria-hidden="true" />
        <div className="relative mx-auto grid max-w-[1200px] items-center gap-12 px-5 pb-20 pt-16 sm:px-8 lg:grid-cols-[1.05fr_0.95fr] lg:pt-24">
          <div>
            <p className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.04] px-3 py-1 text-[12.5px] text-white/70"><span className="h-1.5 w-1.5 rounded-full bg-mint" aria-hidden="true" />Open CRP-1 protocol · Apache-2.0</p>
            <h1 className="mt-5 text-[44px] font-bold leading-[1.04] tracking-[-0.035em] sm:text-[60px]">Every change deserves a <span className="bg-gradient-to-r from-[#8ea2ff] to-mint bg-clip-text text-transparent">receipt.</span></h1>
            <p className="mt-5 max-w-[540px] text-[17px] leading-relaxed text-white/70">Send scope changes as a link. Your client approves in one click — no account. Both sides keep a cryptographically signed receipt that anyone can verify offline, forever.</p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link href="/dashboard" className="btn btn-primary !px-5 !py-3 !text-[15px]" data-testid="hero-dashboard">Open the demo dashboard<Icon d={ICONS.arrowRight} size={16} /></Link>
              <Link href={"/a/" + DEMO_TOKEN} className="btn !px-5 !py-3 !text-[15px] bg-white/[0.07] text-white ring-1 ring-white/15 hover:bg-white/[0.12]" data-testid="hero-client">See what your client sees</Link>
            </div>
            <p className="mt-6 text-[13px] text-white/45">Ed25519 · RFC 8785 canonical JSON · SHA-256 hash chains · offline CLI</p>
          </div>
          <HeroReceipt />
        </div>
      </section>

      <section className="border-b border-line bg-surface">
        <div className="mx-auto grid max-w-[1200px] gap-6 px-5 py-8 text-center sm:grid-cols-3 sm:px-8">
          {[["Zero-login", "Clients approve from any device without an account or password"], ["Signed both ways", "The agency signs the change order; a witness countersigns the decision"], ["Portable forever", "Receipts are open JSON that verify without CommitRail"]].map(([t, d]) => (
            <div key={t}><p className="text-[15px] font-semibold text-ink">{t}</p><p className="mt-1 text-[13.5px] text-muted">{d}</p></div>
          ))}
        </div>
      </section>

      <section id="how" className="mx-auto max-w-[1200px] px-5 py-20 sm:px-8">
        <p className="text-[12px] font-semibold uppercase tracking-[0.14em] text-rail">How it works</p>
        <h2 className="mt-2 max-w-[640px] text-[34px] font-bold leading-tight tracking-[-0.03em]">Scope creep ends where the paper trail starts.</h2>
        <div className="mt-10 grid gap-5 md:grid-cols-3">
          {[
            { n: "1", t: "Draft the delta", d: "Add, remove or change line items against the signed SOW. CommitRail computes the new total and delivery date and signs it with your key.", icon: ICONS.doc },
            { n: "2", t: "Send one private link", d: "Your client reviews the exact price and schedule impact, types their name and approves or declines. No account, no PDF, no e-sign envelope.", icon: ICONS.link },
            { n: "3", t: "Both keep the receipt", d: "The decision is countersigned into a portable receipt chained to every earlier change. Verify it in the browser or offline with the crp CLI.", icon: ICONS.shieldCheck }
          ].map((s) => (
            <div key={s.n} className="card p-6">
              <span className="flex h-10 w-10 items-center justify-center rounded-[11px] bg-rail-soft text-rail"><Icon d={s.icon} /></span>
              <p className="mt-4 text-[17px] font-semibold">{s.t}</p>
              <p className="mt-2 text-[14.5px] leading-relaxed text-ink-2">{s.d}</p>
            </div>
          ))}
        </div>
      </section>

      <section id="protocol" className="bg-night text-white">
        <div className="mx-auto max-w-[1200px] px-5 py-20 sm:px-8">
          <p className="text-[12px] font-semibold uppercase tracking-[0.14em] text-mint">Try it — this is a real signed receipt</p>
          <h2 className="mt-2 max-w-[700px] text-[34px] font-bold leading-tight tracking-[-0.03em]">Change one number after signing and the receipt breaks.</h2>
          <p className="mt-3 max-w-[640px] text-[15.5px] text-white/65">Verification runs right here in your browser with the open-source CRP-1 library. The same checks run offline: <code className="font-mono text-mint">crp verify CR-000184.crp.json</code></p>
          <div className="mt-10"><LiveVerifier receipt={receipt} /></div>
          <div className="mt-14 grid gap-5 md:grid-cols-4">
            {[["Canonical", "RFC 8785 JSON canonicalization: identical bytes in every language."], ["Signed", "Ed25519 over domain-separated payloads; originator and witness keys."], ["Chained", "Each approved change links to the previous one by SHA-256."], ["Open", "Apache-2.0 spec, JSON Schemas, test vectors, TypeScript SDK and CLI."]].map(([t, d]) => (
              <div key={t} className="rounded-[16px] border border-white/10 bg-white/[0.03] p-5"><p className="font-semibold">{t}</p><p className="mt-1.5 text-[13.5px] leading-relaxed text-white/60">{d}</p></div>
            ))}
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-[1200px] px-5 py-20 sm:px-8">
        <h2 className="text-[30px] font-bold tracking-[-0.03em]">Why not just “OK, go ahead” by email?</h2>
        <div className="card mt-8 overflow-x-auto">
          <table className="w-full min-w-[680px] text-[14px]">
            <caption className="sr-only">Comparison</caption>
            <thead><tr className="border-b border-line text-left text-[12.5px] uppercase tracking-wider text-muted"><th scope="col" className="px-5 py-3 font-medium"> </th><th scope="col" className="px-5 py-3 font-medium">Email thread</th><th scope="col" className="px-5 py-3 font-medium">PM tool comment</th><th scope="col" className="px-5 py-3 font-medium text-rail">CommitRail</th></tr></thead>
            <tbody>
              {[["Exact price & date impact", "Buried in prose", "Rarely", "Computed and signed"], ["Proof it wasn’t edited later", "No", "No", "Ed25519 signatures"], ["Client needs an account", "No", "Usually", "No"], ["Running total across changes", "Spreadsheet", "No", "Hash-chained"], ["Verifiable without the vendor", "No", "No", "Open spec + CLI"]].map((r) => (
                <tr key={r[0]} className="border-b border-line/70 last:border-0"><th scope="row" className="px-5 py-3 text-left font-medium text-ink">{r[0]}</th><td className="px-5 py-3 text-muted">{r[1]}</td><td className="px-5 py-3 text-muted">{r[2]}</td><td className="px-5 py-3 font-semibold text-ink"><span className="inline-flex items-center gap-1.5"><Icon d={ICONS.check} size={15} className="text-approve" stroke={2.4} />{r[3]}</span></td></tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section id="pricing" className="border-y border-line bg-surface">
        <div className="mx-auto max-w-[1200px] px-5 py-20 sm:px-8">
          <p className="text-[12px] font-semibold uppercase tracking-[0.14em] text-rail">Pricing</p>
          <h2 className="mt-2 text-[34px] font-bold tracking-[-0.03em]">Clients are always free. You pay per workspace.</h2>
          <p className="mt-2 text-[15px] text-muted">Monthly, in USD. Taxes handled by our merchant of record. Cancel anytime.</p>
          <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-5" data-testid="pricing">
            {PLANS.map((p) => (
              <div key={p.id} className={"flex flex-col rounded-[16px] border p-5 " + (p.highlight ? "border-rail bg-rail-soft/40 shadow-[0_8px_30px_rgba(59,91,253,0.12)]" : "border-line bg-surface")}>
                <p className="flex items-center justify-between text-[15px] font-semibold">{p.name}{p.highlight && <span className="rounded-full bg-rail px-2 py-0.5 text-[11px] font-semibold text-white">Popular</span>}</p>
                <p className="mt-3"><span className="tabular text-[32px] font-bold tracking-tight">${p.price}</span><span className="text-[13px] text-muted">/mo</span></p>
                <p className="mt-1 min-h-[40px] text-[13px] text-muted">{p.blurb}</p>
                <ul className="mt-4 flex-1 space-y-2 text-[13.5px] text-ink-2">{p.features.map((x) => <li key={x} className="flex gap-2"><Icon d={ICONS.check} size={15} className="mt-0.5 shrink-0 text-approve" stroke={2.4} />{x}</li>)}</ul>
                <Link href={p.id === "free" ? "/dashboard" : "/settings#billing"} className={"btn mt-5 w-full " + (p.highlight ? "btn-primary" : "btn-secondary")}>{p.id === "free" ? "Start free" : "Choose " + p.name}</Link>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-[900px] px-5 py-20 sm:px-8">
        <h2 className="text-[30px] font-bold tracking-[-0.03em]">Questions</h2>
        <div className="mt-6 divide-y divide-line rounded-[16px] border border-line bg-surface">
          {[
            ["Is a CommitRail receipt legally binding?", "A receipt is strong evidence of who approved what, when, and on which exact terms. Whether it forms or amends a contract depends on your agreement and jurisdiction — CommitRail is not legal advice and does not replace your contract or e-signature tool."],
            ["Does my client need an account?", "No. They open a private link, review the change, type their name and decide. The link is a capability: only its SHA-256 hash is stored."],
            ["What if CommitRail disappears?", "Receipts are self-contained JSON with both signatures embedded. The CRP-1 spec, schemas, test vectors and verifier are Apache-2.0, so they keep verifying forever."],
            ["How is this different from e-signature tools?", "E-signature tools sign PDFs. CommitRail signs structured, machine-readable deltas — price, schedule, line items — chained to every earlier change, so totals reconcile automatically."]
          ].map(([q, a]) => (
            <details key={q} className="group px-5 py-4">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-4 text-[15px] font-semibold text-ink">{q}<Icon d={ICONS.plus} size={16} className="shrink-0 text-muted transition group-open:rotate-45" /></summary>
              <p className="mt-2 text-[14.5px] leading-relaxed text-ink-2">{a}</p>
            </details>
          ))}
        </div>
      </section>
      <SiteFooter />
    </div>
  );
}

function HeroReceipt() {
  return (
    <div className="relative" aria-label="Example receipt" role="img">
      <div className="absolute -inset-6 rounded-[32px] bg-gradient-to-br from-rail/30 to-mint/10 blur-2xl" aria-hidden="true" />
      <div className="relative rounded-[22px] border border-white/10 bg-white p-6 text-ink shadow-2xl shadow-black/40">
        <div className="flex items-center justify-between">
          <div>
            <p className="font-mono text-[12px] text-muted">CO-0003 · Atlas Coffee Co.</p>
            <p className="mt-1 text-[18px] font-bold tracking-tight">Subscription checkout & gift cards</p>
          </div>
          <span className="rounded-full bg-approve-bg px-2.5 py-1 text-[12px] font-semibold text-approve ring-1 ring-inset ring-approve/15">Approved</span>
        </div>
        <div className="mt-5 grid grid-cols-2 gap-3">
          <div className="rounded-[14px] bg-paper p-4"><p className="text-[11.5px] uppercase tracking-wider text-muted">Price</p><p className="tabular mt-1 text-[24px] font-bold">+$1,250.00</p><p className="tabular text-[12.5px] text-muted">$12,800 → $14,050</p></div>
          <div className="rounded-[14px] bg-paper p-4"><p className="text-[11.5px] uppercase tracking-wider text-muted">Schedule</p><p className="mt-1 text-[24px] font-bold">+4 days</p><p className="text-[12.5px] text-muted">25 Jan → 29 Jan 2027</p></div>
        </div>
        <div className="mt-4 space-y-2 text-[13px]">
          {[["Recurring subscription checkout", "+$1,350.00"], ["Digital gift cards", "+$450.00"], ["Static gift-card landing page", "−$550.00"]].map(([a, b]) => <div key={a} className="flex justify-between border-b border-line/70 pb-2 last:border-0"><span className="text-ink-2">{a}</span><span className="tabular font-medium">{b}</span></div>)}
        </div>
        <div className="mt-4 rounded-[14px] border border-line p-3">
          <p className="signature text-[24px] leading-none text-ink">Maya Chen</p>
          <p className="mt-1.5 text-[12px] text-muted">Signed by Maya Chen · Atlas Coffee Co. · receipt CR-000188</p>
        </div>
        <div className="mt-4 flex flex-wrap gap-2 text-[11.5px]">
          {["Ed25519 ✓", "JCS ✓", "Chain ✓", "Witness ✓"].map((x) => <span key={x} className="rounded-md bg-rail-soft px-2 py-1 font-mono text-rail">{x}</span>)}
        </div>
      </div>
    </div>
  );
}
