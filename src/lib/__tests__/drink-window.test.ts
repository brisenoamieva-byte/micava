import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  DRINK_STATUS_ORDER,
  computeDrinkWindow,
  countPeakBottles,
  drinkStatus,
  groupWinesByDrinkStatus,
  isInDrinkWindow,
  yearsFromPeak,
  type DrinkWineInput,
} from "@/lib/drink-window";
import type { Wine } from "@/lib/types";

function input(over: Partial<DrinkWineInput> = {}): DrinkWineInput {
  return {
    vintage: 2020,
    type: "Tinto",
    aging: "",
    grape: "",
    region: "",
    country: "",
    ...over,
  };
}

function makeWine(over: Partial<Wine> = {}): Wine {
  return {
    id: "w",
    cellarId: null,
    slot: null,
    col: null,
    row: null,
    country: "",
    region: "",
    type: "Tinto",
    winery: "Bodega",
    name: "Vino",
    aging: "",
    grape: "",
    vintage: 2020,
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

describe("computeDrinkWindow", () => {
  it("uses the default red span (vintage +1 / +4 / +10)", () => {
    expect(computeDrinkWindow(input())).toEqual({
      drinkFrom: 2021,
      drinkPeak: 2024,
      drinkBy: 2030,
    });
  });

  it("applies type and aging spans", () => {
    const cases: Array<[Partial<DrinkWineInput>, [number, number, number]]> = [
      [{ type: "Tinto", aging: "Crianza" }, [3, 8, 18]],
      [{ type: "Tinto", aging: "Gran Reserva" }, [5, 12, 25]],
      [{ type: "Blanco" }, [0, 2, 5]],
      [{ type: "Blanco", aging: "Barrica" }, [2, 6, 12]],
      [{ type: "Rosado" }, [0, 1, 3]],
      [{ type: "Espumoso" }, [0, 2, 6]],
      [{ type: "Oporto" }, [5, 15, 40]],
    ];
    for (const [over, [from, peak, by]] of cases) {
      expect(computeDrinkWindow(input(over)), JSON.stringify(over)).toEqual({
        drinkFrom: 2020 + from,
        drinkPeak: 2020 + peak,
        drinkBy: 2020 + by,
      });
    }
  });

  it("nudges by grape and region, accent/case-insensitively", () => {
    // Gran reserva red (+5/+12/+25) plus nebbiolo nudge (+2/+4/+8).
    const nebbiolo = computeDrinkWindow(
      input({ vintage: 2000, aging: "GRAN RESERVA", grape: "Nebbiolo" })
    );
    expect(nebbiolo).toEqual({ drinkFrom: 2007, drinkPeak: 2016, drinkBy: 2033 });
    expect(
      computeDrinkWindow(
        input({ vintage: 2000, aging: "gran reserva", region: "Barolo", country: "Italia" })
      )
    ).toEqual(nebbiolo);
    // Riesling stretches a plain white (0/2/5 + 1/4/10).
    expect(computeDrinkWindow(input({ type: "Blanco", grape: "Riesling" }))).toEqual({
      drinkFrom: 2021,
      drinkPeak: 2026,
      drinkBy: 2035,
    });
    // Albariño is drunk younger (0/2/5 − 0/1/2).
    expect(computeDrinkWindow(input({ type: "Blanco", grape: "Albariño" }))).toEqual({
      drinkFrom: 2020,
      drinkPeak: 2021,
      drinkBy: 2023,
    });
  });

  it("always keeps from ≤ peak < by, even with negative nudges", () => {
    const types = ["Tinto", "Blanco", "Rosado", "Espumoso", "Jerez", ""];
    const agings = ["", "Joven", "Crianza", "Reserva", "Gran Reserva", "Grand Cru"];
    const grapes = ["", "Gamay", "Pinot Noir", "Sauvignon Blanc", "Riesling", "Malbec"];
    for (const type of types) {
      for (const aging of agings) {
        for (const grape of grapes) {
          const w = computeDrinkWindow(input({ type, aging, grape }));
          const label = `${type}/${aging}/${grape}`;
          expect(w, label).not.toBeNull();
          expect(w!.drinkFrom, label).toBeGreaterThanOrEqual(2020);
          expect(w!.drinkFrom, label).toBeLessThanOrEqual(w!.drinkPeak);
          expect(w!.drinkPeak, label).toBeLessThan(w!.drinkBy);
        }
      }
    }
    // Gamay rosé collapses to the tightest legal shape.
    expect(computeDrinkWindow(input({ type: "Rosado", grape: "Gamay" }))).toEqual({
      drinkFrom: 2020,
      drinkPeak: 2020,
      drinkBy: 2021,
    });
  });

  it("treats missing type/aging as a default red", () => {
    expect(computeDrinkWindow(input({ type: "", aging: "" }))).toEqual(
      computeDrinkWindow(input())
    );
  });

  it("returns null without a usable vintage or for spirits", () => {
    expect(computeDrinkWindow(input({ vintage: null }))).toBeNull();
    expect(computeDrinkWindow(input({ vintage: Number.NaN }))).toBeNull();
    expect(computeDrinkWindow(input({ vintage: Number.POSITIVE_INFINITY }))).toBeNull();
    expect(computeDrinkWindow(input({ type: "Whisky" }))).toBeNull();
    expect(computeDrinkWindow(input({ type: "Mezcal" }))).toBeNull();
    expect(computeDrinkWindow(input({ type: "Ron" }))).toBeNull();
  });
});

describe("drinkStatus boundaries (window 2021 · peak 2024 · by 2030)", () => {
  const wine = input();
  const cases: Array<[number, string]> = [
    [2019, "young"],
    [2020, "young"], // before start
    [2021, "ready"], // at start
    [2022, "ready"], // inside, before peak band
    [2023, "peak"], // peak band lower edge (±1)
    [2024, "peak"], // at peak
    [2025, "peak"], // peak band upper edge
    [2026, "ready"], // after peak band
    [2030, "ready"], // at end (inclusive)
    [2031, "late"], // after end
    [2050, "late"],
  ];
  for (const [year, status] of cases) {
    it(`${year} → ${status}`, () => {
      expect(drinkStatus(wine, year)).toBe(status);
      expect(isInDrinkWindow(wine, year)).toBe(status === "ready" || status === "peak");
    });
  }

  it("widens the peak band to ±2 for long-lived bottles (span ≥ 15)", () => {
    // 2007 · 2016 · 2033 → span 26
    const barolo = input({ vintage: 2000, aging: "Gran Reserva", grape: "Nebbiolo" });
    expect(drinkStatus(barolo, 2013)).toBe("ready");
    expect(drinkStatus(barolo, 2014)).toBe("peak");
    expect(drinkStatus(barolo, 2018)).toBe("peak");
    expect(drinkStatus(barolo, 2019)).toBe("ready");
  });

  it("is unknown when data is missing", () => {
    expect(drinkStatus(input({ vintage: null }), 2024)).toBe("unknown");
    expect(drinkStatus(input({ type: "Tequila" }), 2024)).toBe("unknown");
    expect(isInDrinkWindow(input({ vintage: null }), 2024)).toBe(false);
  });
});

describe("yearsFromPeak", () => {
  it("is signed relative to the peak year", () => {
    expect(yearsFromPeak(input(), 2021)).toBe(-3);
    expect(yearsFromPeak(input(), 2024)).toBe(0);
    expect(yearsFromPeak(input(), 2031)).toBe(7);
    expect(yearsFromPeak(input({ vintage: null }), 2024)).toBeNull();
  });
});

describe("defaults to the current year", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("uses the system clock when no year is passed", () => {
    vi.setSystemTime(new Date("2020-06-15T12:00:00Z"));
    expect(drinkStatus(input())).toBe("young");
    vi.setSystemTime(new Date("2021-06-15T12:00:00Z"));
    expect(drinkStatus(input())).toBe("ready");
    vi.setSystemTime(new Date("2024-06-15T12:00:00Z"));
    expect(drinkStatus(input())).toBe("peak");
    expect(isInDrinkWindow(input())).toBe(true);
    expect(yearsFromPeak(input())).toBe(0);
    vi.setSystemTime(new Date("2030-06-15T12:00:00Z"));
    expect(drinkStatus(input())).toBe("ready");
    vi.setSystemTime(new Date("2031-06-15T12:00:00Z"));
    expect(drinkStatus(input())).toBe("late");
    expect(isInDrinkWindow(input())).toBe(false);
  });
});

describe("grouping and counting", () => {
  // Year 2024 for all: vintage 2020 → peak, 2016 → ready (peak 2020, by 2026),
  // 2010 → late, 2024 → young (from 2025), null → unknown.
  const wines = [
    makeWine({ id: "late", name: "Viejo", vintage: 2010 }),
    makeWine({ id: "young", name: "Joven", vintage: 2024 }),
    makeWine({ id: "peakB", name: "Beta", vintage: 2020, cavataleRating: 3.5 }),
    makeWine({ id: "peakA", name: "alfa", vintage: 2020, cavataleRating: 3.5 }),
    makeWine({ id: "peakTop", name: "Zeta", vintage: 2020, cavataleRating: 4.5 }),
    makeWine({ id: "ready", name: "Listo", vintage: 2016 }),
    makeWine({ id: "unknown", name: "Sin año", vintage: null }),
    makeWine({ id: "spirit", name: "Ron", type: "Ron", vintage: 2018 }),
  ];

  it("groups in actionable order, skipping unknown and empty buckets", () => {
    const groups = groupWinesByDrinkStatus(wines, 2024);
    expect(groups.map((g) => g.status)).toEqual(DRINK_STATUS_ORDER);
    expect(groups.map((g) => g.wines.map((w) => w.id))).toEqual([
      ["peakTop", "peakA", "peakB"], // rating desc, then name (case-insensitive)
      ["ready"],
      ["late"],
      ["young"],
    ]);
  });

  it("omits statuses with no bottles", () => {
    const groups = groupWinesByDrinkStatus([makeWine({ vintage: 2010 })], 2024);
    expect(groups).toEqual([{ status: "late", wines: [expect.objectContaining({ vintage: 2010 })] }]);
    expect(groupWinesByDrinkStatus([], 2024)).toEqual([]);
  });

  it("counts peak bottles", () => {
    expect(countPeakBottles(wines, 2024)).toBe(3);
    expect(countPeakBottles(wines, 2040)).toBe(0);
    expect(countPeakBottles([], 2024)).toBe(0);
  });
});
