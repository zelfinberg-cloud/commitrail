import Link from "next/link";
import { Logo } from "./brand";
import { Icon, ICONS } from "./ui";
import { initials } from "@/lib/format";

const NAV = [
  { href: "/dashboard", label: "Change orders", icon: ICONS.list },
  { href: "/dashboard/new", label: "New change order", icon: ICONS.plus },
  { href: "/verify", label: "Verify a receipt", icon: ICONS.shieldCheck },
  { href: "/settings", label: "Settings & billing", icon: ICONS.settings }
];

export function AppShell({ active, orgName, plan, userName, children }: { active: string; orgName: string; plan: string; userName: string; children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen bg-paper">
      <aside className="sticky top-0 hidden h-screen w-[248px] shrink-0 flex-col bg-night px-4 py-5 text-white lg:flex">
        <div className="px-2"><Logo href="/dashboard" /></div>
        <div className="mt-7 flex items-center gap-3 rounded-[12px] border border-white/[0.07] bg-night-2 px-3 py-2.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-[9px] bg-gradient-to-br from-[#ffb86b] to-[#ff7a59] text-[13px] font-bold text-night" aria-hidden="true">{initials(orgName)}</span>
          <div className="min-w-0">
            <p className="truncate text-[14px] font-semibold">{orgName}</p>
            <p className="text-[11.5px] uppercase tracking-wider text-mint">{plan} plan</p>
          </div>
        </div>
        <nav aria-label="Dashboard" className="mt-6 space-y-1">
          {NAV.map((n) => (
            <Link key={n.href} href={n.href} aria-current={active === n.href ? "page" : undefined} className={"flex items-center gap-3 rounded-[10px] px-3 py-2 text-[14px] transition " + (active === n.href ? "bg-white/[0.09] font-medium text-white" : "text-white/60 hover:bg-white/[0.04] hover:text-white")}>
              <Icon d={n.icon} />
              {n.label}
            </Link>
          ))}
        </nav>
        <div className="mt-auto space-y-3">
          <div className="rounded-[12px] border border-white/[0.07] p-3 text-[12px] leading-relaxed text-white/50">
            Every client link shows <span className="text-white/80">“Verified by CommitRail”</span>. Receipts verify offline with the open <span className="font-mono text-white/80">crp</span> CLI.
          </div>
          <div className="flex items-center gap-2.5 px-1 text-[13px] text-white/70">
            <span className="flex h-7 w-7 items-center justify-center rounded-full bg-white/10 text-[11px] font-semibold" aria-hidden="true">{initials(userName)}</span>
            {userName}
          </div>
        </div>
      </aside>
      <div className="min-w-0 flex-1">
        <div className="flex items-center justify-between gap-3 bg-night px-4 py-3 lg:hidden">
          <Logo href="/dashboard" />
          <nav aria-label="Dashboard (mobile)" className="flex gap-1 overflow-x-auto">
            {NAV.map((n) => (
              <Link key={n.href} href={n.href} aria-label={n.label} className={"rounded-[8px] p-2 " + (active === n.href ? "bg-white/10 text-white" : "text-white/60")}><Icon d={n.icon} /></Link>
            ))}
          </nav>
        </div>
        <main>{children}</main>
      </div>
    </div>
  );
}

export function PageHeader({ eyebrow, title, children }: { eyebrow: string; title: string; children?: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-4 border-b border-line bg-surface px-5 py-6 sm:px-10">
      <div>
        <p className="text-[12px] font-semibold uppercase tracking-[0.14em] text-rail">{eyebrow}</p>
        <h1 className="mt-1 text-[26px] font-bold tracking-[-0.02em] text-ink">{title}</h1>
      </div>
      {children}
    </div>
  );
}

export function NotConfigured() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-paper px-6">
      <div className="card max-w-md p-8 text-center">
        <p className="text-[18px] font-semibold">Sign-in is not configured</p>
        <p className="mt-2 text-[14px] text-muted">This deployment runs with COMMITRAIL_AUTH_MODE=disabled. Set it to local for a single-workspace install, or connect an identity provider.</p>
      </div>
    </div>
  );
}
