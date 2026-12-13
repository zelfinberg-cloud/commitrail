"use client";
import { verifyDocument, type KeyDocument, type VerificationReport } from "@crp-protocol/spec";
import { useState } from "react";
import { Icon, ICONS } from "./ui";
import { days, money } from "@/lib/format";

/** Verifies CRP-1 documents entirely in the browser. Optionally pins this server's published keys. */
export function Verifier({ demo }: { demo: string }) {
  const [text, setText] = useState("");
  const [report, setReport] = useState<VerificationReport | null>(null);
  const [pinned, setPinned] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);

  async function run(input = text) {
    setBusy(true);
    try {
      let trustedKeys: KeyDocument[] | undefined;
      try {
        const doc = JSON.parse(input) as { change_order?: { originator?: { org_id?: string } }; originator?: { org_id?: string } };
        const orgId = doc.change_order?.originator?.org_id ?? doc.originator?.org_id;
        const fetchJson = async (u: string) => { const r = await fetch(u); return r.ok ? ((await r.json()) as KeyDocument) : null; };
        const [w, o] = await Promise.all([fetchJson("/.well-known/crp-keys.json"), orgId && /^[0-9a-f-]{36}$/.test(orgId) ? fetchJson("/api/public/keys/" + orgId) : Promise.resolve(null)]);
        if (w && o) trustedKeys = [w, o];
      } catch {
        trustedKeys = undefined;
      }
      const r = verifyDocument(input, { trustedKeys });
      setPinned(!!trustedKeys && r.status !== "VALID_UNPINNED");
      setReport(r);
    } finally {
      setBusy(false);
    }
  }

  async function onFile(f: File | undefined) {
    if (!f) return;
    if (f.size > 2 * 1024 * 1024) return setReport(verifyDocument("{}"));
    const t = await f.text();
    setText(t);
    await run(t);
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <div className="card p-5">
        <label htmlFor="receipt-input" className="text-[14.5px] font-semibold">Receipt or change order JSON</label>
        <p className="mt-1 text-[13px] text-muted">Paste a <span className="font-mono">.crp.json</span> file or choose one. Verification runs locally in your browser.</p>
        <textarea id="receipt-input" className="field hash mt-3 min-h-[320px] !text-[12px]" spellCheck={false} value={text} onChange={(e) => setText(e.target.value)} placeholder='{ "crp": "1.0", "type": "crp.receipt.v1", ... }' data-testid="verify-input" />
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <button type="button" className="btn btn-primary" disabled={busy || !text.trim()} onClick={() => run()} data-testid="verify-button"><Icon d={ICONS.shieldCheck} size={16} />Verify</button>
          <button type="button" className="btn btn-secondary" onClick={() => { setText(demo); void run(demo); }} data-testid="load-demo">Load demo receipt</button>
          <label className="btn btn-secondary cursor-pointer">Choose file<input type="file" accept=".json,application/json" className="sr-only" onChange={(e) => onFile(e.target.files?.[0])} /></label>
        </div>
      </div>
      <div aria-live="polite">{report ? <ReportView r={report} pinned={pinned} /> : <Empty />}</div>
    </div>
  );
}

function Empty() {
  return (
    <div className="card flex h-full min-h-[300px] flex-col items-center justify-center p-8 text-center">
      <span className="flex h-12 w-12 items-center justify-center rounded-full bg-rail-soft text-rail"><Icon d={ICONS.shieldCheck} /></span>
      <p className="mt-3 font-semibold">Nothing verified yet</p>
      <p className="mt-1 max-w-[320px] text-[13.5px] text-muted">Every check — canonical JSON, both Ed25519 signatures, arithmetic, consent and timing — runs on this device.</p>
    </div>
  );
}

export function ReportView({ r, pinned, compact = false }: { r: VerificationReport; pinned: boolean | null; compact?: boolean }) {
  const ok = r.ok;
  const s = r.summary;
  return (
    <div className="card overflow-hidden" data-testid="verify-report" data-status={r.status}>
      <div className={"flex items-center gap-3 px-5 py-4 " + (ok ? "bg-approve-bg" : "bg-decline-bg")}>
        <span className={"flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-white " + (ok ? "bg-approve" : "bg-decline")}><Icon d={ok ? ICONS.check : ICONS.x} size={20} stroke={2.6} /></span>
        <div className="min-w-0">
          <p className={"text-[17px] font-bold tracking-tight " + (ok ? "text-approve" : "text-decline")} data-testid="verify-status">{ok ? (r.status === "VALID" ? "Valid — keys pinned" : "Valid signature") : "Invalid — do not trust"}</p>
          <p className="truncate text-[13px] text-ink-2">{[s.number, s.change_order_number, s.outcome, pinned ? "pinned to published keys" : null].filter(Boolean).join(" · ")}</p>
        </div>
      </div>
      {!compact && s.currency && s.delta_minor !== null && (
        <dl className="grid grid-cols-3 gap-3 border-b border-line px-5 py-4 text-[13px]">
          <div><dt className="text-muted">Price change</dt><dd className="tabular font-semibold text-ink">{money(s.delta_minor, s.currency, true)}</dd></div>
          <div><dt className="text-muted">New total</dt><dd className="tabular font-semibold text-ink">{money(s.new_total_minor ?? 0, s.currency)}</dd></div>
          <div><dt className="text-muted">Schedule</dt><dd className="font-semibold text-ink">{days(s.delta_days ?? 0)}</dd></div>
        </dl>
      )}
      <ul className="divide-y divide-line">
        {r.checks.map((c) => (
          <li key={c.id} className="flex gap-3 px-5 py-2.5" data-check={c.id} data-check-status={c.status}>
            <span className={"mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full " + (c.status === "pass" ? "bg-approve-bg text-approve" : c.status === "warn" ? "bg-pending-bg text-pending" : "bg-decline-bg text-decline")}><Icon d={c.status === "pass" ? ICONS.check : c.status === "warn" ? ICONS.alert : ICONS.x} size={12} stroke={2.6} /></span>
            <div className="min-w-0"><p className="text-[13.5px] font-medium text-ink">{c.label}</p>{!compact && <p className="text-[12.5px] leading-snug text-muted">{c.detail}</p>}</div>
          </li>
        ))}
      </ul>
    </div>
  );
}
