import { describe, expect, it } from "vitest";
import { canonicalize, parseStrictJson, sha256Canonical } from "../src/index.js";

describe("RFC 8785 JCS", () => {
  it("serialises numbers per ECMAScript (RFC 8785 section 3.2.2.3)", () => {
    const v = parseStrictJson('{"numbers":[333333333.33333329,1E30,4.50,2e-3,0.000000000000000000000000001]}');
    expect(canonicalize(v)).toBe('{"numbers":[333333333.3333333,1e+30,4.5,0.002,1e-27]}');
  });
  it("escapes strings minimally", () => {
    const v = parseStrictJson('{"string":"\\u20ac$\\u000F\\u000aA\'\\u0042\\u0022\\u005c\\\\\\"\\/"}');
    expect(canonicalize(v)).toBe('{"string":"\u20ac$\\u000f\\nA\'B\\"\\\\\\\\\\"/"}');
  });
  it("sorts keys by UTF-16 code units", () => {
    const v = { "\u20ac": "Euro Sign", "\r": "Carriage Return", "\ufb33": "Hebrew", "1": "One", "\ud83d\ude00": "Emoji", "\u0080": "Control", "\u00f6": "o-umlaut" };
    expect(canonicalize(v).startsWith('{"\\r":"Carriage Return","1":"One","\u0080":"Control"')).toBe(true);
  });
  it("is independent of key insertion order", () => {
    expect(sha256Canonical({ a: 1, b: [true, null, { y: 2, x: 1 }] })).toBe(sha256Canonical({ b: [true, null, { x: 1, y: 2 }], a: 1 }));
  });
  it("rejects values outside I-JSON", () => {
    expect(() => canonicalize({ n: NaN })).toThrow();
    expect(() => canonicalize({ n: Infinity })).toThrow();
    expect(() => canonicalize({ s: "\ud800" })).toThrow(/surrogate/);
    expect(() => canonicalize({ d: new Date(0) })).toThrow();
    expect(() => canonicalize({ u: undefined })).toThrow();
  });
});

describe("strict JSON parser", () => {
  it("rejects duplicate keys", () => expect(() => parseStrictJson('{"a":1,"a":2}')).toThrow(/Duplicate/));
  it("rejects unsafe integers", () => expect(() => parseStrictJson('{"a":9007199254740993}')).toThrow(/safe integer/));
  it("rejects trailing content and comments", () => {
    expect(() => parseStrictJson('{"a":1} x')).toThrow();
    expect(() => parseStrictJson('{"a":1 /* c */}')).toThrow();
  });
  it("rejects excessive depth and size", () => {
    expect(() => parseStrictJson("[".repeat(40) + "]".repeat(40))).toThrow(/nesting/);
    expect(() => parseStrictJson('"' + "x".repeat(100) + '"', { maxBytes: 50 })).toThrow(/exceeds/);
  });
  it("rejects invalid UTF-8 bytes", () => expect(() => parseStrictJson(Uint8Array.from([0x22, 0xff, 0x22]))).toThrow(/UTF-8/));
  it("does not pollute prototypes", () => {
    const v = parseStrictJson('{"__proto__":{"polluted":true}}') as Record<string, unknown>;
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
    expect(Object.keys(v)).toEqual(["__proto__"]);
  });
});
