"use client";
import { useState } from "react";
import { CopyButton } from "./copy-button";
import { dateTime } from "@/lib/format";

interface Tok { id: string; name: string; prefix: string; scopes: string[]; expires_at: string | null; last_used_at: string | null; revoked_at: string | null; created_at: string }
const SCOPES = ["change_orders:read", "change_orders:write", "receipts:read", "keys:read"];

export function ApiTokens({ initial }: { initial: Tok[] }) {
  const [tokens, setTokens] = useState(initial);
  const [name, setName] = useState("");
  const [scopes, setScopes] = useState<string[]>(["change_orders:read", "receipts:read"]);
  const [secret, setSecret] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  async function create(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const res = await fetch("/api/organizations/current/api-keys", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name, scopes }) });
    const j = await res.json();
    if (!res.ok) return setError(j.error?.message ?? "Could not create token.");
    setSecret(j.token);
    setTokens([j.data, ...tokens]);
    setName("");
  }
  async function revoke(id: string) {
    const res = await fetch("/api/organizations/current/api-keys/" + id, { method: "DELETE" });
    if (res.ok) setTokens(tokens.map((t) => (t.id === id ? { ...t, revoked_at: new Date().toISOString() } : t)));
  }
  return (
    <div className="grid gap-6 lg:grid-cols-[360px_minmax(0,1fr)]">
      <form onSubmit={create} className="space-y-3" data-testid="token-form">
        <div>
          <label htmlFor="tok-name" className="block text-[13px] font-medium text-ink-2">Token name</label>
          <input id="tok-name" className="field mt-1.5" value={name} onChange={(e) => setName(e.target.value)} placeholder="Invoicing sync" />
        </div>
        <fieldset>
          <legend className="text-[13px] font-medium text-ink-2">Scopes</legend>
          <div className="mt-1.5 grid grid-cols-2 gap-1.5">
            {SCOPES.map((s) => (
              <label key={s} className="flex items-center gap-2 font-mono text-[12px] text-ink-2"><input type="checkbox" className="accent-[#3b5bfd]" checked={scopes.includes(s)} onChange={(e) => setScopes(e.target.checked ? [...scopes, s] : scopes.filter((x) => x !== s))} />{s}</label>
            ))}
          </div>
        </fieldset>
        {error && <p role="alert" className="text-[13px] text-decline">{error}</p>}
        <button className="btn btn-primary" type="submit">Create token</button>
        {secret && (
          <div className="rounded-[12px] border border-line bg-paper p-3" data-testid="token-secret">
            <p className="text-[12.5px] font-medium text-ink">Copy this token now — it won’t be shown again.</p>
            <code className="hash mt-1 block break-all text-ink">{secret}</code>
            <CopyButton value={secret} className="btn btn-secondary mt-2 !py-1.5" />
          </div>
        )}
      </form>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[520px] text-[13.5px]">
          <caption className="sr-only">API tokens</caption>
          <thead><tr className="border-b border-line text-left text-[12px] uppercase tracking-wider text-muted"><th scope="col" className="py-2 pr-3 font-medium">Name</th><th scope="col" className="py-2 pr-3 font-medium">Prefix</th><th scope="col" className="py-2 pr-3 font-medium">Created</th><th scope="col" className="py-2 font-medium"><span className="sr-only">Actions</span></th></tr></thead>
          <tbody>
            {tokens.length === 0 && <tr><td colSpan={4} className="py-6 text-center text-muted">No API tokens yet. Use them to create change orders from your own tools.</td></tr>}
            {tokens.map((t) => (
              <tr key={t.id} className="border-b border-line/70 last:border-0">
                <td className="py-2.5 pr-3 text-ink">{t.name}<span className="block font-mono text-[11.5px] text-muted">{t.scopes.join(" ")}</span></td>
                <td className="py-2.5 pr-3 font-mono text-[12px]">{t.prefix}…</td>
                <td className="py-2.5 pr-3 text-muted">{dateTime(t.created_at)}</td>
                <td className="py-2.5 text-right">{t.revoked_at ? <span className="text-muted">Revoked</span> : <button type="button" className="text-[13px] font-medium text-decline hover:underline" onClick={() => revoke(t.id)}>Revoke</button>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
