import { base64urlDecodeStrict } from "./encoding.js";
import { decodePublicKey, generateKeyPair, keyPairFromSeed, type Ed25519KeyPair } from "./ed25519.js";
import { sha256Hex } from "./hash.js";
import type { KeyDocument, KeyEntry } from "./types.js";

/** Key identifier: "ed25519:" + first 16 hex chars of SHA-256(raw public key). */
export function keyIdFor(publicKey: string): string {
  return "ed25519:" + sha256Hex(decodePublicKey(publicKey)).slice(0, 16);
}

/** Human-comparable fingerprint of a public key. */
export function fingerprint(publicKey: string): string {
  const hex = sha256Hex(base64urlDecodeStrict(publicKey, 32));
  return "SHA256:" + (hex.slice(0, 32).match(/.{4}/g) ?? []).join(":");
}

export interface SigningKey extends Ed25519KeyPair {
  key_id: string;
}

export function newSigningKey(): SigningKey {
  const kp = generateKeyPair();
  return { ...kp, key_id: keyIdFor(kp.publicKey) };
}

export function signingKeyFromSeed(seed: Uint8Array): SigningKey {
  const kp = keyPairFromSeed(seed);
  return { ...kp, key_id: keyIdFor(kp.publicKey) };
}

export function keyDocument(orgId: string, name: string, keys: Omit<KeyEntry, "algorithm">[]): KeyDocument {
  return { type: "crp.keys.v1", org_id: orgId, name, keys: keys.map((k) => ({ ...k, algorithm: "Ed25519" as const })) };
}

/** Looks up a key by id across trusted key documents, returning the owning document too. */
export function findTrustedKey(docs: KeyDocument[], keyId: string): { doc: KeyDocument; key: KeyEntry } | null {
  for (const doc of docs) {
    const key = doc.keys.find((k) => k.key_id === keyId);
    if (key) return { doc, key };
  }
  return null;
}
