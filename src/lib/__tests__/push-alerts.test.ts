import { describe, expect, it } from "vitest";
import { drinkStatus } from "@/lib/drink-window";
import {
  emptyPushAlertState,
  PEAK_COOLDOWN_MS,
  planDrinkPush,
  READY_INTERVAL_MS,
} from "@/lib/push-alerts";
import { buildPushPayload, parsePushPayload } from "@/lib/push-payload";
import type { Wine } from "@/lib/types";

const YEAR = 2026;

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

function wineWithStatus(status: "peak" | "ready", name: string): Wine {
  for (let vintage = YEAR; vintage > YEAR - 30; vintage--) {
    const wine = makeWine({ name, vintage });
    if (drinkStatus(wine, YEAR) === status) return wine;
  }
  throw new Error(`no ${status} vintage`);
}

describe("push payload", () => {
  it("round-trips title, body and an in-app url", () => {
    const raw = buildPushPayload({
      title: "Cavatale · Entra en pico",
      body: "Rioja está en su pico estimado. ¿La abres?",
      url: "/cava?mode=stats&focus=open-tonight",
    });
    expect(parsePushPayload(raw)).toEqual({
      title: "Cavatale · Entra en pico",
      body: "Rioja está en su pico estimado. ¿La abres?",
      url: "/cava?mode=stats&focus=open-tonight",
    });
  });

  it("rejects an external url", () => {
    const parsed = parsePushPayload(
      JSON.stringify({ title: "Cavatale", body: "x", url: "https://example.com" })
    );
    expect(parsed.url).toBe("/cava?mode=stats&focus=open-tonight");
  });
});

describe("planDrinkPush", () => {
  const now = Date.UTC(2026, 5, 1);

  it("seeds current peaks without sending", () => {
    const wine = wineWithStatus("peak", "Pico");
    const plan = planDrinkPush({
      wines: [wine],
      state: emptyPushAlertState(),
      locale: "es",
      now,
      year: YEAR,
    });
    expect(plan.action).toBe("seed");
    expect(plan.next.seeded).toBe(true);
    expect(plan.next.peakIds.length).toBe(1);
  });

  it("sends a peak alert in the chosen language", () => {
    const wine = wineWithStatus("peak", "Pico");
    const plan = planDrinkPush({
      wines: [wine],
      state: { peakIds: [], lastPeakAt: null, lastReadyAt: null, seeded: true },
      locale: "en",
      now,
      year: YEAR,
    });
    expect(plan.action).toBe("send");
    if (plan.action !== "send") return;
    expect(plan.kind).toBe("peak");
    expect(plan.payload.title).toContain("Entering peak");
    expect(plan.payload.body).toContain("Pico");
    expect(plan.payload.url).toBe("/cava?mode=stats&focus=open-tonight");
  });

  it("does not repeat a peak alert during the cooldown", () => {
    const wine = wineWithStatus("peak", "Pico");
    const plan = planDrinkPush({
      wines: [wine],
      state: {
        peakIds: [],
        lastPeakAt: now - PEAK_COOLDOWN_MS + 1000,
        lastReadyAt: now,
        seeded: true,
      },
      locale: "es",
      now,
      year: YEAR,
    });
    expect(plan.action).toBe("skip");
  });

  it("sends a ready reminder once a week", () => {
    const wine = wineWithStatus("ready", "Lista");
    const plan = planDrinkPush({
      wines: [wine],
      state: {
        peakIds: [],
        lastPeakAt: null,
        lastReadyAt: now - READY_INTERVAL_MS,
        seeded: true,
      },
      locale: "es",
      now,
      year: YEAR,
    });
    expect(plan.action).toBe("send");
    if (plan.action !== "send") return;
    expect(plan.kind).toBe("ready");
    expect(plan.payload.body).toContain("1");
  });
});
