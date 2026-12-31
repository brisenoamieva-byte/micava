import { beforeEach, describe, expect, it, vi } from "vitest";
import { EVIDENCE_RULES } from "@/lib/cavatale-rating";
import type { LibraryStore } from "@/lib/wine-library";

const h = vi.hoisted(() => ({
  store: null as unknown,
  userId: "user-1" as string | null,
  gemini: vi.fn(),
  price: vi.fn(),
  consensus: vi.fn(),
  sources: vi.fn(),
  approve: true,
}));

vi.mock("@/lib/api-guard", () => ({
  guardKimiApi: async () => ({ ok: true, userId: h.userId }),
}));
vi.mock("@/lib/kimi-usage", async (original) => ({
  ...(await original<typeof import("@/lib/kimi-usage")>()),
  recordKimiUsage: async () => {},
}));
vi.mock("@/lib/gemini", async (original) => ({
  ...(await original<typeof import("@/lib/gemini")>()),
  resolvePrimaryLlm: () => ({ provider: "gemini", apiKey: "k", model: "m" }),
  geminiGenerateJson: h.gemini,
}));
vi.mock("@/lib/wine-price-research", () => ({ researchWineRetailPrice: h.price }));
vi.mock("@/lib/wine-consensus-research", async (original) => ({
  ...(await original<typeof import("@/lib/wine-consensus-research")>()),
  researchWineMarketConsensus: h.consensus,
}));
vi.mock("@/lib/story-sources", async (original) => ({
  ...(await original<typeof import("@/lib/story-sources")>()),
  gatherStorySources: h.sources,
}));
vi.mock("@/lib/wine-library", async (original) => {
  const real = await original<typeof import("@/lib/wine-library")>();
  return {
    ...real,
    openLibrary: (raw: Parameters<typeof real.openLibrary>[0], o: { canWrite: boolean }) =>
      real.openLibrary(raw, { ...o, store: h.store as LibraryStore | null }),
  };
});

import { POST } from "@/app/api/research-wine/route";
import { memoryStore } from "@/lib/wine-library";

/** What the model points at in the page: a person, and a place. */
const facts = {
  people: [{ name: "Eduardo García", quote: "Eduardo García la pensó más fresca" }],
  places: [{ name: "Pedrosa del Rey", quote: "Prima nació en 2003 en Pedrosa del Rey, como la pariente joven" }],
};
const story = {
  summary:
    "Prima nació en 2003 en Pedrosa del Rey, como la pariente joven de San Román. Eduardo García la pensó más fresca.",
  curiosity: "Su padre trabajó treinta años en Vega Sicilia antes de fundar esta casa.",
  talkHook: "¿Quién invita a la mesa a un familiar embotellado?",
  pairings: ["Ribeye a la parrilla", "Cordero al horno", "Queso de oveja", "Risotto de hongos"],
  pairingNote: "Su fruta aguanta la carne asada.",
  confidence: "high",
};

const page = {
  title: "Bodegas San Román",
  url: "https://bodegasanroman.com/",
  text: `${story.summary} ${story.curiosity} ${story.talkHook}`,
};

/** The answer of each kind of model call: evidence, story check, or story. */
function answer(o: { userText: string }, told: Record<string, unknown> = story) {
  if (o.userText.startsWith("## Ficha")) return facts;
  if (!o.userText.startsWith("Verifica")) return told;
  const n = (o.userText.split("## Frases")[1].match(/^\d+\. /gm) ?? []).length;
  return {
    checks: Array.from({ length: n }, (_, i) => ({
      n: i + 1,
      supported: h.approve,
      quote: "Prima nació en 2003",
    })),
  };
}

async function research(over: Record<string, unknown> = {}) {
  const res = await POST(
    new Request("http://localhost/api/research-wine", {
      method: "POST",
      body: JSON.stringify({
        name: "Prima",
        winery: "San Román",
        region: "Toro",
        country: "España",
        type: "Tinto",
        grape: "Tempranillo, Garnacha",
        vintage: 2020,
        locale: "es",
        countryCode: "MX",
        ...over,
      }),
    })
  );
  expect(res.status).toBe(200);
  return (await res.json()) as {
    research: Record<string, unknown>;
    library?: { score: boolean; price: boolean; story: boolean };
  };
}

const storyCalls = () =>
  h.gemini.mock.calls.filter(([o]) => !/^(## Ficha|Verifica)/.test(String(o.userText))).length;

beforeEach(() => {
  vi.stubEnv("KIMI_API_KEY", "k");
  vi.spyOn(console, "warn").mockImplementation(() => {});
  h.store = memoryStore();
  h.userId = "user-1";
  h.gemini.mockReset().mockImplementation(async (o: { userText: string }) => ({
    content: JSON.stringify(answer(o)),
    usage: null,
  }));
  h.approve = true;
  h.sources.mockReset().mockResolvedValue([page]);
  h.price.mockReset().mockResolvedValue({
    priceMxn: 689,
    priceLocal: 689,
    currency: "MXN",
    source: "local",
    confidence: "likely",
    notes: "Vid Mexicana",
    usage: null,
    error: null,
  });
  h.consensus.mockReset().mockResolvedValue({
    score: 3.8,
    vivino: 3.8,
    wineSearcher100: null,
    source: "vivino",
    confidence: "medium",
    matchKind: "all_vintages",
    notes: null,
    usage: null,
    error: null,
  });
});

describe("research-wine with the Library", () => {
  it("answers the second person without any new lookup", async () => {
    const first = await research();
    expect(first.library).toEqual({ score: false, price: false, story: false });
    const calls = h.gemini.mock.calls.length;

    h.userId = "user-2";
    const second = await research({ winery: "Bodegas San Román", cavataleRating: 4.9 });
    expect(second.library).toEqual({ score: true, price: true, story: true });
    expect(h.gemini.mock.calls.length).toBe(calls);
    expect(h.price).toHaveBeenCalledTimes(1);
    expect(h.consensus).toHaveBeenCalledTimes(1);
    for (const field of ["cavataleRating", "cavataleParts", "kimiPrice", "kimiSummary"]) {
      expect(second.research[field]).toEqual(first.research[field]);
    }
  });

  it("ignores one owner's saved values when computing the shared score", async () => {
    await research({ cavataleRating: 1.2, kimiVivino: 1.1, vivino: 1.3, price: 99999 });
    expect(h.consensus.mock.calls[0][0].priorScore).toBeNull();
    for (const [o] of h.gemini.mock.calls) {
      expect(o.userText).not.toMatch(/1\.2|1\.3|99999/);
    }
  });

  it("keeps the shared score when an owner disputes the story", async () => {
    const first = await research();
    const before = storyCalls();
    const own = await research({
      userCorrection: "La bodega está en Pedrosa del Rey, no en Morales de Toro.",
    });
    expect(own.library).toEqual({ score: true, price: true, story: false });
    expect(storyCalls()).toBe(before + 1);
    expect(own.research.cavataleRating).toBe(first.research.cavataleRating);
  });

  it("scores only what the pages say, and as the sum of its breakdown", async () => {
    const own = { cavataleRating: 1.2, cavataleEvidence: { craft: "outstanding", people: "rich" } };
    const out = await research(own);
    expect(out.research.cavataleEvidence).toEqual({
      craft: "sound",
      people: "named",
      placeFacts: "bottleSpecific",
      tellability: "mild",
      distinctiveness: "typical",
      agingTier: "none",
      sourced: EVIDENCE_RULES,
    });
    // 3.8 × .5 + 3 × .22 + 3.5 × .12 + 3.5 × .09 + 3.5 × .07
    expect(out.research.cavataleRating).toBe(3.5);
  });

  it("works out again a shared score made from memory or with older rules, unless it was reviewed", async () => {
    const old = {
      rating: 4.8,
      parts: { taste: 5, story: 5, table: 5, originality: 5, market: 3.8 },
      evidence: null,
      vivino: 3.8,
      wineSearcher100: null,
      source: "vivino",
      confidence: "medium",
      matchKind: "exact",
    };
    await research();
    const real = h.store as LibraryStore;
    const first = { craft: "fine", people: "rich", placeFacts: "intimate", tellability: "magnetic", distinctiveness: "distinct", agingTier: "aged", sourced: true };
    for (const [locked, rating, evidence] of [[false, 3.5, null], [false, 3.5, first], [true, 4.8, null]] as const) {
      h.store = {
        ...real,
        read: async () => ({
          entries: [{ part: "score", variant: "", data: { ...old, evidence }, checkedAt: new Date().toISOString(), locked }],
        }),
        saveEntry: async (_key, entry) => ({ ...entry, locked: false }),
      } as LibraryStore;
      expect((await research()).research.cavataleRating).toBe(rating);
    }
  });

  it("changes no score when the pages could not be read", async () => {
    h.sources.mockResolvedValue(null);
    const out = await research({ refreshMode: "market", cavataleRating: 4.1 });
    expect(out.research.cavataleRating).toBeNull();
    expect(out.research.cavataleParts).toBeNull();
    expect(out.research.kimiPrice).toBe(689);
  });

  it("shows the pages a story came from, also to the second person", async () => {
    const sources = [{ title: page.title, url: page.url }];
    expect((await research()).research.kimiSources).toEqual(sources);
    expect((await research()).research.kimiSources).toEqual(sources);
  });

  it("tells no story, and shares none, without sources", async () => {
    h.sources.mockResolvedValue([]);
    const out = await research();
    expect(out.research.kimiSummary).toMatch(/preferimos no inventarla/);
    expect(out.research.kimiCuriosity).toBeNull();
    expect(out.research.kimiSources).toBeNull();
    expect(out.research.kimiPairings).toEqual(story.pairings);
    expect((await research()).library).toEqual({ score: true, price: true, story: false });
  });

  it("rewrites once, then tells no story the sources do not back", async () => {
    h.approve = false;
    const out = await research();
    expect(storyCalls()).toBe(2);
    expect(out.research.kimiSummary).toMatch(/preferimos no inventarla/);
    expect((await research()).library?.story).toBe(false);
  });

  it("asks to try again when the search or the check fails", async () => {
    const status = async () =>
      (await POST(
        new Request("http://localhost/api/research-wine", {
          method: "POST",
          body: JSON.stringify({ name: "Prima", winery: "San Román", locale: "es" }),
        })
      )).status;
    h.sources.mockResolvedValue(null);
    expect(await status()).toBe(503);

    h.sources.mockResolvedValue([page]);
    vi.stubGlobal("fetch", vi.fn(async () => new Response("{}", { status: 500 })));
    h.gemini.mockImplementation(async (o: { userText: string }) => ({
      content: o.userText.startsWith("Verifica") ? "" : JSON.stringify(answer(o)),
      usage: null,
    }));
    expect(await status()).toBe(503);
    vi.unstubAllGlobals();
  });

  it("refreshes the market from the Library too", async () => {
    const first = await research();
    const refreshed = await research({ refreshMode: "market" });
    expect(h.price).toHaveBeenCalledTimes(1);
    expect(refreshed.research.cavataleRating).toBe(first.research.cavataleRating);
    expect(refreshed.research.kimiPrice).toBe(689);
  });

  it("looks up a price per country and a story per language", async () => {
    await research();
    const us = await research({ countryCode: "US", locale: "en" });
    expect(us.library).toEqual({ score: true, price: false, story: false });
  });

  it("does not keep a score when the market search failed", async () => {
    h.consensus.mockResolvedValue({
      score: null,
      vivino: null,
      wineSearcher100: null,
      source: null,
      confidence: null,
      matchKind: null,
      notes: null,
      usage: null,
      error: null,
    });
    await research();
    expect((await research()).library?.score).toBe(false);
  });

  it("never answers with a different wine", async () => {
    await research();
    for (const other of [
      { vintage: 2019 },
      { type: "Blanco" },
      { grape: "Tempranillo" },
      { region: "Rioja" },
      { winery: "Ópera Prima" },
      { aging: "24 meses" },
    ]) {
      expect((await research(other)).library).toEqual({
        score: false,
        price: false,
        story: false,
      });
    }
    // A missing fact is not guessed: no shared record at all.
    for (const missing of [{ grape: "" }, { type: "" }, { region: "" }, { vintage: null }]) {
      expect((await research(missing)).library).toBeUndefined();
    }
  });

  it("works as before without the Library", async () => {
    h.store = null;
    const out = await research();
    expect(out.library).toBeUndefined();
    expect(out.research.kimiPrice).toBe(689);
    await research();
    expect(h.price).toHaveBeenCalledTimes(2);
  });
});
