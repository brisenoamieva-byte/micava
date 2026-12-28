import { describe, expect, it } from "vitest";
import type { Filters, Wine } from "@/lib/types";
import {
  GRID_COLS,
  GRID_ROWS,
  cellarStats,
  filterWines,
  formatCavataleRating,
  getEmptySlots,
  getWineBySlot,
} from "@/lib/wines";
import { makeWine } from "./wine-fixture";

function filters(overrides: Partial<Filters> = {}): Filters {
  return {
    query: "",
    country: "",
    type: "",
    grape: "",
    drinkMoment: "",
    minCavatale: null,
    maxCavatale: null,
    minPrice: null,
    maxPrice: null,
    sort: "default",
    ...overrides,
  };
}

const names = (list: Wine[]) => list.map((w) => w.name);

describe("cellarStats", () => {
  const list = [
    makeWine({ country: "España", price: 100, cavataleRating: 4, slot: "1A" }),
    makeWine({ country: "España", price: null, cavataleRating: null, slot: "2B" }),
    makeWine({ country: "México", price: 300, cavataleRating: 3.5, slot: "abajo" }),
    makeWine({ country: "", price: 50, cavataleRating: null, slot: null }),
  ];

  it("sums value, counts distinct non-empty countries and averages Cavatale scores", () => {
    const stats = cellarStats(list, { cols: 3, rows: ["A", "B"] });
    expect(stats.bottles).toBe(4);
    expect(stats.value).toBe(450);
    expect(stats.countries).toBe(2);
    expect(stats.avgCavatale).toBeCloseTo(3.75);
    expect(stats.avgVivino).toBe(stats.avgCavatale);
    expect(stats.emptySlots).toBe(4);
  });

  it("returns null average and a fully empty grid for an empty list", () => {
    const stats = cellarStats([], { cols: 2, rows: ["A"] });
    expect(stats).toEqual({
      bottles: 0,
      value: 0,
      countries: 0,
      avgVivino: null,
      avgCavatale: null,
      emptySlots: 2,
    });
  });

  it("defaults to the seed grid size", () => {
    expect(cellarStats([]).emptySlots).toBe(GRID_COLS * GRID_ROWS.length);
  });

  it("only counts occupied slots of the requested mueble", () => {
    const mixed = [
      makeWine({ cellarId: "c1", slot: "1A" }),
      makeWine({ cellarId: "c2", slot: "2A" }),
      makeWine({ cellarId: null, slot: "3A" }),
    ];
    expect(cellarStats(mixed, { cols: 3, rows: ["A"], cellarId: "c1" }).emptySlots).toBe(2);
    expect(cellarStats(mixed, { cols: 3, rows: ["A"], cellarId: null }).emptySlots).toBe(2);
    expect(cellarStats(mixed, { cols: 3, rows: ["A"] }).emptySlots).toBe(0);
    expect(cellarStats(mixed, { cols: 3, rows: ["A"], cellarId: "c1" }).bottles).toBe(3);
  });
});

describe("filterWines", () => {
  const malbec = makeWine({
    name: "Malbec Reserva",
    winery: "Catena",
    country: "Argentina",
    region: "Mendoza",
    type: "Tinto",
    grape: "Malbec",
    vintage: 2018,
    cavataleRating: 4.3,
    price: 600,
    slot: "4C",
  });
  const rioja = makeWine({
    name: "Viña Ardanza",
    winery: "La Rioja Alta",
    country: "España",
    region: "Rioja",
    type: "Tinto",
    grape: "Tempranillo, Garnacha",
    vintage: 2016,
    cavataleRating: 4.0,
    price: 900,
  });
  const chardonnay = makeWine({
    name: "Blanc de Blancs",
    winery: "Monte Xanic",
    country: "México",
    type: "Blanco",
    grape: "Chardonay",
    vintage: 2021,
    cavataleRating: null,
    price: 350,
  });
  const syrah = makeWine({
    name: "Shiraz Barossa",
    winery: "Penfolds",
    country: "Australia",
    type: "Tinto",
    grape: "Shiraz",
    vintage: null,
    cavataleRating: 3.6,
    price: null,
  });
  const all = [malbec, rioja, chardonnay, syrah];

  it("returns every wine in original order with empty filters", () => {
    expect(filterWines(all, filters())).toEqual(all);
  });

  it("matches the text query case-insensitively across name, winery, region, slot and vintage", () => {
    expect(names(filterWines(all, filters({ query: "  MALBEC " })))).toEqual(["Malbec Reserva"]);
    expect(names(filterWines(all, filters({ query: "penfolds" })))).toEqual(["Shiraz Barossa"]);
    expect(names(filterWines(all, filters({ query: "rioja" })))).toEqual(["Viña Ardanza"]);
    expect(names(filterWines(all, filters({ query: "4c" })))).toEqual(["Malbec Reserva"]);
    expect(names(filterWines(all, filters({ query: "2016" })))).toEqual(["Viña Ardanza"]);
    expect(filterWines(all, filters({ query: "burdeos" }))).toEqual([]);
  });

  it("filters by exact country and type", () => {
    expect(names(filterWines(all, filters({ country: "México" })))).toEqual(["Blanc de Blancs"]);
    expect(names(filterWines(all, filters({ type: "Blanco" })))).toEqual(["Blanc de Blancs"]);
    expect(filterWines(all, filters({ type: "Tinto" }))).toHaveLength(3);
    expect(filterWines(all, filters({ country: "mexico" }))).toEqual([]);
  });

  it("filters by canonical grape, resolving blends and aliases", () => {
    expect(names(filterWines(all, filters({ grape: "Garnacha" })))).toEqual(["Viña Ardanza"]);
    expect(names(filterWines(all, filters({ grape: "Syrah" })))).toEqual(["Shiraz Barossa"]);
    expect(names(filterWines(all, filters({ grape: "Chardonnay" })))).toEqual(["Blanc de Blancs"]);
    expect(filterWines(all, filters({ grape: "Nebbiolo" }))).toEqual([]);
  });

  it("applies an inclusive Cavatale range and drops unrated wines", () => {
    expect(names(filterWines(all, filters({ minCavatale: 4 })))).toEqual([
      "Malbec Reserva",
      "Viña Ardanza",
    ]);
    expect(names(filterWines(all, filters({ maxCavatale: 4 })))).toEqual([
      "Viña Ardanza",
      "Shiraz Barossa",
    ]);
    expect(
      names(filterWines(all, filters({ minCavatale: 3.6, maxCavatale: 4.0 })))
    ).toEqual(["Viña Ardanza", "Shiraz Barossa"]);
  });

  it("applies a price range, using priceOf when given", () => {
    expect(names(filterWines(all, filters({ minPrice: 400, maxPrice: 700 })))).toEqual([
      "Malbec Reserva",
    ]);
    const doubled = (w: Wine) => (w.price == null ? null : w.price * 2);
    expect(names(filterWines(all, filters({ minPrice: 1000 }), doubled))).toEqual([
      "Malbec Reserva",
      "Viña Ardanza",
    ]);
  });

  it("sorts by Cavatale rating with unrated wines last in both directions", () => {
    expect(names(filterWines(all, filters({ sort: "cavatale-desc" })))).toEqual([
      "Malbec Reserva",
      "Viña Ardanza",
      "Shiraz Barossa",
      "Blanc de Blancs",
    ]);
    expect(names(filterWines(all, filters({ sort: "cavatale-asc" })))).toEqual([
      "Shiraz Barossa",
      "Viña Ardanza",
      "Malbec Reserva",
      "Blanc de Blancs",
    ]);
  });

  it("sorts by price with unpriced wines last, honoring priceOf", () => {
    expect(names(filterWines(all, filters({ sort: "price-asc" })))).toEqual([
      "Blanc de Blancs",
      "Malbec Reserva",
      "Viña Ardanza",
      "Shiraz Barossa",
    ]);
    expect(names(filterWines(all, filters({ sort: "price-desc" })))).toEqual([
      "Viña Ardanza",
      "Malbec Reserva",
      "Blanc de Blancs",
      "Shiraz Barossa",
    ]);
    const inverted = (w: Wine) => (w.price == null ? null : -w.price);
    expect(names(filterWines(all, filters({ sort: "price-desc" }), inverted))[0]).toBe(
      "Blanc de Blancs"
    );
  });

  it("combines filters with sorting and does not mutate the input", () => {
    const input = [...all];
    const out = filterWines(input, filters({ type: "Tinto", sort: "cavatale-asc" }));
    expect(names(out)).toEqual(["Shiraz Barossa", "Viña Ardanza", "Malbec Reserva"]);
    expect(input).toEqual(all);
  });
});

describe("formatCavataleRating", () => {
  it("formats with one decimal and a dash for missing values", () => {
    expect(formatCavataleRating(4)).toBe("4.0");
    expect(formatCavataleRating(4.25)).toBe("4.3");
    expect(formatCavataleRating(3.96)).toBe("4.0");
    expect(formatCavataleRating(0)).toBe("0.0");
    expect(formatCavataleRating(null)).toBe("—");
    expect(formatCavataleRating(undefined)).toBe("—");
  });
});

describe("getEmptySlots", () => {
  it("lists free slots row by row, ignoring abajo and unplaced bottles", () => {
    const list = [
      makeWine({ slot: "2A" }),
      makeWine({ slot: "abajo" }),
      makeWine({ slot: null }),
      makeWine({ slot: "1B" }),
    ];
    expect(getEmptySlots(list, 3, ["A", "B"])).toEqual(["1A", "3A", "2B", "3B"]);
  });

  it("returns every slot for an empty cellar", () => {
    expect(getEmptySlots([], 2, ["A", "B"])).toEqual(["1A", "2A", "1B", "2B"]);
    expect(getEmptySlots([])).toHaveLength(GRID_COLS * GRID_ROWS.length);
  });

  it("scopes occupancy to one mueble when cellarId is given", () => {
    const list = [
      makeWine({ cellarId: "c1", slot: "1A" }),
      makeWine({ cellarId: "c2", slot: "2A" }),
      makeWine({ cellarId: null, slot: "3A" }),
    ];
    expect(getEmptySlots(list, 3, ["A"], "c1")).toEqual(["2A", "3A"]);
    expect(getEmptySlots(list, 3, ["A"], null)).toEqual(["1A", "2A"]);
    expect(getEmptySlots(list, 3, ["A"])).toEqual([]);
  });
});

describe("getWineBySlot", () => {
  const a = makeWine({ name: "A", cellarId: "c1", slot: "1A" });
  const b = makeWine({ name: "B", cellarId: "c2", slot: "1A" });
  const loose = makeWine({ name: "Loose", cellarId: null, slot: "2A" });
  const below = makeWine({ name: "Below", cellarId: "c2", slot: "abajo" });
  const list = [a, b, loose, below];

  it("returns the first match when no mueble is given", () => {
    expect(getWineBySlot(list, "1A")).toBe(a);
  });

  it("matches the mueble when cellarId is given (null included)", () => {
    expect(getWineBySlot(list, "1A", "c2")).toBe(b);
    expect(getWineBySlot(list, "2A", null)).toBe(loose);
    expect(getWineBySlot(list, "2A", "c1")).toBeUndefined();
  });

  it("ignores the mueble for abajo", () => {
    expect(getWineBySlot(list, "abajo", "c1")).toBe(below);
  });

  it("returns undefined for an empty slot", () => {
    expect(getWineBySlot(list, "9F")).toBeUndefined();
    expect(getWineBySlot([], "1A")).toBeUndefined();
  });
});
