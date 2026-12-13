"use client";
import { addDays, formatDays } from "@crp-protocol/spec";
import Link from "next/link";
import { useMemo, useState } from "react";
import { CopyButton } from "./copy-button";
import { Icon, ICONS } from "./ui";
import { date, money } from "@/lib/format";

interface Eng { id: string; title: string; client_name: string; client_organization: string; client_email: string; baseline_reference: string; currency: string; current_total_minor: number; current_due_date: string | null; pending: number }
interface Line { key: number; kind: "add" | "remove" | "change"; description: string; quantity: string; unit: string }

const toMinor = (s: string): number | null => {
  const t = s.replace(/[,\s]/g, "");
  if (!/^-?\d+(\.\d{1,2})?$/.test(t)) return null;
  return Math.round(Number(t) * 100);
};

export function ChangeOrderEditor({ engagements, orgName }: { engagements: Eng[]; orgName: string }) {
  const [engId, setEngId] = useState(engagements[0]?.id ?? "new");
  const [ne, setNe] = useState({ title: "", client_name: "", client_organization: "", client_email: "", baseline_reference: "", baseline_total: "", currency: "USD", due_date: "" });
  const [title, setTitle] = useState("");
  const [summary, setSummary] = useState("");
  const [lines, setLines] = useState<Line[]>([{ key: 1, kind: "add", description: "", quantity: "1", unit: "" }]);
  const [deltaDays, setDeltaDays] = useState("0");
  const [expires, setExpires] = useState("14");
  const [terms, setTerms] = useState("Billed with the next milestone invoice. All other terms of the baseline agreement are unchanged.");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<{ message: string; field?: string } | null>(null);
  const [created, setCreated] = useState<{ id: string; number: string; url: string; path: string } | null>(null);

  const eng = engagements.find((e) => e.id === engId) ?? null;
  const currency = eng?.currency ?? ne.currency;
  const prevTotal = eng ? eng.current_total_minor : toMinor(ne.baseline_total) ?? 0;
  const prevDue = eng ? eng.current_due_date : ne.due_date || null;
  const computed = useMemo(() => lines.map((l) => {
    const q = Number(l.quantity);
    const u = toMinor(l.unit);
    if (!Number.isInteger(q) || q < 1 || u === null) return null;
    return (l.kind === "remove" ? -1 : 1) * q * u;
  }), [lines]);
  const delta = computed.reduce<number>((s, v) => s + (v ?? 0), 0);
  const dd = Number.parseInt(deltaDays || "0", 10) || 0;
  let newDue: string | null = null;
  try { newDue = prevDue ? addDays(prevDue, dd) : null; } catch { newDue = null; }

  const update = (key: number, patch: Partial<Line>) => setLines((ls) => ls.map((l) => (l.key === key ? { ...l, ...patch } : l)));

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const items = lines.map((l, i) => ({ kind: l.kind, description: l.description, quantity: Number(l.quantity), unit_amount_minor: toMinor(l.unit), i }));
    const badLine = items.find((it) => !it.description.trim() || !Number.isInteger(it.quantity) || it.quantity < 1 || it.unit_amount_minor === null || (it.kind !== "change" && it.unit_amount_minor < 0));
    if (badLine) return setError({ message: "Line " + (badLine.i + 1) + " needs a description, a whole quantity and a price.", field: "line-" + badLine.i });
    const body: Record<string, unknown> = { title, summary, terms, delta_days: dd, expires_in_days: Number(expires), line_items: items.map(({ i: _i, ...it }) => it) };
    if (eng) body.engagement_id = eng.id;
    else body.engagement = { title: ne.title, client_name: ne.client_name, client_organization: ne.client_organization, client_email: ne.client_email, baseline_reference: ne.baseline_reference, baseline_total_minor: toMinor(ne.baseline_total), currency: ne.currency, due_date: ne.due_date || null };
    setBusy(true);
    try {
      const res = await fetch("/api/change-orders", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const j = await res.json();
      if (!res.ok) return setError({ message: j.error?.message ?? "Could not create the change order.", field: j.error?.details?.field });
      setCreated({ id: j.data.id, number: j.data.number, url: j.share_url, path: new URL(j.share_url).pathname });
    } catch {
      setError({ message: "Network error. Please try again." });
    } finally {
      setBusy(false);
    }
  }

  if (created) {
    return (
      <div className="px-5 py-10 sm:px-10">
        <div className="card animate-rise mx-auto max-w-[680px] p-8 text-center" data-testid="created-panel">
          <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-approve-bg text-approve"><Icon d={ICONS.check} size={28} stroke={2.4} /></span>
          <h2 className="mt-4 text-[22px] font-bold tracking-tight">{created.number} is signed and ready to send</h2>
          <p className="mx-auto mt-2 max-w-[480px] text-[14.5px] text-muted">Share this private link with your client. They can review and approve without an account, and you both get a signed receipt.</p>
          <div className="mt-6 flex items-center gap-2 rounded-[12px] border border-line bg-paper p-2 pl-4 text-left">
            <Icon d={ICONS.link} className="shrink-0 text-muted" />
            <code className="hash min-w-0 flex-1 truncate text-[13px] text-ink" data-testid="share-url">{created.url}</code>
            <CopyButton value={created.url} label="Copy link" className="btn btn-primary !py-2" testId="copy-share-url" />
          </div>
          <p className="mt-2 text-[12.5px] text-muted">Only a hash of this link is stored. If you lose it, issue a new one from the change order page.</p>
          <div className="mt-7 flex flex-wrap justify-center gap-3">
            <Link className="btn btn-secondary" href={created.path} data-testid="open-client-view"><Icon d={ICONS.eye} />Open client view</Link>
            <Link className="btn btn-secondary" href={"/dashboard/co/" + created.id}><Icon d={ICONS.doc} />View change order</Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={submit} className="grid gap-6 px-5 py-7 sm:px-10 xl:grid-cols-[minmax(0,1fr)_380px]" noValidate data-testid="co-editor">
      <div className="space-y-6">
        <section className="card p-5" aria-labelledby="eng-h">
          <h2 id="eng-h" className="text-[14.5px] font-semibold">Engagement</h2>
          <label className="mt-3 block text-[13px] font-medium text-ink-2" htmlFor="engagement">Which signed agreement does this change?</label>
          <select id="engagement" className="field mt-1.5" value={engId} onChange={(e) => setEngId(e.target.value)} data-testid="engagement-select">
            {engagements.map((e) => <option key={e.id} value={e.id}>{e.title} ({e.baseline_reference})</option>)}
            <option value="new">+ New engagement…</option>
          </select>
          {eng ? (
            <p className="mt-3 text-[13px] text-muted">Client: <span className="text-ink">{eng.client_name}, {eng.client_organization}</span> · approved total <span className="tabular text-ink">{money(eng.current_total_minor, eng.currency)}</span>{eng.current_due_date ? <> · due <span className="text-ink">{date(eng.current_due_date)}</span></> : null}{eng.pending ? <> · <span className="text-pending">{eng.pending} pending</span></> : null}</p>
          ) : (
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <Field label="Engagement title" id="ne-title" value={ne.title} onChange={(v) => setNe({ ...ne, title: v })} placeholder="Acme — website rebuild" error={error?.field === "engagement.title"} />
              <Field label="Baseline reference" id="ne-ref" value={ne.baseline_reference} onChange={(v) => setNe({ ...ne, baseline_reference: v })} placeholder="SOW-2026-001" error={error?.field === "engagement.baseline_reference"} />
              <Field label="Client name" id="ne-client" value={ne.client_name} onChange={(v) => setNe({ ...ne, client_name: v })} placeholder="Jordan Lee" error={error?.field === "engagement.client_name"} />
              <Field label="Client company" id="ne-org" value={ne.client_organization} onChange={(v) => setNe({ ...ne, client_organization: v })} placeholder="Acme Inc." />
              <Field label="Client email" id="ne-email" type="email" value={ne.client_email} onChange={(v) => setNe({ ...ne, client_email: v })} placeholder="jordan@acme.com" error={error?.field === "engagement.client_email"} />
              <div className="grid grid-cols-[1fr_96px] gap-2">
                <Field label="Baseline total" id="ne-total" value={ne.baseline_total} onChange={(v) => setNe({ ...ne, baseline_total: v })} placeholder="12,000.00" inputMode="decimal" error={error?.field === "engagement.baseline_total_minor"} />
                <div>
                  <label htmlFor="ne-cur" className="block text-[13px] font-medium text-ink-2">Currency</label>
                  <select id="ne-cur" className="field mt-1.5" value={ne.currency} onChange={(e) => setNe({ ...ne, currency: e.target.value })}>{["USD", "GBP", "EUR", "AUD", "CAD", "NZD"].map((c) => <option key={c}>{c}</option>)}</select>
                </div>
              </div>
              <Field label="Current delivery date (optional)" id="ne-due" type="date" value={ne.due_date} onChange={(v) => setNe({ ...ne, due_date: v })} />
            </div>
          )}
        </section>

        <section className="card p-5" aria-labelledby="chg-h">
          <h2 id="chg-h" className="text-[14.5px] font-semibold">The change</h2>
          <div className="mt-3 space-y-3">
            <Field label="Title" id="title" value={title} onChange={setTitle} placeholder="Subscription checkout & gift cards" error={error?.field === "title"} testId="co-title" />
            <div>
              <label htmlFor="summary" className="block text-[13px] font-medium text-ink-2">Why is this changing? <span className="font-normal text-muted">(shown to the client)</span></label>
              <textarea id="summary" className="field mt-1.5 min-h-[84px]" value={summary} onChange={(e) => setSummary(e.target.value)} placeholder="Requested in Tuesday's call: …" data-testid="co-summary" />
            </div>
          </div>
          <h3 className="mt-6 text-[13px] font-semibold uppercase tracking-wider text-muted">Line items</h3>
          <div className="mt-2 space-y-2" data-testid="line-editor">
            {lines.map((l, i) => (
              <div role="group" aria-label={"Line " + (i + 1)} key={l.key} className={"grid grid-cols-[110px_minmax(0,1fr)] gap-2 rounded-[12px] border p-2.5 sm:grid-cols-[110px_minmax(0,1fr)_76px_120px_110px_36px] " + (error?.field === "line-" + i ? "border-decline/60 bg-decline-bg/40" : "border-line")}>
                <select aria-label={"Line " + (i + 1) + " type"} className="field !py-2" value={l.kind} onChange={(e) => update(l.key, { kind: e.target.value as Line["kind"] })} data-testid={"line-kind-" + i}>
                  <option value="add">Add</option><option value="remove">Remove</option><option value="change">Change</option>
                </select>
                <input aria-label={"Line " + (i + 1) + " description"} className="field !py-2" value={l.description} onChange={(e) => update(l.key, { description: e.target.value })} placeholder="What is added, removed or changed" data-testid={"line-desc-" + i} />
                <input aria-label={"Line " + (i + 1) + " quantity"} className="field tabular !py-2 text-right" inputMode="numeric" value={l.quantity} onChange={(e) => update(l.key, { quantity: e.target.value })} data-testid={"line-qty-" + i} />
                <input aria-label={"Line " + (i + 1) + " unit price"} className="field tabular !py-2 text-right" inputMode="decimal" value={l.unit} onChange={(e) => update(l.key, { unit: e.target.value })} placeholder="0.00" data-testid={"line-unit-" + i} />
                <output aria-label={"Line " + (i + 1) + " amount"} className={"tabular flex items-center justify-end text-[14px] font-semibold " + ((computed[i] ?? 0) < 0 ? "text-approve" : "text-ink")}>{computed[i] === null ? "—" : money(computed[i]!, currency, true)}</output>
                <button type="button" aria-label={"Remove line " + (i + 1)} disabled={lines.length === 1} onClick={() => setLines((ls) => ls.filter((x) => x.key !== l.key))} className="flex items-center justify-center rounded-[8px] text-muted hover:bg-paper hover:text-decline disabled:opacity-30"><Icon d={ICONS.x} size={16} /></button>
              </div>
            ))}
          </div>
          <button type="button" className="btn btn-secondary mt-3 !py-2" data-testid="add-line" onClick={() => setLines((ls) => [...ls, { key: Math.max(...ls.map((x) => x.key)) + 1, kind: "add", description: "", quantity: "1", unit: "" }])}><Icon d={ICONS.plus} size={16} />Add line</button>

          <div className="mt-6 grid gap-3 sm:grid-cols-3">
            <Field label="Schedule change (days)" id="delta-days" value={deltaDays} onChange={setDeltaDays} inputMode="numeric" error={error?.field === "delta_days"} testId="delta-days" />
            <div>
              <label htmlFor="expires" className="block text-[13px] font-medium text-ink-2">Link expires after</label>
              <select id="expires" className="field mt-1.5" value={expires} onChange={(e) => setExpires(e.target.value)}>{["3", "7", "14", "30", "60", "90"].map((d) => <option key={d} value={d}>{d} days</option>)}</select>
            </div>
          </div>
          <div className="mt-3">
            <label htmlFor="terms" className="block text-[13px] font-medium text-ink-2">Terms</label>
            <textarea id="terms" className="field mt-1.5 min-h-[64px]" value={terms} onChange={(e) => setTerms(e.target.value)} />
          </div>
        </section>
      </div>

      <aside className="xl:sticky xl:top-6 xl:self-start">
        <div className="card overflow-hidden" data-testid="editor-preview">
          <div className="bg-night px-5 py-4 text-white">
            <p className="text-[12px] uppercase tracking-wider text-white/50">Your client will approve</p>
            <p className="mt-1 truncate text-[16px] font-semibold">{title || "Untitled change"}</p>
            <p className="text-[12.5px] text-white/60">from {orgName}{eng ? " · " + eng.client_organization : ""}</p>
          </div>
          <dl className="space-y-3 p-5 text-[14px]">
            <Row label="Current total" value={money(prevTotal, currency)} />
            <Row label="Change" value={<span data-testid="preview-delta" className={delta < 0 ? "text-approve" : ""}>{money(delta, currency, true)}</span>} strong />
            <div className="border-t border-line pt-3"><Row label="New total" value={<span data-testid="preview-total">{money(prevTotal + delta, currency)}</span>} strong /></div>
            <Row label="Schedule" value={formatDays(dd)} />
            <Row label="New delivery date" value={newDue ? date(newDue) : "—"} />
          </dl>
          <div className="border-t border-line bg-paper/60 p-5">
            {error && <p role="alert" className="mb-3 rounded-[10px] bg-decline-bg px-3 py-2 text-[13px] text-decline" data-testid="editor-error">{error.message}</p>}
            <button type="submit" disabled={busy} className="btn btn-primary w-full !py-3" data-testid="create-co">{busy ? "Signing…" : "Sign & create client link"}</button>
            <p className="mt-3 flex items-start gap-2 text-[12px] leading-relaxed text-muted"><Icon d={ICONS.lock} size={14} className="mt-0.5 shrink-0" />Signed with your organisation’s Ed25519 key. Once sent, the terms can’t be silently edited — any change needs a new change order.</p>
          </div>
        </div>
      </aside>
    </form>
  );
}

function Row({ label, value, strong }: { label: string; value: React.ReactNode; strong?: boolean }) {
  return (
    <div className="flex items-baseline justify-between gap-3">
      <dt className="text-muted">{label}</dt>
      <dd className={"tabular text-right " + (strong ? "text-[16px] font-bold text-ink" : "text-ink")}>{value}</dd>
    </div>
  );
}

function Field({ label, id, value, onChange, placeholder, type = "text", inputMode, error, testId }: { label: string; id: string; value: string; onChange: (v: string) => void; placeholder?: string; type?: string; inputMode?: "decimal" | "numeric"; error?: boolean; testId?: string }) {
  return (
    <div>
      <label htmlFor={id} className="block text-[13px] font-medium text-ink-2">{label}</label>
      <input id={id} type={type} inputMode={inputMode} className={"field mt-1.5 " + (error ? "!border-decline" : "")} aria-invalid={error || undefined} value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} data-testid={testId} />
    </div>
  );
}
