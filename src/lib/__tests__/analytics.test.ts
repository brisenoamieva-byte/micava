import { describe, expect, it } from "vitest";
import type { CellarLogEntry, CellarUnit, Wine } from "@/lib/types";
import {
  buildInsights,
  qualityScore,
  uniqueWinesByIdentity,
  wineIdentityKey,
} from "@/lib/analytics";
import { toDisplayAmount } from "@/lib/money";
import { makeWine } from "./wine-fixture";

describe("wineIdentityKey", () => {
  it("ignores case and surrounding whitespace", () => {
    const a = wineIdentityKey({ name: " Malbec Reserva ", winery: "Catena", vintage: 2018 });
    const b = wineIdentityKey({ name: "malbec reserva", winery: "  CATENA", vintage: 2018 });
    expect(a).toBe(b);
    expect(a).toBe("malbec reserva|catena|2018");
  });

  it("uses an empty vintage segment for non-vintage bottles", () => {
    expect(wineIdentityKey({ name: "Brut", winery: "Freixenet", vintage: null })).toBe(
      "brut|freixenet|"
    );
  });

  it("separates different vintages and wineries", () => {
    const base = { name: "Malbec", winery: "Catena", vintage: 2018 };
    expect(wineIdentityKey(base)).not.toBe(wineIdentityKey({ ...base, vintage: 2019 }));
    expect(wineIdentityKey(base)).not.toBe(wineIdentityKey({ ...base, vintage: null }));
    expect(wineIdentityKey(base)).not.toBe(wineIdentityKey({ ...base, winery: "Zuccardi" }));
  });
});

describe("uniqueWinesByIdentity", () => {
  it("returns one bottle per identity, keeping first-seen order", () => {
    const a1 = makeWine({ name: "A", winery: "X", vintage: 2018 });
    const b1 = makeWine({ name: "B", winery: "X", vintage: 2018 });
    const a2 = makeWine({ name: "a ", winery: "x", vintage: 2018 });
    const a2019 = makeWine({ name: "A", winery: "X", vintage: 2019 });
    const out = uniqueWinesByIdentity([a1, b1, a2, a2019]);
    expect(out).toHaveLength(3);
    expect(out.map((w) => w.id)).toEqual([a1.id, b1.id, a2019.id]);
  });

  it("prefers the copy with the higher Cavatale score, then the higher price", () => {
    const low = makeWine({ name: "A", winery: "X", cavataleRating: 3.9, price: 900 });
    const high = makeWine({ name: "A", winery: "X", cavataleRating: 4.2, price: 100 });
    expect(uniqueWinesByIdentity([low, high])).toEqual([high]);

    const cheap = makeWine({ name: "B", winery: "X", cavataleRating: 4, price: 300 });
    const pricey = makeWine({ name: "B", winery: "X", cavataleRating: 4, price: 500 });
    expect(uniqueWinesByIdentity([cheap, pricey])).toEqual([pricey]);
  });

  it("keeps the first copy on a full tie and returns plain Wine rows (no bottle counts)", () => {
    const first = makeWine({ name: "C", winery: "X", cavataleRating: 4, price: 500 });
    const second = makeWine({ name: "C", winery: "X", cavataleRating: 4, price: 500 });
    const [only] = uniqueWinesByIdentity([first, second]);
    expect(only).toBe(first);
    expect(Object.keys(only).sort()).toEqual(Object.keys(first).sort());
  });

  it("handles an empty list", () => {
    expect(uniqueWinesByIdentity([])).toEqual([]);
  });
});

describe("qualityScore", () => {
  it("is the Cavatale rating only, never Vivino", () => {
    expect(qualityScore({ cavataleRating: 4.1 })).toBe(4.1);
    expect(qualityScore({ cavataleRating: 0 })).toBe(0);
    expect(qualityScore({ cavataleRating: null })).toBeNull();
    expect(qualityScore(makeWine({ cavataleRating: null, vivino: 4.5 }))).toBeNull();
  });
});

function logEntry(
  wine: Pick<Wine, "name" | "winery"> & Partial<Wine>,
  overrides: Partial<CellarLogEntry>
): CellarLogEntry {
  const w = makeWine(wine);
  return {
    id: `log-${w.id}`,
    at: "2026-01-01T00:00:00.000Z",
    action: "opened",
    wine: {
      id: w.id,
      name: w.name,
      winery: w.winery,
      country: w.country,
      region: w.region,
      type: w.type,
      vintage: w.vintage,
      vivino: w.vivino,
      price: w.price,
      slot: w.slot,
      grape: w.grape,
      labelImageUrl: w.labelImageUrl,
    },
    myRating: null,
    note: null,
    photoUrl: null,
    ...overrides,
  };
}

describe("buildInsights", () => {
  it("does not throw and returns zeroed stats for an empty cellar", () => {
    const out = buildInsights([]);
    expect(out.bottles).toBe(0);
    expect(out.value).toBe(0);
    expect(out.avgPrice).toBeNull();
    expect(out.avgCavatale).toBeNull();
    expect(out.avgVivino).toBeNull();
    expect(out.countries).toBe(0);
    expect(out.regions).toBe(0);
    expect(out.unitCount).toBe(0);
    expect(out.totalSlots).toBeNull();
    expect(out.emptySlots).toBeNull();
    expect(out.occupancy).toBeNull();
    expect(out.occupancyLabel).toBe("");
    expect(out.byCountry).toEqual([]);
    expect(out.vintages).toEqual([]);
    expect(out.topByCavatale).toEqual([]);
    expect(out.topByPrice).toEqual([]);
    expect(out.toReplenish).toEqual([]);
    expect(out.wineCount).toBe(0);
    expect(out.spiritCount).toBe(0);
    for (const band of [...out.cavataleBands, ...out.priceBands]) {
      expect(band.count).toBe(0);
      expect(band.share).toBe(0);
    }
  });

  const unit: CellarUnit = { id: "c1", name: "Principal", cols: 2, rows: ["A", "B"], sortOrder: 0 };
  const malbec1 = makeWine({
    name: "Malbec Reserva",
    winery: "Catena",
    vintage: 2018,
    country: "Argentina",
    region: "Mendoza",
    cellarId: "c1",
    slot: "1A",
    price: 600,
    priceCurrency: "MXN",
    cavataleRating: 4.3,
  });
  const malbec2 = makeWine({ ...malbec1, id: "malbec-2", slot: "2A" });
  const ardanza = makeWine({
    name: "Viña Ardanza",
    winery: "La Rioja Alta",
    vintage: 2016,
    country: "España",
    region: "Rioja",
    slot: "abajo",
    price: 900,
    cavataleRating: 4.0,
  });
  const tequila = makeWine({
    name: "Añejo",
    winery: "Casa Tequilera",
    type: "Tequila",
    country: "México",
    region: "Jalisco",
    price: 1200,
    cavataleRating: 3.5,
  });
  const cellar = [malbec1, malbec2, ardanza, tequila];

  it("summarizes a small cellar", () => {
    const out = buildInsights(cellar, [unit]);
    expect(out.bottles).toBe(4);
    expect(out.value).toBe(3300);
    expect(out.avgPrice).toBe(825);
    expect(out.avgCavatale).toBeCloseTo(4.025);
    expect(out.countries).toBe(3);
    expect(out.regions).toBe(3);
    expect(out.totalSlots).toBe(4);
    expect(out.emptySlots).toBe(2);
    expect(out.occupancy).toBe(0.5);
    expect(out.occupancyLabel).toBe("2×2");
    expect(out.wineCount).toBe(3);
    expect(out.spiritCount).toBe(1);
    expect(out.vintages).toEqual([
      { year: 2016, count: 1 },
      { year: 2018, count: 2 },
    ]);
    expect(out.byCountry.map((c) => [c.name, c.count, c.value])).toEqual([
      ["Argentina", 2, 1200],
      ["México", 1, 1200],
      ["España", 1, 900],
    ]);
    expect(out.byCountry[0].share).toBe(0.5);
  });

  it("bands Cavatale scores and MXN prices", () => {
    const out = buildInsights(cellar, [unit]);
    expect(out.cavataleBands.map((b) => [b.label, b.count])).toEqual([
      ["4.2+", 2],
      ["4.0–4.1", 1],
      ["3.7–3.9", 0],
      ["< 3.7", 1],
    ]);
    expect(out.vivinoBands).toBe(out.cavataleBands);
    expect(out.priceBands.map((b) => [b.label, b.count])).toEqual([
      ["priceUpTo400", 0],
      ["price401to600", 2],
      ["price601to900", 1],
      ["priceOver900", 1],
    ]);
  });

  it("dedupes top lists by identity and splits wines from spirits", () => {
    const out = buildInsights(cellar, [unit]);
    expect(out.topByCavataleWine.map((w) => w.name)).toEqual(["Malbec Reserva", "Viña Ardanza"]);
    expect(out.topByCavataleSpirit.map((w) => w.name)).toEqual(["Añejo"]);
    expect(out.topByCavatale).toBe(out.topByCavataleWine);
    expect(out.topByPriceWine.map((w) => w.name)).toEqual(["Viña Ardanza", "Malbec Reserva"]);
    expect(out.topByPriceSpirit.map((w) => w.name)).toEqual(["Añejo"]);
  });

  it("converts values and uses USD bands when a money converter is given", () => {
    const out = buildInsights(cellar, [unit], [], {
      display: "USD",
      toDisplay: (amount, currency) => toDisplayAmount(amount, currency, "USD", 20),
    });
    expect(out.value).toBe(165);
    expect(out.priceBands.map((b) => [b.label, b.count])).toEqual([
      ["priceUsdUpTo25", 0],
      ["priceUsd26to40", 2],
      ["priceUsd41to70", 2],
      ["priceUsdOver70", 0],
    ]);
  });

  it("suggests replenishing liked bottles that are gone or nearly gone", () => {
    const history = [
      logEntry({ name: "Viña Ardanza", winery: "La Rioja Alta" }, { myRating: 5, note: "otra" }),
      logEntry({ name: "Gone", winery: "Nobody" }, { myRating: 4 }),
      logEntry({ name: "Malbec Reserva", winery: "Catena" }, { myRating: 5 }),
      logEntry({ name: "Gift", winery: "Someone" }, { action: "gifted", myRating: 5 }),
      logEntry({ name: "Meh", winery: "Someone" }, { myRating: 3 }),
    ];
    const out = buildInsights(cellar, [unit], history);
    expect(out.toReplenish.map((r) => [r.name, r.inStock, r.myRating])).toEqual([
      ["Gone", 0, 4],
      ["Viña Ardanza", 1, 5],
    ]);
    expect(out.toReplenish[1].note).toBe("otra");
  });

  it("reports grid stats as unknown (null) when no cellar units are passed", () => {
    const placed = [
      makeWine({ id: "a", slot: "A1", cellarId: null }),
      makeWine({ id: "b", slot: "A2", cellarId: null }),
    ];
    const out = buildInsights(placed);
    expect(out.bottles).toBe(2);
    expect(out.occupancy).toBeNull();
    expect(out.totalSlots).toBeNull();
    expect(out.emptySlots).toBeNull();
    expect(out.unitCount).toBe(0);
  });

  it("keeps occupancy at 0 for a unit with no slots", () => {
    const empty = { id: "c0", name: "Vacía", cols: 0, rows: [], sortOrder: 0 };
    const out = buildInsights([], [empty]);
    expect(out.totalSlots).toBe(0);
    expect(out.occupancy).toBe(0);
  });
});
