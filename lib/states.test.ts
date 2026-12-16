import { beforeEach, describe, expect, it, vi } from "vitest";

// openStateFor is how an appointment opens a state. It must respect an admin's
// manual close (closed_by_admin, 0061): the owner decided on 2026-12-16 that the
// switch on /app/admin/states is an override appointments do not undo.

const eqCalls: [string, unknown][] = [];
const result = vi.fn();
const logActivityAs = vi.fn();

vi.mock("@/lib/supabase/admin", () => ({
  tryCreateAdminClient: () => ({
    from: () => {
      const chain = {
        update: () => chain,
        eq: (col: string, v: unknown) => {
          eqCalls.push([col, v]);
          return chain;
        },
        select: () => chain,
        maybeSingle: async () => result(),
      };
      return chain;
    },
  }),
}));
vi.mock("@/lib/activity", () => ({ logActivityAs: (...a: unknown[]) => logActivityAs(...a) }));

const { openStateFor } = await import("./states");

beforeEach(() => {
  eqCalls.length = 0;
  vi.clearAllMocks();
});

describe("openStateFor", () => {
  it("only opens a closed state that an admin did not close by hand", async () => {
    result.mockResolvedValue({ data: { id: "s1", name: "Oyo" } });
    await openStateFor("actor", "s1");
    expect(eqCalls).toContainEqual(["is_active", false]);
    expect(eqCalls).toContainEqual(["closed_by_admin", false]);
    expect(logActivityAs).toHaveBeenCalledOnce();
  });

  it("logs nothing when no row was opened (already open, or closed by an admin)", async () => {
    result.mockResolvedValue({ data: null });
    await openStateFor("actor", "s1");
    expect(logActivityAs).not.toHaveBeenCalled();
  });
});
