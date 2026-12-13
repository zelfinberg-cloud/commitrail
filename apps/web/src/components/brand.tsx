import Link from "next/link";

export function Mark({ size = 28 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
      <rect width="64" height="64" rx="15" fill="#3B5BFD" />
      <path d="M14 19h36M14 45h36" stroke="#fff" strokeOpacity=".38" strokeWidth="5" strokeLinecap="round" />
      <path d="m20 32.5 8 7.5 16.5-16" fill="none" stroke="#fff" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function Logo({ dark = true, href = "/" }: { dark?: boolean; href?: string }) {
  return (
    <Link href={href} className="flex items-center gap-2.5" aria-label="CommitRail home">
      <Mark />
      <span className={"text-[16px] font-semibold tracking-[-0.01em] " + (dark ? "text-white" : "text-ink")}>CommitRail</span>
    </Link>
  );
}

export function SiteNav() {
  return (
    <header className="sticky top-0 z-30 border-b border-white/[0.06] bg-night/80 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-[1200px] items-center justify-between px-5 sm:px-8">
        <Logo />
        <nav aria-label="Main" className="flex items-center gap-1 text-[14px] text-white/70 sm:gap-6">
          <Link className="hidden hover:text-white sm:inline" href="/#how">How it works</Link>
          <Link className="hidden hover:text-white sm:inline" href="/#protocol">Protocol</Link>
          <Link className="hidden hover:text-white sm:inline" href="/#pricing">Pricing</Link>
          <Link className="hidden hover:text-white md:inline" href="/verify">Verify a receipt</Link>
          <Link className="btn ml-2 bg-white !py-2 text-night hover:bg-white/90" href="/dashboard">Open dashboard</Link>
        </nav>
      </div>
    </header>
  );
}

export function SiteFooter() {
  return (
    <footer className="border-t border-line bg-surface">
      <div className="mx-auto flex max-w-[1200px] flex-col gap-6 px-5 py-10 text-[13.5px] text-muted sm:flex-row sm:items-center sm:justify-between sm:px-8">
        <div className="flex items-center gap-3">
          <Logo dark={false} />
          <span className="hidden sm:inline">·</span>
          <span>Open CRP-1 protocol · Apache-2.0</span>
        </div>
        <nav aria-label="Footer" className="flex flex-wrap gap-x-6 gap-y-2">
          <Link className="hover:text-ink" href="/verify">Verify a receipt</Link>
          <a className="hover:text-ink" href="https://github.com/zelfinberg-cloud/commitrail">GitHub</a>
          <a className="hover:text-ink" href="https://github.com/zelfinberg-cloud/commitrail/blob/main/docs/CRP-1.md">Spec</a>
          <a className="hover:text-ink" href="/.well-known/crp-keys.json">Witness keys</a>
        </nav>
      </div>
    </footer>
  );
}
