import type { ChangeOrder } from "@crp-protocol/spec";
import { date, days, money } from "@/lib/format";

const KIND: Record<string, { label: string; cls: string }> = {
  add: { label: "Add", cls: "bg-rail-soft text-rail" },
  remove: { label: "Remove", cls: "bg-approve-bg text-approve" },
  change: { label: "Change", cls: "bg-pending-bg text-pending" }
};

/** Renders the signed change order exactly as the counterparty sees it. */
export function LineItems({ co }: { co: ChangeOrder }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-[14px] sm:min-w-[520px]" data-testid="line-items">
        <caption className="sr-only">Line items for {co.number}</caption>
        <thead>
          <tr className="border-b border-line text-left text-[12px] font-medium uppercase tracking-wider text-muted">
            <th scope="col" className="py-2.5 pr-3 font-medium">Item</th>
            <th scope="col" className="hidden py-2.5 px-3 text-right font-medium sm:table-cell">Qty</th>
            <th scope="col" className="hidden py-2.5 px-3 text-right font-medium sm:table-cell">Unit</th>
            <th scope="col" className="py-2.5 pl-3 text-right font-medium">Amount</th>
          </tr>
        </thead>
        <tbody>
          {co.line_items.map((li) => (
            <tr key={li.id} className="border-b border-line/70 last:border-0">
              <td className="py-3 pr-3">
                <span className={"mr-2 inline-block rounded-md px-1.5 py-0.5 text-[11px] font-semibold uppercase tracking-wide " + KIND[li.kind]!.cls}>{KIND[li.kind]!.label}</span>
                <span className="text-ink">{li.description}</span>
                <span className="tabular mt-0.5 block text-[12.5px] text-muted sm:hidden">{li.quantity} × {money(li.unit_amount_minor, co.currency)}</span>
              </td>
              <td className="tabular hidden py-3 px-3 text-right text-ink-2 sm:table-cell">{li.quantity}</td>
              <td className="tabular hidden py-3 px-3 text-right text-ink-2 sm:table-cell">{money(li.unit_amount_minor, co.currency)}</td>
              <td className={"tabular py-3 pl-3 text-right font-medium " + (li.amount_minor < 0 ? "text-approve" : "text-ink")}>{money(li.amount_minor, co.currency, true)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function Impact({ co, large = false }: { co: ChangeOrder; large?: boolean }) {
  const t = co.timeline;
  return (
    <div className={"grid gap-3 " + (large ? "sm:grid-cols-2" : "grid-cols-2")} data-testid="impact">
      <div className="rounded-[14px] border border-line bg-paper/60 p-4">
        <p className="text-[12px] font-medium uppercase tracking-wider text-muted">Price</p>
        <p className={"tabular mt-1 font-bold tracking-tight text-ink " + (large ? "text-[28px]" : "text-[22px]")} data-testid="impact-delta">{money(co.pricing.delta_minor, co.currency, true)}</p>
        <p className="tabular mt-1 text-[13px] text-muted">{money(co.pricing.previous_total_minor, co.currency)} → <span className="font-semibold text-ink">{money(co.pricing.new_total_minor, co.currency)}</span></p>
      </div>
      <div className="rounded-[14px] border border-line bg-paper/60 p-4">
        <p className="text-[12px] font-medium uppercase tracking-wider text-muted">Schedule</p>
        <p className={"mt-1 font-bold tracking-tight text-ink " + (large ? "text-[28px]" : "text-[22px]")}>{days(t.delta_days)}</p>
        <p className="mt-1 text-[13px] text-muted">{t.previous_due_date ? <>{date(t.previous_due_date)} → <span className="font-semibold text-ink">{date(t.new_due_date)}</span></> : "No fixed delivery date"}</p>
      </div>
    </div>
  );
}
