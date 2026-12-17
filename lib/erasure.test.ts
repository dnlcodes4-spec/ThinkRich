import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const { drainErasures } = await import("./erasure");

// The queue is filled by delete_member() (0070). Each item is removed, then
// settled through erasure_result: success clears it, failure counts an attempt.
function admin(opts: {
  due: { id: number; kind: string; ref: string; member_id: string; attempts: number }[];
  removeError?: { message: string } | null;
  deleteUserError?: { message: string; status?: number; code?: string } | null;
  attemptsAfter?: number;
}) {
  const rpc = vi.fn(async (fn: string) => {
    if (fn === "erasures_due") return { data: opts.due, error: null };
    if (fn === "erasure_result") return { data: opts.attemptsAfter ?? 0, error: null };
    throw new Error(`unexpected rpc ${fn}`);
  });
  const remove = vi.fn(async () => ({ error: opts.removeError ?? null }));
  const deleteUser = vi.fn(async () => ({ error: opts.deleteUserError ?? null }));
  return { client: { rpc, storage: { from: () => ({ remove }) }, auth: { admin: { deleteUser } } }, rpc, remove, deleteUser };
}

const photo = { id: 1, kind: "photo", ref: "m1/photo.jpg", member_id: "m1", attempts: 0 };
const login = { id: 2, kind: "auth_user", ref: "u1", member_id: "m1", attempts: 0 };

beforeEach(() => {
  vi.restoreAllMocks();
  vi.spyOn(console, "error").mockImplementation(() => {});
});

describe("drainErasures", () => {
  it("removes the photo and the login, then clears both", async () => {
    const a = admin({ due: [photo, login] });
    const r = await drainErasures(a.client as never);
    expect(a.remove).toHaveBeenCalledWith(["m1/photo.jpg"]);
    expect(a.deleteUser).toHaveBeenCalledWith("u1");
    expect(a.rpc).toHaveBeenCalledWith("erasure_result", { p_id: 1 });
    expect(a.rpc).toHaveBeenCalledWith("erasure_result", { p_id: 2 });
    expect(r).toEqual({ done: 2, failed: 0, gaveUp: 0 });
  });

  it("records a failure so the item is retried later", async () => {
    const a = admin({ due: [photo], removeError: { message: "storage down" }, attemptsAfter: 1 });
    const r = await drainErasures(a.client as never);
    expect(a.rpc).toHaveBeenCalledWith("erasure_result", { p_id: 1, p_error: "storage down" });
    expect(r).toEqual({ done: 0, failed: 1, gaveUp: 0 });
    expect(console.error).not.toHaveBeenCalled();
  });

  it("treats a login that is already gone as done", async () => {
    const a = admin({ due: [login], deleteUserError: { message: "User not found", status: 404, code: "user_not_found" } });
    const r = await drainErasures(a.client as never);
    expect(a.rpc).toHaveBeenCalledWith("erasure_result", { p_id: 2 });
    expect(r.done).toBe(1);
  });

  it("logs the ids for a hand fix after the last attempt", async () => {
    const a = admin({ due: [login], deleteUserError: { message: "boom", status: 500 }, attemptsAfter: 8 });
    const r = await drainErasures(a.client as never);
    expect(r.gaveUp).toBe(1);
    expect(console.error).toHaveBeenCalledWith(
      "[erasure] giving up; remove by hand",
      expect.objectContaining({ item: 2, member: "m1", kind: "auth_user", ref: "u1" }),
    );
  });
});
