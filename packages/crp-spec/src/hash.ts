import { sha256 as nobleSha256 } from "@noble/hashes/sha2.js";
import { bytesToHex, utf8Encode } from "./encoding.js";
import { canonicalBytes } from "./jcs.js";

/** Lowercase hexadecimal SHA-256 of bytes or of a UTF-8 string. Identical in Node and browsers. */
export function sha256Hex(data: Uint8Array | string): string {
  return bytesToHex(nobleSha256(typeof data === "string" ? utf8Encode(data) : data));
}

/** SHA-256 over the RFC 8785 canonical form of a JSON value. */
export function sha256Canonical(value: unknown): string {
  return sha256Hex(canonicalBytes(value));
}

/** Shallow copy without the top-level "signature" property. */
export function withoutSignature<T extends object>(artifact: T): Omit<T, "signature"> {
  const copy: Record<string, unknown> = { ...(artifact as Record<string, unknown>) };
  delete copy.signature;
  return copy as Omit<T, "signature">;
}

/**
 * Document hash of a CRP-1 artifact: SHA-256(JCS(artifact)) INCLUDING its signature.
 * This binds a receipt or child change order to one exact signed document.
 */
export function documentSha256(artifact: object): string {
  return sha256Canonical(artifact);
}

/** Deterministic RFC 9562 version-8 UUID derived from a seed string (fixtures and demo data). */
export function deterministicUuid(seed: string): string {
  const h = nobleSha256(utf8Encode(seed)).slice(0, 16);
  h[6] = (h[6]! & 0x0f) | 0x80;
  h[8] = (h[8]! & 0x3f) | 0x80;
  const x = bytesToHex(h);
  return x.slice(0, 8) + "-" + x.slice(8, 12) + "-" + x.slice(12, 16) + "-" + x.slice(16, 20) + "-" + x.slice(20);
}
