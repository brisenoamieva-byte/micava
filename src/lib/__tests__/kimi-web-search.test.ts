import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { searchWebHits } from "@/lib/kimi-web-search";

const hit = { title: "Torres", url: "https://www.torres.es/", snippet: "" };
const ok = () => new Response(JSON.stringify({ search_results: [hit] }));
const busy = () => new Response(JSON.stringify({ error: { message: "organization concurrency limit exceeded" } }), { status: 429 });

describe("Kimi web search", () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("never sends more than three searches at once", async () => {
    let now = 0;
    let most = 0;
    vi.stubGlobal("fetch", async () => {
      most = Math.max(most, ++now);
      await new Promise((r) => setTimeout(r, 1000));
      now--;
      return ok();
    });
    const all = Promise.all(Array.from({ length: 7 }, (_, i) => searchWebHits("key", `wine ${i}`)));
    await vi.runAllTimersAsync();
    expect((await all).every((hits) => hits?.length === 1)).toBe(true);
    expect(most).toBe(3);
  });

  it("tries again soon after a refusal", async () => {
    const fetch = vi.fn().mockImplementationOnce(async () => busy()).mockImplementation(async () => ok());
    vi.stubGlobal("fetch", fetch);
    const found = searchWebHits("key", "wine");
    await vi.advanceTimersByTimeAsync(2_100);
    expect(await found).toHaveLength(1);
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it("gives up as a failed search, and frees its slot", async () => {
    vi.stubGlobal("fetch", async () => busy());
    const failed = Promise.all([1, 2, 3, 4].map((i) => searchWebHits("key", `wine ${i}`)));
    await vi.runAllTimersAsync();
    expect(await failed).toEqual([null, null, null, null]);
    vi.stubGlobal("fetch", async () => ok());
    expect(await searchWebHits("key", "wine")).toHaveLength(1);
  });
});
