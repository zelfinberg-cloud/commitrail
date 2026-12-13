"use client";
import { verifyReceipt, type Receipt } from "@crp-protocol/spec";
import { useMemo, useState } from "react";
import { ReportView } from "./verifier";
import { Icon, ICONS } from "./ui";
import { money } from "@/lib/format";

/** Landing-page demo: verify a real signed receipt, tamper with its price, watch verification fail. */
export function LiveVerifier({ receipt }: { receipt: Receipt }) {
  const [tampered, setTampered] = useState(false);
  const doc = useMemo(() => {
    if (!tampered) return receipt;
    const r = JSON.parse(JSON.stringify(receipt)) as Receipt;
    const li = r.change_order.line_items[0]!;
    li.unit_amount_minor = Math.round(li.unit_amount_minor / 2);
    li.amount_minor = li.quantity * li.unit_amount_minor;
    r.change_order.pricing.delta_minor = r.change_order.line_items.reduce((s, x) => s + x.amount_minor, 0);
    r.change_order.pricing.new_total_minor = r.change_order.pricing.previous_total_minor + r.change_order.pricing.delta_minor;
    return r;
  }, [tampered, receipt]);
  const report = useMemo(() => verifyReceipt(doc), [doc]);
  const co = doc.change_order;
  return (
    <div className="grid gap-6 lg:grid-cols-2" data-testid="live-verifier">
      <div className="rounded-[18px] border border-white/10 bg-night-2 p-5 text-white shadow-2xl shadow-black/30">
        <div className="flex items-center justify-between">
          <p className="font-mono text-[12px] text-white/50">{doc.number}.crp.json</p>
          <span className={"rounded-full px-2.5 py-1 text-[11px] font-semibold " + (tampered ? "bg-decline/20 text-[#ff8a95]" : "bg-mint/15 text-mint")}>{tampered ? "edited after signing" : "as signed"}</span>
        </div>
        <pre className="hash mt-4 max-h-[300px] overflow-auto rounded-[12px] bg-black/30 p-4 !text-[11.5px] leading-relaxed text-white/80">{JSON.stringify({ number: doc.number, change_order: { number: co.number, title: co.title, line_items: co.line_items.map((l) => ({ description: l.description, quantity: l.quantity, unit_amount_minor: l.unit_amount_minor })), pricing: co.pricing }, decision: { outcome: doc.decision.outcome, signer: doc.decision.signer.name, decided_at: doc.decision.decided_at }, signature: doc.signature.value.slice(0, 32) + "…" }, null, 2)}</pre>
        <div className="mt-4 flex flex-wrap items-center gap-2">
          {!tampered ? (
            <button type="button" className="btn bg-[#ff5f6d] text-white hover:bg-[#ef4a59]" onClick={() => setTampered(true)} data-testid="tamper-button"><Icon d={ICONS.alert} size={16} />Halve the price after signing</button>
          ) : (
            <button type="button" className="btn bg-white text-night hover:bg-white/90" onClick={() => setTampered(false)} data-testid="reset-button"><Icon d={ICONS.undo} size={16} />Restore original</button>
          )}
          <span className="tabular text-[13px] text-white/60">Delta now {money(co.pricing.delta_minor, co.currency, true)}</span>
        </div>
      </div>
      <ReportView r={report} pinned={null} compact />
    </div>
  );
}
