"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { CopyButton } from "./copy-button";
import { Icon, ICONS } from "./ui";

export function LinkActions({ id, pending, opens }: { id: string; pending: boolean; opens: number }) {
  const router = useRouter();
  const [url, setUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  async function call(path: string) {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/change-orders/" + id + path, { method: "POST" });
      const j = await res.json();
      if (!res.ok) return setError(j.error?.message ?? "Request failed.");
      if (j.share_url) setUrl(j.share_url);
      else router.refresh();
    } finally {
      setBusy(false);
    }
  }
  if (!pending) return <p className="text-[14px] text-muted">This change order is closed; no link is active.</p>;
  return (
    <div className="space-y-3" data-testid="link-actions">
      <p className="text-[14px] text-ink-2">{opens ? "Opened " + opens + " time" + (opens === 1 ? "" : "s") + "." : "Not opened yet."} Links are stored only as a hash, so issue a new one to share again; older links stop working.</p>
      {url && (
        <div className="space-y-2 rounded-[12px] border border-line bg-paper p-3">
          <code className="hash block break-all text-ink" data-testid="new-share-url">{url}</code>
          <div className="flex gap-2"><CopyButton value={url} label="Copy" className="btn btn-primary !py-1.5" /><Link className="btn btn-secondary !py-1.5" href={new URL(url).pathname}>Open</Link></div>
        </div>
      )}
      {error && <p role="alert" className="text-[13px] text-decline">{error}</p>}
      <div className="flex flex-wrap gap-2">
        <button type="button" className="btn btn-secondary !py-2" disabled={busy} onClick={() => call("/share-link")} data-testid="issue-link"><Icon d={ICONS.link} size={16} />Issue new link</button>
        <button type="button" className="btn btn-secondary !py-2 text-decline" disabled={busy} onClick={() => call("/withdraw")} data-testid="withdraw"><Icon d={ICONS.undo} size={16} />Withdraw</button>
      </div>
    </div>
  );
}
