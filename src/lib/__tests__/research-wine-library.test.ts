import { beforeEach, describe, expect, it, vi } from "vitest";
import type { LibraryStore } from "@/lib/wine-library";

const h = vi.hoisted(() => ({
  store: null as unknown,
  userId: "user-1" as string | null,
  gemini: vi.fn(),
  price: vi.fn(),
  consensus: vi.fn(),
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

const evidence = {
  craft: "fine",
  people: "named",
  placeFacts: "bottleSpecific",
  tellability: "strong",
  distinctiveness: "distinct",
  agingTier: "aged",
  craftCite: "14 meses en roble francés",
  peopleCite: "Mariano García, fundador",
  placeCite: "Pedrosa del Rey, Toro",
  tellCite: "Prima significa cousin en español",
  distinctCite: "Tinta de Toro con Garnacha",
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
  h.gemini.mock.calls.filter(([o]) => !String(o.userText).startsWith("Clasifica")).length;

beforeEach(() => {
  vi.stubEnv("KIMI_API_KEY", "k");
  vi.spyOn(console, "warn").mockImplementation(() => {});
  h.store = memoryStore();
  h.userId = "user-1";
  h.gemini.mockReset().mockImplementation(async (o: { userText: string }) => ({
    content: JSON.stringify(
      o.userText.startsWith("Clasifica") ? { ratingEvidence: evidence } : story
    ),
    usage: null,
  }));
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

  it("does not share a thin story", async () => {
    h.gemini.mockImplementation(async (o: { userText: string }) => ({
      content: JSON.stringify(
        o.userText.startsWith("Clasifica")
          ? { ratingEvidence: evidence }
          : { ...story, curiosity: "", talkHook: "" }
      ),
      usage: null,
    }));
    await research();
    expect((await research()).library).toEqual({ score: true, price: true, story: false });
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
