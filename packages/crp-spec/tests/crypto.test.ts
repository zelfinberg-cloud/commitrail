import { describe, expect, it } from "vitest";
import { base64urlEncode, fingerprint, keyIdFor, keyPairFromSeed, publicKeyFromPrivate, signBytes, utf8Encode, verifyBytes, verifyBytesSync, newSigningKey } from "../src/index.js";

const hex = (h: string) => Uint8Array.from(h.match(/../g)!.map((b) => parseInt(b, 16)));

describe("Ed25519 (RFC 8032)", () => {
  it("matches RFC 8032 test vector 1", () => {
    const kp = keyPairFromSeed(hex("9d61b19deffd5a60ba844af492ec2cc44449c5697b326919703bac031cae7f60"));
    expect(kp.publicKey).toBe(base64urlEncode(hex("d75a980182b10ab7d54bfed3c964073a0ee172f3daa62325af021a68f707511a")));
    const sig = signBytes(new Uint8Array(0), kp.privateKey);
    expect(sig).toBe(base64urlEncode(hex("e5564300c360ac729086e2cc806e828a84877f1eb8e5d974d873e065224901555fb8821590a33bacc61e39701cf9b46bd25bf5f0595bbe24655141438e7a100b")));
    expect(verifyBytesSync(new Uint8Array(0), sig, kp.publicKey)).toBe(true);
  });
  it("signs deterministically and rejects tampered messages and wrong keys", async () => {
    const a = newSigningKey();
    const b = newSigningKey();
    const msg = utf8Encode("approve CO-0042");
    const s1 = signBytes(msg, a.privateKey);
    expect(signBytes(msg, a.privateKey)).toBe(s1);
    expect(verifyBytesSync(msg, s1, a.publicKey)).toBe(true);
    expect(verifyBytesSync(utf8Encode("approve CO-0043"), s1, a.publicKey)).toBe(false);
    expect(verifyBytesSync(msg, s1, b.publicKey)).toBe(false);
    expect((await verifyBytes(msg, s1, a.publicKey)).valid).toBe(true);
    expect((await verifyBytes(msg, s1, a.publicKey, { engine: "noble" })).valid).toBe(true);
  });
  it("rejects malformed signatures and keys", () => {
    const a = newSigningKey();
    expect(() => verifyBytesSync(utf8Encode("x"), "short", a.publicKey)).toThrow();
    expect(() => verifyBytesSync(utf8Encode("x"), signBytes(utf8Encode("x"), a.privateKey), "AAAA")).toThrow();
  });
  it("derives stable key ids and fingerprints", () => {
    const kp = keyPairFromSeed(new Uint8Array(32).fill(1));
    expect(keyIdFor(kp.publicKey)).toMatch(/^ed25519:[0-9a-f]{16}$/);
    expect(keyIdFor(kp.publicKey)).toBe(keyIdFor(publicKeyFromPrivate(kp.privateKey)));
    expect(fingerprint(kp.publicKey)).toMatch(/^SHA256:([0-9a-f]{4}:){7}[0-9a-f]{4}$/);
  });
});
