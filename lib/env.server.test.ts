import { afterEach, describe, expect, it, vi } from "vitest";
import { serverEnv } from "./env.server";

// Review F7 item 16: server secrets are validated in one place. Missing is
// allowed (the feature degrades); malformed fails, naming the variable only.

const JWT = "aaa.bbb.ccc";
const PRIV = "a".repeat(43);
const PUB = "b".repeat(87);

afterEach(() => vi.unstubAllEnvs());

describe("serverEnv", () => {
  it("accepts a JWT or sb_secret_ service key and a VAPID pair", () => {
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", JWT);
    vi.stubEnv("VAPID_PRIVATE_KEY", PRIV);
    vi.stubEnv("NEXT_PUBLIC_VAPID_PUBLIC_KEY", PUB);
    expect(serverEnv()).toMatchObject({ SUPABASE_SERVICE_ROLE_KEY: JWT, VAPID_PRIVATE_KEY: PRIV });
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "sb_secret_abc");
    expect(serverEnv().SUPABASE_SERVICE_ROLE_KEY).toBe("sb_secret_abc");
  });

  it("treats unset and blank as not configured", () => {
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "");
    vi.stubEnv("VAPID_PRIVATE_KEY", "");
    vi.stubEnv("NEXT_PUBLIC_VAPID_PUBLIC_KEY", "");
    expect(serverEnv()).toEqual({});
  });

  it("rejects a malformed key without echoing it", () => {
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "not-a-key-SECRETVALUE");
    expect(() => serverEnv()).toThrow(/SUPABASE_SERVICE_ROLE_KEY/);
    expect(() => serverEnv()).not.toThrow(/SECRETVALUE/);
  });

  it("requires both VAPID keys or neither", () => {
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", JWT);
    vi.stubEnv("VAPID_PRIVATE_KEY", PRIV);
    vi.stubEnv("NEXT_PUBLIC_VAPID_PUBLIC_KEY", "");
    expect(() => serverEnv()).toThrow(/both VAPID keys/);
  });
});
