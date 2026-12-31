import type { SupabaseClient } from "@supabase/supabase-js";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { deleteAccount } from "../delete-account";

const session = vi.hoisted(() => ({ user: null as { id: string } | null }));
const admin = vi.hoisted(() => ({ create: vi.fn() }));
vi.mock("@supabase/ssr", () => ({
  createServerClient: () => ({ auth: { getUser: async () => ({ data: { user: session.user } }) } }),
}));
vi.mock("@supabase/supabase-js", () => ({ createClient: admin.create }));

function fakeAdmin(photos: string[], opts: { removeFails?: boolean; inviteFails?: boolean } = {}) {
  const log: string[] = [];
  const client = {
    storage: {
      from: () => ({
        list: async (_folder: string, { limit }: { limit: number }) => ({
          data: photos.slice(0, limit).map((name) => ({ name })),
          error: null,
        }),
        remove: async (paths: string[]) => {
          if (opts.removeFails) return { data: null, error: { message: "down" } };
          log.push(`photos ${paths.length} ${paths[0]}`);
          photos.splice(0, paths.length);
          return { data: paths, error: null };
        },
      }),
    },
    from: (table: string) => ({
      update: () => ({
        eq: async (_column: string, id: string) => {
          log.push(`${table} ${id}`);
          return { error: opts.inviteFails ? { message: "denied" } : null };
        },
      }),
    }),
    auth: {
      admin: {
        deleteUser: async (id: string) => {
          log.push(`user ${id}`);
          return { error: null };
        },
      },
    },
  };
  return { log, client: client as unknown as SupabaseClient };
}

describe("deleteAccount", () => {
  it("removes every photo, page by page, and the user last", async () => {
    const { log, client } = fakeAdmin(Array.from({ length: 130 }, (_, i) => `${i}.jpg`));
    await deleteAccount(client, "u1");
    expect(log).toEqual(["photos 100 u1/0.jpg", "photos 30 u1/100.jpg", "invite_codes u1", "user u1"]);
  });

  it("keeps the account when the photos cannot be removed", async () => {
    const { log, client } = fakeAdmin(["a.jpg"], { removeFails: true });
    await expect(deleteAccount(client, "u1")).rejects.toThrow("photos remove");
    expect(log).toEqual([]);
  });

  it("still deletes the account when the invite code cannot be turned off", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const { log, client } = fakeAdmin([], { inviteFails: true });
    await deleteAccount(client, "u1");
    expect(log).toContain("user u1");
  });
});

describe("POST /api/delete-account", () => {
  beforeEach(() => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://x.supabase.co");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "anon");
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "service");
    session.user = null;
    admin.create.mockReset();
  });

  async function post(body: unknown) {
    const { NextRequest } = await import("next/server");
    const { POST } = await import("@/app/api/delete-account/route");
    return POST(new NextRequest("https://x.test/api/delete-account", { method: "POST", body: JSON.stringify(body) }));
  }

  it("does nothing without a session or without the confirmation", async () => {
    expect((await post({ confirm: true })).status).toBe(401);
    session.user = { id: "me" };
    expect((await post({})).status).toBe(400);
    expect(admin.create).not.toHaveBeenCalled();
  });

  it("deletes the user of the session, never one named in the request", async () => {
    session.user = { id: "me" };
    const { log, client } = fakeAdmin([]);
    admin.create.mockReturnValue(client);
    expect((await post({ confirm: true, userId: "someone-else" })).status).toBe(200);
    expect(log).toEqual(["invite_codes me", "user me"]);
  });
});