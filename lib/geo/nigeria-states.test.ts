import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { NIGERIA_STATES } from "./nigeria-states";

// The home map joins its shapes to the database on `states.code`. Those codes
// are seeded once (0002) and baked into membership numbers, so they are fixed:
// if the generated shapes ever carry a code the table does not, that state
// would silently draw as empty. This pins the two sets together.
function seededStateCodes(): string[] {
  const sql = readFileSync(join(__dirname, "../../supabase/migrations/0002_seed_states.sql"), "utf8");
  return [...sql.matchAll(/\('[^']+',\s*'([A-Z]{2})'\)/g)].map((m) => m[1]);
}

describe("Nigeria map shapes", () => {
  it("carry exactly the 37 state codes seeded in the database", () => {
    const seeded = seededStateCodes();
    expect(seeded).toHaveLength(37);
    expect(NIGERIA_STATES.map((s) => s.code).sort()).toEqual([...seeded].sort());
  });
});
