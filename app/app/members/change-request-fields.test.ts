import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { CHANGE_FIELDS } from "./change-request-fields";

// The member-correctable fields are listed twice: here, and in the
// change_requests_field_allowed check in SQL. This pins the two together by
// reading the LATEST migration that defines the check (review F7 item 6).
function latestFieldCheck(): string[] {
  const dir = join(process.cwd(), "supabase/migrations");
  const files = readdirSync(dir).filter((f) => f.endsWith(".sql")).sort();
  let found: string[] | null = null;
  for (const f of files) {
    const sql = readFileSync(join(dir, f), "utf8");
    const m = sql.match(/change_requests_field_allowed check \(\s*field in \(([^)]*)\)/i);
    if (m) found = [...m[1].matchAll(/'([a-z_]+)'/g)].map((x) => x[1]);
  }
  if (!found) throw new Error("no change_requests_field_allowed check found");
  return found;
}

// review_change_request (0062) applies each field in its own IF branch, a
// third copy of the list. A field the check allows but the function cannot
// apply would be filed and then fail at every review.
function latestReviewBranches(): string[] {
  const dir = join(process.cwd(), "supabase/migrations");
  const files = readdirSync(dir).filter((f) => f.endsWith(".sql")).sort();
  let found: string[] | null = null;
  for (const f of files) {
    const sql = readFileSync(join(dir, f), "utf8");
    const body = sql.match(/function public\.review_change_request[\s\S]*?\$\$;/);
    if (body) found = [...body[0].matchAll(/r\.field = '([a-z_]+)'/g)].map((x) => x[1]);
  }
  if (!found) throw new Error("no review_change_request definition found");
  return found;
}

describe("change request fields", () => {
  it("each have an apply branch in review_change_request", () => {
    expect(latestReviewBranches().sort()).toEqual(Object.keys(CHANGE_FIELDS).sort());
  });

  it("match the database check exactly", () => {
    expect(Object.keys(CHANGE_FIELDS).sort()).toEqual(latestFieldCheck().sort());
  });
});
