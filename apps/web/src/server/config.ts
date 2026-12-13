import { join, resolve } from "node:path";

/** Centralised server configuration. Secrets are read from the environment only. */
export const config = {
  get databasePath(): string {
    const url = process.env.DATABASE_URL ?? "file:./.data/commitrail.db";
    if (!url.startsWith("file:")) throw new Error("Only file: SQLite URLs are supported by the bundled adapter.");
    return resolve(url.slice("file:".length));
  },
  get migrationsDir(): string {
    return process.env.CRP_MIGRATIONS_DIR ?? join(process.cwd(), "migrations", "sqlite");
  },
  get demoDir(): string {
    return process.env.CRP_DEMO_DIR ?? resolve(process.cwd(), "..", "..", "examples", "agency-demo");
  },
  get autoSeed(): boolean {
    return process.env.CRP_AUTO_SEED !== "false";
  },
  /** "local" binds the dashboard to the seeded owner for local-first installs and demos. */
  get authMode(): "local" | "disabled" {
    if (process.env.COMMITRAIL_AUTH_MODE === "local") return "local";
    if (process.env.COMMITRAIL_AUTH_MODE === "disabled") return "disabled";
    return process.env.NODE_ENV === "production" && process.env.COMMITRAIL_DEPLOYMENT === "cloud" ? "disabled" : "local";
  },
  get appUrl(): string {
    return (process.env.APP_URL ?? "http://localhost:3100").replace(/\/$/, "");
  },
  /** Optional AES-256-GCM secret for private keys at rest. Required when COMMITRAIL_DEPLOYMENT=cloud. */
  get keyEncryptionSecret(): string {
    return process.env.CRP_KEY_ENCRYPTION_SECRET ?? "";
  },
  /** Optional production witness key (base64url Ed25519 seed). Without it the public demo witness key is used. */
  get witnessPrivateKey(): string {
    return process.env.CRP_WITNESS_PRIVATE_KEY ?? "";
  },
  get witnessName(): string {
    return process.env.CRP_WITNESS_NAME ?? "CommitRail Cloud";
  },
  get shareLinkDays(): number {
    const n = Number(process.env.CRP_SHARE_LINK_DAYS ?? 30);
    return Number.isInteger(n) && n > 0 && n <= 365 ? n : 30;
  },
  paddle: {
    get apiKey() { return process.env.PADDLE_API_KEY ?? ""; },
    get webhookSecret() { return process.env.PADDLE_WEBHOOK_SECRET ?? ""; },
    get apiBase() { return process.env.PADDLE_ENVIRONMENT === "production" ? "https://api.paddle.com" : "https://sandbox-api.paddle.com"; },
    get prices(): Record<"solo" | "studio" | "agency" | "network", string> {
      return { solo: process.env.PADDLE_PRICE_SOLO ?? "", studio: process.env.PADDLE_PRICE_STUDIO ?? "", agency: process.env.PADDLE_PRICE_AGENCY ?? "", network: process.env.PADDLE_PRICE_NETWORK ?? "" };
    },
    get webhookToleranceSeconds() { return Number(process.env.PADDLE_WEBHOOK_TOLERANCE_SECONDS ?? 300); }
  }
};
