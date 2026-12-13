import { describe, expect, it } from "vitest";
import { addDays, base64urlDecodeStrict, base64urlEncode, dayNumber, formatDays, formatMoney, isUtcTimestamp } from "../src/index.js";

describe("base64url", () => {
  it("round-trips arbitrary bytes", () => {
    for (let n = 0; n < 70; n++) {
      const b = Uint8Array.from({ length: n }, (_, i) => (i * 37 + n) & 255);
      expect(base64urlDecodeStrict(base64urlEncode(b))).toEqual(b);
    }
  });
  it("rejects padding, foreign alphabets and non-canonical trailing bits", () => {
    expect(() => base64urlDecodeStrict("AA==")).toThrow();
    expect(() => base64urlDecodeStrict("A+/A")).toThrow();
    expect(() => base64urlDecodeStrict("AB")).toThrow();
    expect(() => base64urlDecodeStrict("A")).toThrow();
  });
  it("enforces an expected length", () => {
    expect(() => base64urlDecodeStrict(base64urlEncode(new Uint8Array(31)), 32)).toThrow(/Expected 32 bytes/);
  });
});

describe("money & dates", () => {
  it("formats integer minor units deterministically", () => {
    expect(formatMoney(125000, "USD")).toBe("$1,250.00");
    expect(formatMoney(125000, "USD", { signed: true })).toBe("+$1,250.00");
    expect(formatMoney(-320000, "AUD")).toBe("-A$3,200.00");
    expect(formatMoney(5, "GBP")).toBe("\u00a30.05");
    expect(formatMoney(123456789012, "EUR")).toBe("\u20ac1,234,567,890.12");
    expect(formatMoney(0, "USD", { signed: true })).toBe("$0.00");
  });
  it("adds calendar days across months, years and leap days", () => {
    expect(addDays("2027-01-22", 3)).toBe("2027-01-25");
    expect(addDays("2026-12-30", 3)).toBe("2027-01-02");
    expect(addDays("2028-02-28", 1)).toBe("2028-02-29");
    expect(addDays("2027-03-01", -4)).toBe("2027-02-25");
  });
  it("rejects impossible dates and loose timestamps", () => {
    expect(dayNumber("2027-02-29")).toBeNull();
    expect(dayNumber("2027-13-01")).toBeNull();
    expect(dayNumber("27-01-01")).toBeNull();
    expect(isUtcTimestamp("2026-12-03T10:00:00Z")).toBe(true);
    expect(isUtcTimestamp("2026-12-03T10:00:00.123Z")).toBe(true);
    expect(isUtcTimestamp("2026-12-03T10:00:00+05:30")).toBe(false);
    expect(isUtcTimestamp("2026-12-03")).toBe(false);
  });
  it("describes schedule deltas", () => {
    expect(formatDays(0)).toBe("No change");
    expect(formatDays(1)).toBe("+1 day");
    expect(formatDays(-4)).toBe("-4 days");
  });
});
