import { describe, it, expect } from "vitest";
import { sanitizeVin, isValidVin, normalizeVin, VIN_LENGTH, VIN_MIN_LENGTH } from "./vin";

const VALID = "90F5B05EEB1234567AB"; // 19 chars
const VALID_18 = "90F5B05EEB1234567A"; // 18 chars — some INEC cards are this short

describe("sanitizeVin", () => {
  it("strips the separators people actually type", () => {
    expect(sanitizeVin("90F5B-05EEB-1234567AB")).toBe(VALID);
    expect(sanitizeVin("90F5B 05EEB 1234567AB")).toBe(VALID);
    expect(sanitizeVin("  90F5B/05EEB.1234567AB  ")).toBe(VALID);
  });

  it("uppercases, because VIN letters are always capitals", () => {
    expect(sanitizeVin("90f5b05eeb1234567ab")).toBe(VALID);
  });

  it("caps the SANITISED value at 19, not the raw one", () => {
    // 19 real characters plus separators must survive intact: capping the raw
    // string would truncate this to "90F5B-05EEB-1234567" and lose "AB".
    expect(sanitizeVin("90F5B-05EEB-1234567AB")).toHaveLength(VIN_LENGTH);
    expect(sanitizeVin(VALID + "EXTRA")).toBe(VALID);
  });
});

describe("isValidVin", () => {
  it("accepts 19 uppercase alphanumerics", () => {
    expect(isValidVin(VALID)).toBe(true);
  });

  it("accepts 18, the shorter length some INEC cards carry", () => {
    expect(isValidVin(VALID_18)).toBe(true);
    expect(VALID_18).toHaveLength(VIN_MIN_LENGTH);
  });

  it("rejects lengths outside 18–19", () => {
    expect(isValidVin(VALID.slice(0, 17))).toBe(false); // 17, too short
    expect(isValidVin(VALID + "C")).toBe(false); // 20, too long
    expect(isValidVin("")).toBe(false);
  });

  it("rejects anything unsanitised", () => {
    expect(isValidVin("90f5b05eeb1234567ab")).toBe(false);
    expect(isValidVin("90F5B-05EEB-1234567")).toBe(false);
  });
});

describe("normalizeVin", () => {
  it("returns the storable form for anything a user might type", () => {
    expect(normalizeVin("90f5b-05eeb-1234567ab")).toBe(VALID);
  });

  it("accepts an 18-character card", () => {
    expect(normalizeVin("90F5B05EEB1234567A")).toBe(VALID_18);
  });

  it("returns null for absent or unusable input", () => {
    expect(normalizeVin(null)).toBeNull();
    expect(normalizeVin("")).toBeNull();
    expect(normalizeVin("too-short")).toBeNull(); // 8 sanitised chars
  });

  it("is idempotent, so re-normalising a stored value is safe", () => {
    expect(normalizeVin(normalizeVin("90F5B 05EEB 1234567AB"))).toBe(VALID);
  });

  it("collapses punctuation variants onto ONE key, which is what makes the PK work", () => {
    const variants = ["90F5B-05EEB-1234567AB", "90F5B 05EEB 1234567AB", "90f5b05eeb1234567ab"];
    expect(new Set(variants.map(normalizeVin)).size).toBe(1);
  });
});
