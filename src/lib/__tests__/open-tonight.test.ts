import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getDictionary, translate } from "@/lib/i18n/translate";
import type { Locale } from "@/lib/i18n/types";
import {
  OPEN_OCCASIONS,
  cellarValueSnapshot,
  formatOpenTonightWhy,
  rankOpenTonight,
  winesNeedingPriceRefresh,
  type OpenTonightPick,
  type OpenTonightReasonKey,
} from "@/lib/open-tonight";
import type { Wine } from "@/lib/types";

function makeWine(over: Partial<Wine> = {}): Wine {
  return {
    id: over.name ?? "w",
    cellarId: null,
    slot: null,
    col: null,
    row: null,
    country: "España",
    region: "",
    type: "Tinto",
    winery: "Bodega",
    name: "Vino",
    aging: "",
    grape: "",
    vintage: 2022,
    vivino: null,
    cavataleRating: null,
    cavataleParts: null,
    cavataleEvidence: null,
    price: null,
    priceCurrency: null,
    purchasePrice: null,
    externalRating: null,
    ratingSource: null,
    lastCheckedAt: null,
    matchConfidence: null,
    labelImageUrl: null,
    kimiVivino: null,
    kimiPrice: null,
    kimiPriceCurrency: null,
    kimiPriceSource: null,
    kimiPriceConfidence: null,
    kimiPriceNotes: null,
    kimiPriceCheckedAt: null,
    kimiSummary: null,
    kimiCuriosity: null,
    kimiTalkHook: null,
    kimiPairings: null,
    kimiPairingNote: null,
    kimiCheckedAt: null,
    kimiConfidence: null,
    kimiUserNote: null,
    ...over,
  };
}

function tFor(locale: Locale) {
  const dict = getDictionary(locale);
  return (key: string, vars?: Record<string, string | number>) =>
    translate(dict, key, vars);
}

const ALL_REASON_KEYS: OpenTonightReasonKey[] = [
  "peak",
  "ready",
  "late",
  "highScore",
  "hasStory",
  "hasPairing",
  "everydayFit",
  "friendsFit",
  "specialFit",
];

// Clock pinned to 2026. Plain reds (Tinto, no aging) → window vintage +1 / +4 / +10.
//   vintage 2022 → 2023 · 2026 · 2032 → peak
//   vintage 2024 → 2025 · 2028 · 2034 → ready (2 years before peak)
//   vintage 2010 → 2011 · 2014 · 2020 → late
//   vintage 2026 → 2027 · …           → young
beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-06-15T12:00:00Z"));
});

afterEach(() => {
  vi.useRealTimers();
});

describe("rankOpenTonight", () => {
  it("returns nothing for an empty cellar or bottles without a window", () => {
    expect(rankOpenTonight([])).toEqual([]);
    expect(
      rankOpenTonight([
        makeWine({ name: "Sin añada", vintage: null }),
        makeWine({ name: "Whisky", type: "Whisky", vintage: 2015 }),
      ])
    ).toEqual([]);
  });

  it("ranks peak > ready > late at equal rating, and hides young/unknown", () => {
    const wines = [
      makeWine({ name: "Late", vintage: 2010, cavataleRating: 4 }),
      makeWine({ name: "Young", vintage: 2026, cavataleRating: 5 }),
      makeWine({ name: "Ready", vintage: 2024, cavataleRating: 4 }),
      makeWine({ name: "Unknown", vintage: null, cavataleRating: 5 }),
      makeWine({ name: "Peak", vintage: 2022, cavataleRating: 4 }),
    ];
    const picks = rankOpenTonight(wines);
    expect(picks.map((p) => [p.wine.name, p.status])).toEqual([
      ["Peak", "peak"],
      ["Ready", "ready"],
      ["Late", "late"],
    ]);
    // peak 7 + closeness 2.5 + 4.0×0.85
    expect(picks[0]!.score).toBeCloseTo(12.9, 6);
    // ready 4.5 + (2.5 − 2×0.55) + 3.4
    expect(picks[1]!.score).toBeCloseTo(9.3, 6);
    // late 3.2 + 0 closeness + 1.2 urgency + 3.4
    expect(picks[2]!.score).toBeCloseTo(7.8, 6);
    expect(picks[0]!.reasonKeys).toEqual(["peak", "highScore"]);
    expect(picks.every((p) => p.occasion === "week")).toBe(true);
  });

  it("lets a much higher score beat window position", () => {
    const picks = rankOpenTonight([
      makeWine({ name: "Peak sin score", vintage: 2022, cavataleRating: 1 }),
      makeWine({ name: "Ready top", vintage: 2024, cavataleRating: 5, kimiSummary: "Historia" }),
    ]);
    // 7 + 2.5 + 0.85 = 10.35  vs  4.5 + 1.4 + 4.25 + 0.7 = 10.85
    expect(picks.map((p) => p.wine.name)).toEqual(["Ready top", "Peak sin score"]);
  });

  it("adds reasons for high score, story and pairing only when present", () => {
    const [rich] = rankOpenTonight([
      makeWine({
        name: "Rico",
        cavataleRating: 3.8,
        kimiTalkHook: "¿Sabías que…?",
        kimiPairings: ["Cordero"],
      }),
    ]);
    expect(rich!.reasonKeys).toEqual(["peak", "highScore", "hasStory", "hasPairing"]);

    const [plain] = rankOpenTonight([
      makeWine({ name: "Simple", cavataleRating: 3.7, kimiPairings: [] }),
    ]);
    expect(plain!.reasonKeys).toEqual(["peak"]);
  });

  it("gives unrated bottles a modest neutral score", () => {
    const [unrated] = rankOpenTonight([makeWine({ name: "Sin score" })]);
    expect(unrated!.score).toBeCloseTo(7 + 2.5 + 1.4, 6);
    expect(unrated!.reasonKeys).not.toContain("highScore");
  });

  it("breaks exact ties by name, independent of input order", () => {
    const a = makeWine({ name: "Alfa", winery: "A", cavataleRating: 4 });
    const b = makeWine({ name: "Bravo", winery: "B", cavataleRating: 4 });
    const c = makeWine({ name: "Charlie", winery: "C", cavataleRating: 4 });
    const expected = ["Alfa", "Bravo", "Charlie"];
    expect(rankOpenTonight([c, b, a]).map((p) => p.wine.name)).toEqual(expected);
    expect(rankOpenTonight([b, a, c]).map((p) => p.wine.name)).toEqual(expected);
    const first = rankOpenTonight([c, a, b]);
    expect(first[0]!.score).toBe(first[1]!.score);
  });

  it("uses small bonuses (slot, grape) to separate otherwise equal bottles", () => {
    const picks = rankOpenTonight([
      makeWine({ name: "Alfa", winery: "A", slot: "abajo" }),
      makeWine({ name: "Zulu", winery: "Z", slot: "3B" }),
      // Mencía has no drink-window nudge, so only the +0.15 grape bonus applies.
      makeWine({ name: "Mike", winery: "M", grape: "Mencía" }),
    ]);
    expect(picks.map((p) => p.wine.name)).toEqual(["Zulu", "Mike", "Alfa"]);
  });

  it("dedupes the same wine (name · winery · vintage), keeping the better bottle", () => {
    const picks = rankOpenTonight([
      makeWine({ id: "low", name: "Dup", cavataleRating: 3 }),
      makeWine({ id: "high", name: " dup ", cavataleRating: 4.5 }),
      makeWine({ id: "cheap", name: "Same", cavataleRating: 4, price: 300 }),
      makeWine({ id: "pricey", name: "Same", cavataleRating: 4, price: 900 }),
    ]);
    expect(picks.map((p) => p.wine.id).sort()).toEqual(["high", "pricey"]);
  });

  it("respects the limit (default 5)", () => {
    const wines = Array.from({ length: 8 }, (_, i) =>
      makeWine({ name: `Vino ${i}`, cavataleRating: 3 + i * 0.2 })
    );
    expect(rankOpenTonight(wines)).toHaveLength(5);
    const top2 = rankOpenTonight(wines, 2);
    expect(top2.map((p) => p.wine.name)).toEqual(["Vino 7", "Vino 6"]);
  });

  it("still suggests young bottles when nothing is drinkable yet", () => {
    const picks = rankOpenTonight([
      makeWine({ name: "Joven A", vintage: 2026, cavataleRating: 3 }),
      makeWine({ name: "Joven B", vintage: 2026, cavataleRating: 4 }),
      makeWine({ name: "Sin año", vintage: null }),
    ]);
    expect(picks.map((p) => [p.wine.name, p.status])).toEqual([
      ["Joven B", "young"],
      ["Joven A", "young"],
    ]);
    // young 0.4 + closeness (2.5 − 4×0.55) + 4×0.85, then ×0.55 out-of-window penalty
    expect(picks[0]!.score).toBeCloseTo((0.4 + 0.3 + 3.4) * 0.55, 6);
    expect(picks[0]!.reasonKeys).toEqual(["highScore"]);
  });

  it("is deterministic across repeated calls", () => {
    const wines = [
      makeWine({ name: "A", vintage: 2024, cavataleRating: 3.9, kimiPairings: ["Queso"] }),
      makeWine({ name: "B", vintage: 2010, cavataleRating: 4.4 }),
      makeWine({ name: "C", vintage: 2022, cavataleRating: 3.1, kimiSummary: "x" }),
    ];
    const first = rankOpenTonight(wines);
    for (let i = 0; i < 5; i++) expect(rankOpenTonight(wines)).toEqual(first);
  });
});

describe("rankOpenTonight occasions", () => {
  const trophy = makeWine({
    name: "Trofeo",
    vintage: 2022, // peak
    cavataleRating: 4.5,
    price: 2000,
  });
  const weeknight = makeWine({
    name: "Diario",
    vintage: 2024, // ready
    cavataleRating: 3.5,
    price: 400,
    kimiPairings: ["Tacos"],
  });

  it("week favors the peak trophy bottle", () => {
    const picks = rankOpenTonight([weeknight, trophy], 5, "week");
    expect(picks.map((p) => p.wine.name)).toEqual(["Trofeo", "Diario"]);
    expect(picks[0]!.score).toBeCloseTo(7 + 2.5 + 4.5 * 0.85, 6);
  });

  it("everyday favors the affordable ready bottle with pairing", () => {
    const picks = rankOpenTonight([trophy, weeknight], 5, "everyday");
    expect(picks.map((p) => p.wine.name)).toEqual(["Diario", "Trofeo"]);
    // week 9.425 + ready 2.2 + mid score 1.4 + pairing 1.1 + price ≤550 1.0
    expect(picks[0]!.score).toBeCloseTo(15.125, 6);
    // week 13.325 + peak 0.6 − score > 4.3 0.6 − price > 900 0.9
    expect(picks[1]!.score).toBeCloseTo(12.425, 6);
    expect(picks.every((p) => p.reasonKeys.includes("everydayFit"))).toBe(true);
    expect(picks.every((p) => p.occasion === "everyday")).toBe(true);
  });

  it("special boosts peak + high score and tags only qualifying bottles", () => {
    const picks = rankOpenTonight([weeknight, trophy], 5, "special");
    expect(picks[0]!.wine.name).toBe("Trofeo");
    expect(picks[0]!.score).toBeCloseTo(13.325 + 2.8 + 1.8 + 0.9, 6);
    expect(picks[0]!.reasonKeys).toContain("specialFit");
    expect(picks[1]!.reasonKeys).not.toContain("specialFit");
  });

  it("friends tags bottles with story or pairing", () => {
    const story = makeWine({ name: "Cuento", vintage: 2024, kimiSummary: "Historia" });
    const picks = rankOpenTonight([trophy, story], 5, "friends");
    const byName = Object.fromEntries(picks.map((p) => [p.wine.name, p]));
    expect(byName.Cuento!.reasonKeys).toContain("friendsFit");
    expect(byName.Trofeo!.reasonKeys).not.toContain("friendsFit");
  });

  it("exposes all four occasions", () => {
    expect(OPEN_OCCASIONS).toEqual(["week", "everyday", "friends", "special"]);
  });
});

describe("formatOpenTonightWhy", () => {
  function pick(reasonKeys: OpenTonightReasonKey[]): OpenTonightPick {
    return { wine: makeWine(), score: 1, status: "peak", reasonKeys, occasion: "week" };
  }

  it("returns null when there are no reasons", () => {
    expect(formatOpenTonightWhy(pick([]), tFor("es"))).toBeNull();
  });

  it("formats one reason", () => {
    expect(formatOpenTonightWhy(pick(["peak"]), tFor("es"))).toBe("Porque está en pico.");
    expect(formatOpenTonightWhy(pick(["peak"]), tFor("en"))).toBe("Because it's at peak.");
  });

  it("joins several reasons with commas and a final conjunction", () => {
    expect(
      formatOpenTonightWhy(pick(["peak", "highScore", "hasStory"]), tFor("es"))
    ).toBe("Porque está en pico, tiene score alto y tiene historia para la mesa.");
    expect(formatOpenTonightWhy(pick(["ready", "hasPairing"]), tFor("en"))).toBe(
      "Because it's in its drinking window and it has a pairing."
    );
  });

  it("has a phrase for every reason key in both locales", () => {
    for (const locale of ["es", "en"] as const) {
      const t = tFor(locale);
      for (const key of ALL_REASON_KEYS) {
        const text = formatOpenTonightWhy(pick([key]), t);
        expect(text, `${locale}:${key}`).not.toContain("stats.");
        expect(text, `${locale}:${key}`).not.toMatch(/[{}]/);
      }
    }
  });

  it("produces a non-empty reason for every ranked pick with reasons", () => {
    const wines = [
      makeWine({ name: "P", vintage: 2022, cavataleRating: 4.2, kimiSummary: "s" }),
      makeWine({ name: "R", vintage: 2024, kimiPairings: ["Pasta"] }),
      makeWine({ name: "L", vintage: 2010 }),
    ];
    for (const occasion of OPEN_OCCASIONS) {
      for (const p of rankOpenTonight(wines, 5, occasion)) {
        expect(p.reasonKeys.length).toBeGreaterThan(0);
        const why = formatOpenTonightWhy(p, tFor("es"));
        expect(why).toMatch(/^Porque .+\.$/);
      }
    }
  });
});

describe("cellarValueSnapshot", () => {
  const wines = [
    makeWine({ name: "A", price: 500, kimiPrice: 600, purchasePrice: 400 }),
    makeWine({ name: "B", price: 300 }),
    makeWine({ name: "C", kimiPrice: 50, kimiPriceCurrency: "USD", purchasePrice: 800 }),
  ];

  it("sums inventory, market reference and purchase gain", () => {
    expect(cellarValueSnapshot(wines)).toEqual({
      inventoryValue: 800,
      pricedCount: 2,
      kimiRefValue: 650,
      kimiPricedCount: 2,
      vsMarketDelta: 100,
      vsMarketCount: 1,
      purchaseTotal: 1200,
      purchaseCount: 2,
      purchaseGainDelta: 200 + (50 - 800),
      purchaseGainCount: 2,
    });
  });

  it("converts through toDisplay (purchase prices are MXN)", () => {
    const toDisplay = (amount: number, currency: string | null | undefined) =>
      currency === "USD" ? amount * 20 : amount;
    const snap = cellarValueSnapshot(wines, toDisplay);
    expect(snap.kimiRefValue).toBe(600 + 1000);
    expect(snap.purchaseGainDelta).toBe(200 + (1000 - 800));
  });
});

describe("winesNeedingPriceRefresh", () => {
  it("ranks by urgency and drops fresh, fully priced bottles", () => {
    const daysAgo = (d: number) =>
      new Date(Date.now() - d * 24 * 60 * 60 * 1000).toISOString();
    const out = winesNeedingPriceRefresh([
      makeWine({ name: "Fresh", price: 500, kimiPrice: 520, kimiCheckedAt: daysAgo(10), cavataleRating: 5 }),
      makeWine({ name: "Stale", price: 500, kimiPrice: 520, kimiCheckedAt: daysAgo(100) }),
      makeWine({ name: "NoPrices" }),
      makeWine({ name: "OnlyTag", price: 500, kimiCheckedAt: daysAgo(1) }),
    ]);
    expect(out.map((w) => w.name)).toEqual(["NoPrices", "OnlyTag", "Stale"]);
  });
});
