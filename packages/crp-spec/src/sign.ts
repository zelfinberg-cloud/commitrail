import { DOMAIN_SEPARATORS, type SignedKind } from "./constants.js";
import { signBytes, verifyBytesSync } from "./ed25519.js";
import { utf8Encode } from "./encoding.js";
import { CrpError } from "./errors.js";
import { withoutSignature } from "./hash.js";
import { canonicalize } from "./jcs.js";
import type { ChangeOrder, Receipt, SignatureEnvelope, Unsigned } from "./types.js";

/** Exact bytes that are signed: DOMAIN_SEPARATOR + 0x0A + JCS(artifact without "signature"). */
export function signingInput(kind: SignedKind, artifact: object): Uint8Array {
  return utf8Encode(DOMAIN_SEPARATORS[kind] + "\n" + canonicalize(withoutSignature(artifact)));
}

function sign<T extends { signature: SignatureEnvelope }>(kind: SignedKind, artifact: Unsigned<T> | T, privateKey: string): T {
  const unsigned = withoutSignature(artifact as object);
  const value = signBytes(signingInput(kind, unsigned), privateKey);
  return { ...unsigned, signature: { algorithm: "Ed25519", encoding: "base64url", value } } as unknown as T;
}

export const signChangeOrder = (co: Unsigned<ChangeOrder> | ChangeOrder, privateKey: string) => sign<ChangeOrder>("change_order", co, privateKey);
export const signReceipt = (r: Unsigned<Receipt> | Receipt, privateKey: string) => sign<Receipt>("receipt", r, privateKey);

/** Verifies the Ed25519 envelope of an artifact against a public key. Never throws. */
export function verifySignature(kind: SignedKind, artifact: unknown, publicKey: string): { valid: boolean; code?: string; message?: string } {
  try {
    if (!artifact || typeof artifact !== "object" || Array.isArray(artifact)) throw new CrpError("INVALID_ARTIFACT", "Artifact must be a JSON object.");
    const sig = (artifact as { signature?: Partial<SignatureEnvelope> }).signature;
    if (!sig || typeof sig !== "object") throw new CrpError("SIGNATURE_MISSING", "Artifact has no signature.");
    if (sig.algorithm !== "Ed25519") throw new CrpError("UNSUPPORTED_ALGORITHM", "Only Ed25519 signatures are supported.");
    if (sig.encoding !== "base64url") throw new CrpError("UNSUPPORTED_ENCODING", "Only base64url signature encoding is supported.");
    if (typeof sig.value !== "string") throw new CrpError("SIGNATURE_MISSING", "Signature value is missing.");
    return verifyBytesSync(signingInput(kind, artifact), sig.value, publicKey)
      ? { valid: true }
      : { valid: false, code: "SIGNATURE_INVALID", message: "Ed25519 signature does not match the canonical payload." };
  } catch (e) {
    const err = e instanceof CrpError ? e : new CrpError("SIGNATURE_INVALID", String((e as Error)?.message ?? e));
    return { valid: false, code: err.code, message: err.message };
  }
}
