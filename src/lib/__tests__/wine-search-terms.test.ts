import { describe, expect, it } from "vitest";
import { resolveMarketGeo } from "@/lib/market-geo";
import { buildVivinoSearchQueries } from "@/lib/wine-consensus-research";
import { buildWinePriceSearchQuery } from "@/lib/wine-price-research";
import { wineWithWinery } from "@/lib/wine-search-terms";

const mexico = resolveMarketGeo({ countryCode: "MX" });

describe("wine search terms", () => {
  it("adds the winery when the name alone is ambiguous", () => {
    expect(wineWithWinery("Prima", "San Román Bodegas y Viñedos")).toBe(
      "Prima San Román Bodegas y Viñedos"
    );
  });

  it("does not repeat a winery the name already carries", () => {
    expect(wineWithWinery("Ramón Bilbao Crianza", "Bodegas Ramon Bilbao")).toBe(
      "Ramón Bilbao Crianza"
    );
    expect(wineWithWinery("Prima", "")).toBe("Prima");
  });

  it("builds short price and Vivino queries for the exact wine", () => {
    const prima = {
      name: "Prima",
      winery: "San Román Bodegas y Viñedos",
      region: "Toro",
      aging: "Crianza",
      vintage: 2020,
    };
    expect(buildWinePriceSearchQuery(prima, mexico)).toBe(
      "Prima San Román Bodegas y Viñedos Crianza 2020 750 ml precio MXN"
    );
    expect(buildVivinoSearchQueries(prima)).toEqual([
      "Prima San Román Bodegas y Viñedos Vivino community reviews ratings",
      "Prima San Román Bodegas y Viñedos Toro Vivino community reviews ratings",
    ]);
    // Without a region both would be the same search.
    expect(buildVivinoSearchQueries({ name: "Meiomi", winery: "Meiomi" })).toHaveLength(1);
  });

  it("does not repeat aging already in the name", () => {
    expect(
      buildWinePriceSearchQuery(
        {
          name: "Ramón Bilbao Crianza",
          winery: "Bodegas Ramón Bilbao",
          aging: "Crianza",
          vintage: 2021,
        },
        mexico
      )
    ).toBe("Ramón Bilbao Crianza 2021 750 ml precio MXN");
  });
});
