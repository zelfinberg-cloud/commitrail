import { createCipheriv, createDecipheriv, createHash, randomBytes, randomUUID, timingSafeEqual } from "node:crypto";
import { config } from "../config";

export const sha256 = (s: string | Buffer) => createHash("sha256").update(s).digest("hex");
export const newId = () => randomUUID();
/** RFC 3339 UTC timestamp without milliseconds (CRP-1 canonical form). */
export const nowIso = () => new Date().toISOString().replace(/\.\d{3}Z$/, "Z");

/** 256-bit random token, base64url. */
export const randomToken = (bytes = 32) => randomBytes(bytes).toString("base64url");

export function timingSafeEqualHex(a: string, b: string): boolean {
  if (a.length !== b.length || !/^[0-9a-f]*$/i.test(a) || !/^[0-9a-f]*$/i.test(b)) return false;
  return timingSafeEqual(Buffer.from(a, "hex"), Buffer.from(b, "hex"));
}

/** Seals a private key at rest with AES-256-GCM when CRP_KEY_ENCRYPTION_SECRET is set. */
export function sealSecret(plain: string): string {
  const secret = config.keyEncryptionSecret;
  if (!secret) {
    if (process.env.COMMITRAIL_DEPLOYMENT === "cloud") throw new Error("CRP_KEY_ENCRYPTION_SECRET is required in cloud deployments.");
    return "plain:" + plain;
  }
  const key = createHash("sha256").update(secret).digest();
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", key, iv);
  const ct = Buffer.concat([c.update(plain, "utf8"), c.final()]);
  return "v1:" + [iv, c.getAuthTag(), ct].map((b) => b.toString("base64url")).join(".");
}

export function openSecret(sealed: string): string {
  if (sealed.startsWith("plain:")) return sealed.slice(6);
  if (!sealed.startsWith("v1:")) throw new Error("Unknown sealed secret format.");
  const secret = config.keyEncryptionSecret;
  if (!secret) throw new Error("CRP_KEY_ENCRYPTION_SECRET is required to unseal keys.");
  const [iv, tag, ct] = sealed.slice(3).split(".").map((s) => Buffer.from(s, "base64url"));
  const d = createDecipheriv("aes-256-gcm", createHash("sha256").update(secret).digest(), iv!);
  d.setAuthTag(tag!);
  return Buffer.concat([d.update(ct!), d.final()]).toString("utf8");
}
