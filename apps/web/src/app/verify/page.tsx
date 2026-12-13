import { readFileSync } from "node:fs";
import { join } from "node:path";
import { SiteFooter, SiteNav } from "@/components/brand";
import { Verifier } from "@/components/verifier";
import { config } from "@/server/config";

export const metadata = { title: "Verify a receipt" };

export default function VerifyPage() {
  const demo = readFileSync(join(config.demoDir, "receipts", "CR-000184.crp.json"), "utf8");
  return (
    <div className="min-h-screen bg-paper">
      <SiteNav />
      <main className="mx-auto max-w-[1200px] px-5 py-12 sm:px-8">
        <p className="text-[12px] font-semibold uppercase tracking-[0.14em] text-rail">CRP-1 verifier</p>
        <h1 className="mt-2 text-[34px] font-bold tracking-[-0.03em] text-ink">Verify a commitment receipt</h1>
        <p className="mt-2 max-w-[640px] text-[15.5px] text-ink-2">Check that a change order or approval receipt is authentic and unaltered. Nothing is uploaded: the open-source verifier runs in your browser, and the same checks run offline with <code className="font-mono text-[14px]">crp verify</code>.</p>
        <div className="mt-8"><Verifier demo={demo} /></div>
      </main>
      <SiteFooter />
    </div>
  );
}
