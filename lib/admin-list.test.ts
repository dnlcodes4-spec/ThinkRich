import { describe, it, expect } from "vitest";
import {
  sanitizeQuery,
  buildSearchOr,
  takePage,
  resolveGeoFilter,
  parseMemberStatus,
  parseCorrectionStatus,
  buildQuery,
  PAGE_SIZE,
} from "./admin-list";

describe("sanitizeQuery", () => {
  it("strips PostgREST-breaking characters and trims/caps", () => {
    expect(sanitizeQuery("  ada%,() *obi \\ ")).toBe("ada obi");
    expect(sanitizeQuery("x".repeat(100))).toHaveLength(60);
    expect(sanitizeQuery(undefined)).toBe("");
    expect(sanitizeQuery(null)).toBe("");
  });
});

describe("buildSearchOr", () => {
  it("builds a case-insensitive contains clause across columns", () => {
    expect(buildSearchOr("ada", ["full_name", "nin"])).toBe(
      "full_name.ilike.%ada%,nin.ilike.%ada%",
    );
  });
  it("returns null for an empty or sanitised-empty query", () => {
    expect(buildSearchOr("", ["full_name"])).toBeNull();
    expect(buildSearchOr("%%%", ["full_name"])).toBeNull();
    expect(buildSearchOr("ada", [])).toBeNull();
  });
});

describe("takePage", () => {
  it("detects a next page from the over-fetched extra row", () => {
    const rows = Array.from({ length: PAGE_SIZE + 1 }, (_, i) => i);
    const { page, hasMore } = takePage(rows);
    expect(hasMore).toBe(true);
    expect(page).toHaveLength(PAGE_SIZE);
  });
  it("reports no next page when the result fits", () => {
    const { page, hasMore } = takePage([1, 2, 3]);
    expect(hasMore).toBe(false);
    expect(page).toEqual([1, 2, 3]);
  });
});

describe("resolveGeoFilter", () => {
  it("lets an unscoped caller pick the full cascade", () => {
    expect(resolveGeoFilter({}, { state_id: "s", lga_id: "l" })).toEqual({
      state_id: "s",
      lga_id: "l",
      ward_id: undefined,
      polling_unit_id: undefined,
    });
  });
  it("a locked level always wins over a chosen one", () => {
    expect(resolveGeoFilter({ state_id: "locked" }, { state_id: "other", lga_id: "l" })).toEqual({
      state_id: "locked",
      lga_id: "l",
      ward_id: undefined,
      polling_unit_id: undefined,
    });
  });
  it("drops a child whose parent is not set", () => {
    // LGA chosen but no state → LGA ignored.
    expect(resolveGeoFilter({}, { lga_id: "l" })).toEqual({
      state_id: undefined,
      lga_id: undefined,
      ward_id: undefined,
      polling_unit_id: undefined,
    });
  });
});

describe("status parsers", () => {
  it("accepts valid member statuses, rejects others", () => {
    expect(parseMemberStatus("frozen")).toBe("frozen");
    expect(parseMemberStatus("bogus")).toBeUndefined();
    expect(parseMemberStatus(undefined)).toBeUndefined();
  });
  it("accepts valid correction statuses, rejects others", () => {
    expect(parseCorrectionStatus("pending")).toBe("pending");
    expect(parseCorrectionStatus("approved")).toBe("approved");
    expect(parseCorrectionStatus("any")).toBe("any");
    expect(parseCorrectionStatus("deleted")).toBe("pending");
    expect(parseCorrectionStatus(undefined)).toBe("pending");
  });
});

describe("buildQuery", () => {
  it("drops empty/undefined values", () => {
    expect(buildQuery({ q: "ada", state: "", status: undefined, cursor: "c" })).toEqual({
      q: "ada",
      cursor: "c",
    });
  });
});
