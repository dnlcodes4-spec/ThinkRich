import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { ROLE_RANK } from "@/app/app/admin/new-account/tiers";
import { ACTION_KEYS } from "@/lib/activity-meta";
import { isValidVin, sanitizeVin } from "@/lib/vin";
import { normalizePhone } from "@/lib/phone";
import { partnerCodeSchema } from "@/lib/partners";
import { FULL_NAME_MAX, FULL_NAME_MIN } from "@/lib/full-name";

// Rules that are written twice, once in TypeScript and once in SQL, and kept in
// step only by hand. Each test reads the LATEST migration that defines the SQL
// side and checks the TypeScript side against it, so changing one without the
// other fails here instead of drifting (review F3 item 5, F7 items 9 and 10).

const dir = join(process.cwd(), "supabase/migrations");
const migrations = readdirSync(dir)
  .filter((f) => f.endsWith(".sql"))
  .sort()
  .map((f) => ({ file: f, sql: readFileSync(join(dir, f), "utf8") }));

/** The last match of `re` across all migrations, in order. */
function latest(re: RegExp): RegExpMatchArray {
  let found: RegExpMatchArray | null = null;
  for (const { sql } of migrations) {
    const m = sql.match(re);
    if (m) found = m;
  }
  if (!found) throw new Error(`no migration matches ${re}`);
  return found;
}

/** A Postgres `~` pattern as a JS RegExp. The patterns used here are portable. */
function sqlPattern(re: RegExp): RegExp {
  return new RegExp(latest(re)[1]);
}

describe("ROLE_RANK matches private.role_rank", () => {
  it("has the same rank for every role", () => {
    const body = latest(/function private\.role_rank[\s\S]*?\$\$([\s\S]*?)\$\$/)[1];
    const sql = Object.fromEntries(
      [...body.matchAll(/when '([a-z_]+)' then (\d+)/g)].map((m) => [m[1], Number(m[2])]),
    );
    expect(ROLE_RANK).toEqual(sql);
  });
});

describe("activity actions written by SQL are known to the app", () => {
  it("every action literal a migration inserts into activity_log is in ACTION_META", () => {
    const used = new Set<string>();
    for (const { sql } of migrations) {
      for (const stmt of sql.match(/insert into public\.activity_log[\s\S]*?;/g) ?? []) {
        for (const m of stmt.matchAll(/'([a-z_]+\.[a-z_]+)'/g)) used.add(m[1]);
      }
    }
    expect(used.size).toBeGreaterThan(0);
    for (const action of used) expect(ACTION_KEYS).toContain(action);
  });
});

describe("validation agrees with the SQL checks", () => {
  it("VIN: isValidVin accepts exactly what voter_ids_format accepts", () => {
    const sql = sqlPattern(/voter_ids_format check \(vin ~ '([^']+)'\)/);
    const cases = [
      "A".repeat(17),
      "A".repeat(18),
      "9".repeat(19),
      "A".repeat(20),
      "90F5B1E2D3C4A5B6789",
      "90F5B1E2D3C4A5B678",
      "90f5b1e2d3c4a5b6789",
      "90F5B1E2D3C4A5B67-9",
    ];
    for (const raw of cases) {
      const v = sanitizeVin(raw);
      expect(isValidVin(v), raw).toBe(sql.test(v));
    }
  });

  it("phone: every number normalizePhone accepts passes the SQL check, and only those", () => {
    const sql = sqlPattern(/phone is null or phone ~ '([^']+)'/);
    const cases = [
      "08031234567",
      "0803 123 4567",
      "+2348031234567",
      "2348031234567",
      "07031234567",
      "09031234567",
      "06031234567",
      "0803123456",
      "080312345678",
    ];
    for (const raw of cases) {
      const n = normalizePhone(raw);
      if (n) expect(sql.test(n), raw).toBe(true);
    }
    // And the canonical forms the SQL accepts are ones the app produces.
    for (const ok of ["+2347031234567", "+2348031234567", "+2349031234567"]) {
      expect(sql.test(ok)).toBe(true);
      expect(normalizePhone(ok)).toBe(ok);
    }
    expect(normalizePhone("+2346031234567")).toBeNull();
  });

  it("partner code: partnerCodeSchema accepts exactly what the partners check accepts", () => {
    const sql = sqlPattern(/code ~ '([^']+)'/);
    for (const raw of ["A", "AB", "abc1", "ABCDEF", "ABCDEFG", "AB-1", "Z9"]) {
      const parsed = partnerCodeSchema.safeParse(raw);
      const upper = raw.trim().toUpperCase();
      expect(parsed.success, raw).toBe(sql.test(upper));
    }
  });

  it("full name: the members, profiles and candidacies checks use FULL_NAME_MIN..FULL_NAME_MAX", () => {
    for (const table of ["members", "profiles", "candidacies"]) {
      const m = latest(new RegExp(`${table}_full_name_length check \\(length\\(btrim\\(full_name\\)\\) between (\\d+) and (\\d+)\\)`));
      expect([Number(m[1]), Number(m[2])], table).toEqual([FULL_NAME_MIN, FULL_NAME_MAX]);
    }
    const sub = latest(/p_field = 'full_name' and length\(btrim\(p_new_value\)\) not between (\d+) and (\d+)/);
    expect([Number(sub[1]), Number(sub[2])]).toEqual([FULL_NAME_MIN, FULL_NAME_MAX]);
  });
});
