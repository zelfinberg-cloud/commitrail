"use client";
import { consentText, type ChangeOrder, type Receipt } from "@crp-protocol/spec";
import Link from "next/link";
import { useState } from "react";
import { Icon, ICONS } from "./ui";
import { dateTime, money } from "@/lib/format";

type State = "open" | "approved" | "declined" | "expired" | "withdrawn" | "superseded" | "link_expired";

export function PortalDecision({ token, state, co, orgName, receipt: initial }: { token: string; state: State; co: ChangeOrder; orgName: string; receipt: Receipt | null }) {
  const [receipt, setReceipt] = useState<Receipt | null>(initial);
  const [outcome, setOutcome] = useState<"approved" | "declined">("approved");
  const [name, setName] = useState(co.counterparty.name);
  const [email, setEmail] = useState(co.counterparty.email);
  const [title, setTitle] = useState("");
  const [typed, setTyped] = useState("");
  const [consent, setConsent] = useState(false);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<{ message: string; field?: string } | null>(null);

  if (receipt) return <Decided receipt={receipt} token={token} />;
  if (state !== "open") {
    const msg: Record<string, string> = { expired: "This change order has expired.", withdrawn: orgName + " withdrew this change order.", superseded: "This change order is out of date because another change was approved first.", link_expired: "This link has expired." };
    return (
      <div className="card flex items-start gap-3 p-6" role="status" data-testid="portal-closed">
        <Icon d={ICONS.clock} className="mt-0.5 text-muted" />
        <div><p className="font-semibold text-ink">{msg[state] ?? "This change order is closed."}</p><p className="mt-1 text-[14px] text-muted">Ask {orgName} to send a new link if you still want to respond.</p></div>
      </div>
    );
  }

  const statement = consentText(co, outcome, name || co.counterparty.name);
  const approve = outcome === "approved";

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const res = await fetch("/api/portal/" + encodeURIComponent(token) + "/decision", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ outcome, name, email, title: title || null, typed_name: typed, consent, reason: reason || null }) });
      const j = await res.json();
      if (!res.ok) return setError({ message: j.error?.message ?? "Something went wrong.", field: j.error?.details?.field });
      setReceipt(j.document as Receipt);
    } catch {
      setError({ message: "Network error — your decision was not recorded. Please try again." });
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="card overflow-hidden" noValidate data-testid="decision-form" aria-labelledby="decide-h">
      <div className="border-b border-line px-6 py-5">
        <h2 id="decide-h" className="text-[18px] font-semibold tracking-tight">Your decision</h2>
        <p className="mt-1 text-[14px] text-muted">Approving changes the agreed price to <span className="tabular font-semibold text-ink">{money(co.pricing.new_total_minor, co.currency)}</span>. Either way, you and {orgName} each get the same signed receipt.</p>
        <div role="radiogroup" aria-label="Decision" className="mt-4 grid grid-cols-2 gap-2 rounded-[12px] bg-paper p-1 ring-1 ring-line">
          {(["approved", "declined"] as const).map((o) => (
            <button key={o} type="button" role="radio" aria-checked={outcome === o} data-testid={"choose-" + o} onClick={() => { setOutcome(o); setConsent(false); }}
              className={"flex items-center justify-center gap-2 rounded-[9px] py-2.5 text-[14px] font-semibold transition " + (outcome === o ? (o === "approved" ? "bg-surface text-approve shadow-sm ring-1 ring-line" : "bg-surface text-decline shadow-sm ring-1 ring-line") : "text-muted hover:text-ink")}>
              <Icon d={o === "approved" ? ICONS.check : ICONS.x} size={16} stroke={2.2} />{o === "approved" ? "Approve" : "Decline"}
            </button>
          ))}
        </div>
      </div>
      <div className="space-y-4 px-6 py-5">
        <div className="grid gap-3 sm:grid-cols-2">
          <Input id="p-name" label="Full name" value={name} onChange={setName} autoComplete="name" error={error?.field === "name"} testId="signer-name" />
          <Input id="p-email" label="Email" type="email" value={email} onChange={setEmail} autoComplete="email" error={error?.field === "email"} testId="signer-email" />
          <Input id="p-title" label="Role (optional)" value={title} onChange={setTitle} placeholder="e.g. Head of Digital" autoComplete="organization-title" />
        </div>
        {!approve && (
          <div>
            <label htmlFor="p-reason" className="block text-[13px] font-medium text-ink-2">Reason (optional, shared with {orgName})</label>
            <textarea id="p-reason" className="field mt-1.5 min-h-[72px]" value={reason} onChange={(e) => setReason(e.target.value)} data-testid="decline-reason" />
          </div>
        )}
        <div className={"rounded-[12px] border p-4 " + (approve ? "border-approve/25 bg-approve-bg/50" : "border-decline/25 bg-decline-bg/50")}>
          <p className="text-[12px] font-semibold uppercase tracking-wider text-muted">Statement you are signing</p>
          <p className="mt-1.5 text-[14px] leading-relaxed text-ink" data-testid="consent-text">{statement}</p>
          <label className="mt-3 flex cursor-pointer items-start gap-2.5 text-[14px] text-ink">
            <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} className="mt-0.5 h-4.5 w-4.5 accent-[#3b5bfd]" data-testid="consent-checkbox" aria-invalid={error?.field === "consent" || undefined} />
            I have read and agree to this statement.
          </label>
        </div>
        <div>
          <label htmlFor="p-typed" className="block text-[13px] font-medium text-ink-2">Sign by typing your full name</label>
          <input id="p-typed" className={"field signature mt-1.5 !py-3 !text-[22px] " + (error?.field === "typed_name" ? "!border-decline" : "")} value={typed} onChange={(e) => setTyped(e.target.value)} placeholder={name || "Your name"} autoComplete="off" data-testid="typed-name" aria-invalid={error?.field === "typed_name" || undefined} />
        </div>
        {error && <p role="alert" className="rounded-[10px] bg-decline-bg px-3 py-2 text-[13.5px] text-decline" data-testid="decision-error">{error.message}</p>}
        <button type="submit" disabled={busy} className={"btn w-full !py-3.5 !text-[15px] text-white " + (approve ? "bg-approve hover:bg-[#08724f]" : "bg-decline hover:bg-[#a92633]")} data-testid="submit-decision">
          {busy ? "Signing…" : approve ? "Approve & sign" : "Decline & sign"}
        </button>
        <p className="text-center text-[12px] text-muted">We record your name, email, the time and a hash of your browser’s user agent. No account or password is created.</p>
      </div>
    </form>
  );
}

function Decided({ receipt, token }: { receipt: Receipt; token: string }) {
  const ok = receipt.decision.outcome === "approved";
  return (
    <section className="card animate-rise overflow-hidden" data-testid="decision-receipt" aria-live="polite">
      <div className={"flex items-center gap-4 px-6 py-5 " + (ok ? "bg-approve-bg" : "bg-decline-bg")}>
        <span className={"flex h-12 w-12 shrink-0 items-center justify-center rounded-full text-white " + (ok ? "bg-approve" : "bg-decline")}><Icon d={ok ? ICONS.check : ICONS.x} size={24} stroke={2.6} /></span>
        <div>
          <p className={"text-[18px] font-bold tracking-tight " + (ok ? "text-approve" : "text-decline")} data-testid="decision-outcome">{ok ? "Approved" : "Declined"} — receipt {receipt.number}</p>
          <p className="text-[13.5px] text-ink-2">Signed by {receipt.decision.signer.name} · {dateTime(receipt.decision.decided_at)}</p>
        </div>
      </div>
      <dl className="grid gap-x-6 gap-y-3 px-6 py-5 text-[13.5px] sm:grid-cols-2">
        <div><dt className="text-muted">Receipt</dt><dd className="font-mono text-ink" data-testid="receipt-number">{receipt.number}</dd></div>
        <div><dt className="text-muted">Change order</dt><dd className="text-ink">{receipt.change_order.number} · {money(receipt.change_order.pricing.delta_minor, receipt.change_order.currency, true)}</dd></div>
        <div className="sm:col-span-2"><dt className="text-muted">Witness signature</dt><dd className="hash text-ink">{receipt.witness.key_id} · {receipt.signature.value.slice(0, 44)}…</dd></div>
      </dl>
      <div className="flex flex-wrap gap-3 border-t border-line px-6 py-4">
        <a className="btn btn-secondary" href={"/api/portal/" + encodeURIComponent(token) + "/receipt"} download data-testid="download-receipt"><Icon d={ICONS.download} />Download receipt (.json)</a>
        <Link className="btn btn-secondary" href="/verify" data-testid="verify-link"><Icon d={ICONS.shieldCheck} />Verify it independently</Link>
      </div>
    </section>
  );
}

function Input({ id, label, value, onChange, type = "text", placeholder, autoComplete, error, testId }: { id: string; label: string; value: string; onChange: (v: string) => void; type?: string; placeholder?: string; autoComplete?: string; error?: boolean; testId?: string }) {
  return (
    <div>
      <label htmlFor={id} className="block text-[13px] font-medium text-ink-2">{label}</label>
      <input id={id} type={type} className={"field mt-1.5 " + (error ? "!border-decline" : "")} value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} autoComplete={autoComplete} aria-invalid={error || undefined} data-testid={testId} />
    </div>
  );
}
