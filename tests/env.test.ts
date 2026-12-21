import { afterEach, describe, expect, it, vi } from "vitest";

// env.ts caches its parse, so each case loads a fresh copy of the module. The proxy is returned inside an object:
// resolving a promise with it directly would read `.then` and parse too early.
async function loadEnv() {
  vi.resetModules();
  return import("@/lib/env");
}

afterEach(() => vi.unstubAllEnvs());

describe("env", () => {
  it("lets local dev run without the optional service keys", async () => {
    vi.stubEnv("VERCEL_ENV", "development");
    vi.stubEnv("RESEND_API_KEY", "");
    vi.stubEnv("OPENAI_API_KEY", "");
    const { env } = await loadEnv();
    expect(env.VERIFY_MN_MODE).toBe("mock");
  });

  it("requires every service key in production", async () => {
    vi.stubEnv("VERCEL_ENV", "production");
    vi.stubEnv("VERIFY_MN_MODE", "live");
    vi.stubEnv("VERIFY_MN_API_KEY", "vrf_test");
    vi.stubEnv("NEXT_PUBLIC_APP_URL", "https://shop.example.com");
    vi.stubEnv("RESEND_API_KEY", undefined);
    const { env } = await loadEnv();
    expect(() => env.VERIFY_MN_MODE).toThrow(/RESEND_API_KEY/);
  });

  it("refuses mock payments in production", async () => {
    vi.stubEnv("VERCEL_ENV", "production");
    vi.stubEnv("VERIFY_MN_MODE", "mock");
    const { env } = await loadEnv();
    expect(() => env.VERIFY_MN_MODE).toThrow(/mock payments are not allowed/);
  });
});
