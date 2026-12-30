// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ user: null as { id: string } | null, rpc: vi.fn() }));
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({ auth: { getUser: async () => ({ data: { user: h.user } }) }, rpc: h.rpc }),
}));

import { guardKimiApi } from "@/lib/api-guard";

const ask = (headers: Record<string, string> = {}) =>
  new Request("http://localhost/api/research-wine", { method: "POST", headers });

describe("daily AI limit", () => {
  beforeEach(() => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://x.supabase.co");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "k");
    h.rpc.mockReset();
  });
  afterEach(() => vi.unstubAllEnvs());

  it("counts each person apart, without storing who they are", async () => {
    h.user = { id: "person-1" };
    h.rpc.mockResolvedValue({ data: true, error: null });
    expect(await guardKimiApi(ask(), { tryStep: "story" })).toEqual({ ok: true, userId: "person-1" });
    const { p_hash } = h.rpc.mock.calls[0][1];
    expect(p_hash).toMatch(/^user:[0-9a-f]{16}:story$/);
    expect(p_hash).not.toContain("person-1");
  });

  it("stops at the daily limit", async () => {
    h.user = { id: "person-2" };
    h.rpc.mockResolvedValue({ data: false, error: null });
    const guard = await guardKimiApi(ask());
    expect(guard.ok ? null : guard.response.status).toBe(429);
  });

  it("a failed count does not lock people out, but does stop visitors", async () => {
    h.rpc.mockResolvedValue({ data: null, error: { message: "down" } });
    h.user = { id: "person-3" };
    expect((await guardKimiApi(ask())).ok).toBe(true);
    h.user = null;
    expect((await guardKimiApi(ask({ "x-cavatale-try": "1" }), { tryStep: "scan" })).ok).toBe(false);
  });
});
