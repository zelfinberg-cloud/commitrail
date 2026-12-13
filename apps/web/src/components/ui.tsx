import type { DisplayStatus } from "@/server/services/change-orders";
import { money } from "@/lib/format";

const STATUS: Record<string, { label: string; cls: string; dot: string }> = {
  pending: { label: "Awaiting client", cls: "bg-pending-bg text-pending ring-pending/15", dot: "bg-[#e8a020]" },
  approved: { label: "Approved", cls: "bg-approve-bg text-approve ring-approve/15", dot: "bg-approve" },
  declined: { label: "Declined", cls: "bg-decline-bg text-decline ring-decline/15", dot: "bg-decline" },
  expired: { label: "Expired", cls: "bg-[#f2f4f7] text-[#475467] ring-[#475467]/10", dot: "bg-[#98a2b3]" },
  withdrawn: { label: "Withdrawn", cls: "bg-[#f2f4f7] text-[#475467] ring-[#475467]/10", dot: "bg-[#98a2b3]" },
  superseded: { label: "Superseded", cls: "bg-[#f2f4f7] text-[#475467] ring-[#475467]/10", dot: "bg-[#98a2b3]" }
};

export function StatusPill({ status }: { status: DisplayStatus | string }) {
  const s = STATUS[status] ?? STATUS.expired!;
  return (
    <span data-status={status} className={"inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-[12px] font-semibold ring-1 ring-inset " + s.cls}>
      <span className={"h-1.5 w-1.5 rounded-full " + s.dot} aria-hidden="true" />
      {s.label}
    </span>
  );
}

export function Card({ title, action, children, className = "", bodyClass = "p-5", id }: { title?: React.ReactNode; action?: React.ReactNode; children: React.ReactNode; className?: string; bodyClass?: string; id?: string }) {
  return (
    <section id={id} className={"card " + className}>
      {title && (
        <div className="flex items-center justify-between gap-3 border-b border-line px-5 py-3.5">
          <h2 className="text-[14.5px] font-semibold text-ink">{title}</h2>
          {action}
        </div>
      )}
      <div className={bodyClass}>{children}</div>
    </section>
  );
}

export function Delta({ minor, currency, className = "" }: { minor: number; currency: string; className?: string }) {
  return <span className={"tabular font-semibold " + (minor > 0 ? "text-ink" : minor < 0 ? "text-approve" : "text-muted") + " " + className}>{money(minor, currency, true)}</span>;
}

export function Icon({ d, size = 18, className = "", stroke = 1.8 }: { d: string; size?: number; className?: string; stroke?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={stroke} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={className}>
      <path d={d} />
    </svg>
  );
}

export const ICONS = {
  check: "M20 6 9 17l-5-5",
  x: "M18 6 6 18M6 6l12 12",
  shield: "M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10Z",
  shieldCheck: "M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10Zm-3.5-10.5 2.5 2.5 4.5-4.5",
  link: "M10 13a5 5 0 0 0 7.07 0l3-3a5 5 0 0 0-7.07-7.07l-1.5 1.5M14 11a5 5 0 0 0-7.07 0l-3 3a5 5 0 0 0 7.07 7.07l1.5-1.5",
  plus: "M12 5v14M5 12h14",
  doc: "M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9l-6-6Zm0 0v6h6M8 13h8M8 17h5",
  download: "M12 3v12m0 0-4-4m4 4 4-4M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2",
  clock: "M12 7v5l3 2m6-2a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z",
  lock: "M7 11V8a5 5 0 0 1 10 0v3M5 11h14v10H5z",
  key: "M15 7a3 3 0 1 1-6 0 3 3 0 0 1 6 0Zm-3 3v11m0-4h3m-3-3h2",
  eye: "M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Zm10 3a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z",
  arrowRight: "M5 12h14m-6-6 6 6-6 6",
  list: "M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01",
  settings: "M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6Zm7.4-3a7.4 7.4 0 0 0-.1-1.2l2-1.6-2-3.4-2.4 1a7.3 7.3 0 0 0-2-1.2L14.5 3h-5l-.4 2.6a7.3 7.3 0 0 0-2 1.2l-2.4-1-2 3.4 2 1.6a7.4 7.4 0 0 0 0 2.4l-2 1.6 2 3.4 2.4-1a7.3 7.3 0 0 0 2 1.2l.4 2.6h5l.4-2.6a7.3 7.3 0 0 0 2-1.2l2.4 1 2-3.4-2-1.6c.1-.4.1-.8.1-1.2Z",
  search: "M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14Zm9 16-4.35-4.35",
  calendar: "M8 2v4m8-4v4M3 10h18M5 4h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2Z",
  alert: "M12 9v4m0 4h.01M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0Z",
  undo: "M9 14 4 9l5-5M4 9h10.5a5.5 5.5 0 0 1 0 11H11"
} as const;
