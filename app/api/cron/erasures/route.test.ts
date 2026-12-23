import { beforeEach, describe, expect, it, vi } from "vitest";

const env = vi.fn();
const drain = vi.fn();
const rpc = vi.fn();
vi.mock("@/lib/env.server", () => ({ serverEnv: () => env() }));
vi.mock("@/lib/erasure", () => ({ drainErasures: (...a: unknown[]) => drain(...a) }));
vi.mock("@/lib/supabase/admin", () => ({
  isAdminConfigured: () => true,
  createAdminClient: () => ({ rpc: (...a: unknown[]) => rpc(...a) }),
}));
const { GET } = await import("./route");

const SECRET = "a-very-long-cron-secret";
const call = (auth?: string) =>
  GET(new Request("https://example.test/api/cron/erasures", auth ? { headers: { authorization: auth } } : {}));

beforeEach(() => {
  vi.clearAllMocks();
  drain.mockResolvedValue({ done: 1, failed: 0, gaveUp: 0 });
  rpc.mockResolvedValue({ data: 2 });
});

describe("GET /api/cron/erasures", () => {
  it("refuses every call when no secret is configured", async () => {
    env.mockReturnValue({});
    expect((await call(`Bearer ${SECRET}`)).status).toBe(401);
    expect(drain).not.toHaveBeenCalled();
  });

  it("refuses a missing or wrong token", async () => {
    env.mockReturnValue({ CRON_SECRET: SECRET });
    expect((await call()).status).toBe(401);
    expect((await call("Bearer wrong")).status).toBe(401);
    expect(drain).not.toHaveBeenCalled();
  });

  it("drains the queue for the right token", async () => {
    env.mockReturnValue({ CRON_SECRET: SECRET });
    const res = await call(`Bearer ${SECRET}`);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ done: 1, failed: 0, gaveUp: 0, snapshotsPurged: 2 });
    expect(rpc).toHaveBeenCalledWith("purge_expired_erasure_snapshots");
  });

  it("fails closed with a 5xx when the snapshot purge errors", async () => {
    env.mockReturnValue({ CRON_SECRET: SECRET });
    rpc.mockResolvedValue({ data: null, error: { code: "XX000" } });
    const res = await call(`Bearer ${SECRET}`);
    expect(res.status).toBe(500);
  });
});
