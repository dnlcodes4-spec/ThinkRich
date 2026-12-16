import { describe, it, expect } from "vitest";
import { isAdult } from "./age";

describe("isAdult", () => {
  it("accepts someone well over 18", () => {
    const d = new Date();
    d.setFullYear(d.getFullYear() - 20);
    expect(isAdult(d.toISOString().slice(0, 10))).toBe(true);
  });
  it("accepts exactly 18 today", () => {
    const d = new Date();
    d.setFullYear(d.getFullYear() - 18);
    expect(isAdult(d.toISOString().slice(0, 10))).toBe(true);
  });
  it("rejects a 10-year-old", () => {
    const d = new Date();
    d.setFullYear(d.getFullYear() - 10);
    expect(isAdult(d.toISOString().slice(0, 10))).toBe(false);
  });
  it("rejects an unparseable date", () => {
    expect(isAdult("not-a-date")).toBe(false);
  });
});

describe("isAdult matches the database rule at the boundary", () => {
  const at = (iso: string) => new Date(`${iso}Z`);

  it("accepts the 18th birthday itself, at any time of that UTC day", () => {
    expect(isAdult("2008-12-16", at("2026-12-16T00:00:01"))).toBe(true);
    expect(isAdult("2008-12-16", at("2026-12-16T23:59:59"))).toBe(true);
  });

  it("rejects the day before the 18th birthday, at any time of day", () => {
    expect(isAdult("2008-12-17", at("2026-12-16T23:59:59"))).toBe(false);
    expect(isAdult("2008-12-17", at("2026-12-16T00:00:01"))).toBe(false);
  });

  it("clamps 29 February like Postgres does", () => {
    // 2028-02-29 minus 18 years is 2010-02-28 in Postgres (2010 is not a leap year).
    expect(isAdult("2010-02-28", at("2028-02-29T12:00:00"))).toBe(true);
    expect(isAdult("2010-03-01", at("2028-02-29T12:00:00"))).toBe(false);
  });

  it("rejects a malformed date", () => {
    expect(isAdult("2008-13-40")).toBe(false);
    expect(isAdult("16/12/2008")).toBe(false);
  });
});
