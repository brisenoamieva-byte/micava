import { afterEach, describe, expect, it, vi } from "vitest";
import { classifyEvidence, levelsFromFacts, type FactQuotes } from "@/lib/cavatale-evidence";

const wine = { name: "Casa Uno", winery: "Emilio Moro", region: "Ribera del Duero", country: "España" };
const PAGE = `Emilio Moro is a winery with a modern visitor center and a shop.
Bodegas Emilio Moro fue fundada en 1932 por Emilio Moro en Pesquera de Duero.
The origin dates back to 1891, the year its founder, Emilio Moro, was born.
El viñedo de Resalso está a 750 metros de altitud, con suelos de arcilla.
Casa Uno comes from old bush vines and only 9,500 bottles were made.
The winery currently produces around 83,000 cases of wine every year.
Our iconic wine is unique, exclusive and simply the finest of them all.
Both wines are sourced in California's Sonoma and Monterey counties by the winery.
This was our first label and we are proud of it.
It was the first winery in the region to harvest at night.`;

const levels = (facts: FactQuotes) => levelsFromFacts(facts, wine, PAGE);
const NEUTRAL = {
  craft: "sound",
  people: "none",
  placeFacts: "regionOnly",
  tellability: "none",
  distinctiveness: "typical",
  agingTier: "none",
  sourced: true,
};

describe("levelsFromFacts", () => {
  it("stays neutral when nothing is proven", () => {
    expect(levels({})).toEqual(NEUTRAL);
  });

  it("ignores quotes that are not on the pages", () => {
    expect(
      levels({
        oldVines: ["Its vines are more than 90 years old"],
        people: [{ name: "Ana López", quote: "Ana López founded the winery" }],
        places: [{ name: "Pago Alto", quote: "the vineyard of Pago Alto" }],
      })
    ).toEqual(NEUTRAL);
  });

  it("raises craft for old vines or a small batch, not for the winery's whole output", () => {
    expect(levels({ oldVines: ["Casa Uno comes from old bush vines"] }).craft).toBe("fine");
    expect(levels({ limited: ["only 9,500 bottles were made"] }).craft).toBe("fine");
    expect(levels({ limited: ["currently produces around 83,000 cases of wine"] }).craft).toBe("sound");
  });

  it("gives nothing for praise", () => {
    const praise = "Our iconic wine is unique, exclusive and simply the finest";
    expect(levels({ oldVines: [praise], parcel: [praise], first: [praise], method: [praise] })).toEqual(NEUTRAL);
  });

  it("tells a founder from a brand with a person's name", () => {
    const people = (quote: string) => levels({ people: [{ name: "Emilio Moro", quote }] }).people;
    expect(people("Emilio Moro is a winery with a modern visitor center")).toBe("none");
    expect(people("fue fundada en 1932 por Emilio Moro")).toBe("rich");
  });

  it("asks for a real place, not a region or a county", () => {
    const place = (name: string, quote: string) => levels({ places: [{ name, quote }] }).placeFacts;
    expect(place("Resalso", "El viñedo de Resalso está a 750 metros")).toBe("bottleSpecific");
    expect(place("Sonoma", "sourced in California's Sonoma and Monterey counties by the winery")).toBe("regionOnly");
    expect(
      levels({
        places: [{ name: "Resalso", quote: "El viñedo de Resalso está a 750 metros" }],
        soil: ["a 750 metros de altitud, con suelos de arcilla"],
      }).placeFacts
    ).toBe("intimate");
  });

  it("counts a century of history by the founding year, not a birth", () => {
    expect(levels({ founded: ["The origin dates back to 1891, the year its founder"] }).tellability).toBe("none");
    expect(levels({ first: ["This was our first label and we are proud"] }).tellability).toBe("none");
    expect(levels({ first: ["the first winery in the region to harvest at night"] }).tellability).toBe("strong");
  });
});

describe("classifyEvidence", () => {
  const llm = { provider: "kimi", apiKey: "k", model: "m" } as const;
  afterEach(() => vi.unstubAllGlobals());

  it("gives no evidence when the pages or the model fail", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const fetchMock = vi.fn(async () => new Response("{}", { status: 429 }));
    vi.stubGlobal("fetch", fetchMock);
    expect((await classifyEvidence({ llm, wine, pages: null })).evidence).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
    expect((await classifyEvidence({ llm, wine, pages: [] })).evidence).toBeNull();
  });

  it("survives an answer with missing or broken fields", async () => {
    const content = JSON.stringify({ people: [null, { name: 3 }], first: "text", soil: [1] });
    vi.stubGlobal("fetch", vi.fn(async () => Response.json({ choices: [{ message: { content } }] })));
    expect((await classifyEvidence({ llm, wine, pages: [] })).evidence).toEqual(NEUTRAL);
  });
});
