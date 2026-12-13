"use client";
import { useState } from "react";
import { Icon, ICONS } from "./ui";

interface PlanInfo { id: string; name: string; price: number; blurb: string; features: string[]; highlight?: boolean }

export function BillingActions({ plans, current }: { plans: PlanInfo[]; current: string }) {
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  async function checkout(plan: string) {
    setBusy(plan);
    setMessage(null);
    try {
      const res = await fetch("/api/billing/checkout", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ plan }) });
      const j = await res.json();
      if (res.ok && j.checkout_url) window.location.assign(j.checkout_url);
      else setMessage(j.error?.message ?? "Checkout is unavailable.");
    } finally {
      setBusy(null);
    }
  }
  return (
    <div>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        {plans.map((p) => (
          <div key={p.id} className={"rounded-[14px] border p-4 " + (p.id === current ? "border-rail bg-rail-soft/40" : "border-line")}>
            <p className="text-[14px] font-semibold">{p.name}</p>
            <p className="tabular mt-1 text-[22px] font-bold">${p.price}<span className="text-[12px] font-normal text-muted">/mo</span></p>
            <p className="mt-1 min-h-[36px] text-[12.5px] text-muted">{p.blurb}</p>
            {p.id === current ? (
              <p className="mt-3 inline-flex items-center gap-1 text-[13px] font-semibold text-rail"><Icon d={ICONS.check} size={14} stroke={2.4} />Current plan</p>
            ) : p.id === "free" ? null : (
              <button type="button" className="btn btn-secondary mt-3 w-full !py-1.5" disabled={busy !== null} onClick={() => checkout(p.id)} data-testid={"checkout-" + p.id}>{busy === p.id ? "Opening…" : "Switch to " + p.name}</button>
            )}
          </div>
        ))}
      </div>
      {message && <p role="alert" className="mt-4 rounded-[10px] bg-pending-bg px-3 py-2 text-[13px] text-pending" data-testid="billing-message">{message}</p>}
    </div>
  );
}
