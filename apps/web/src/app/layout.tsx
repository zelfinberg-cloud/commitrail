import type { Metadata, Viewport } from "next";
import { headers } from "next/headers";
import "@fontsource-variable/inter";
import "@fontsource-variable/jetbrains-mono";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "CommitRail — Every change deserves a receipt", template: "%s · CommitRail" },
  description: "Send scope changes and change orders as a zero-login link. Clients approve in one click and both sides keep a cryptographically signed, offline-verifiable receipt. Open CRP-1 protocol, Apache-2.0.",
  icons: { icon: "/icon.svg" }
};

export const viewport: Viewport = { themeColor: "#0B1020", width: "device-width", initialScale: 1 };

/** Every page is rendered per request so the proxy's CSP nonce reaches Next.js scripts. */
export default async function RootLayout({ children }: { children: React.ReactNode }) {
  await headers();
  return (
    <html lang="en">
      <body className="min-h-screen bg-paper font-sans text-ink antialiased">{children}</body>
    </html>
  );
}
