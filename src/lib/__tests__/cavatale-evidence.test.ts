import { afterEach, describe, expect, it, vi } from "vitest";
import { classifyEvidence, joinFacts, levelsFromFacts, type FactQuotes } from "@/lib/cavatale-evidence";
import { EVIDENCE_RULES } from "@/lib/cavatale-rating";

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
It was the first winery in the region to harvest at night.
We found our home in the high part of Hoya Torres, surrounded by vineyards.
Our story is what we call Talento, the name of our first wine of all.
The estate is nestled close to Fompedraza, in the province of Valladolid.`;

const levels = (facts: FactQuotes) => levelsFromFacts(facts, wine, PAGE);
const NEUTRAL = {
  craft: "sound",
  people: "none",
  placeFacts: "regionOnly",
  tellability: "none",
  distinctiveness: "typical",
  agingTier: "none",
  sourced: EVIDENCE_RULES,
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
    // The page itself talks about its altitude and clay, whether or not a reading noticed.
    expect(place("Resalso", "El viñedo de Resalso está a 750 metros")).toBe("intimate");
    expect(place("Sonoma", "sourced in California's Sonoma and Monterey counties by the winery")).toBe("regionOnly");
    expect(
      levels({
        places: [{ name: "Resalso", quote: "El viñedo de Resalso está a 750 metros" }],
        soil: ["a 750 metros de altitud, con suelos de arcilla"],
      }).placeFacts
    ).toBe("intimate");
  });

  it("reads the whole sentence, wherever the model cut the quote", () => {
    const place = (name: string, quote: string) => levels({ places: [{ name, quote }] }).placeFacts;
    expect(place("Hoya Torres", "in the high part of Hoya Torres, surrounded by vineyards")).toBe("intimate");
    expect(place("Hoya Torres", "in the high part of Hoya Torres")).toBe("intimate");
  });

  it("takes a village in a province, but not the province", () => {
    const quote = "nestled close to Fompedraza, in the province of Valladolid";
    expect(levels({ places: [{ name: "Fompedraza", quote }] }).placeFacts).toBe("intimate");
    expect(levels({ places: [{ name: "Valladolid", quote }] }).placeFacts).toBe("regionOnly");
  });

  it("does not take another wine's name for this one's", () => {
    expect(levels({ nameOrigin: ["what we call Talento, the name of our first wine"] }).tellability).toBe("none");
  });

  it("needs the page to mention the soil for the closest level", () => {
    const plainPage = "The Resalso vineyard belongs to the winery.\nThe tasting room is 40 m from the road.";
    const found = { places: [{ name: "Resalso", quote: "The Resalso vineyard belongs to the winery" }] };
    expect(levelsFromFacts(found, wine, plainPage).placeFacts).toBe("bottleSpecific");
  });

  it("puts several readings together", () => {
    const one = { oldVines: ["Casa Uno comes from old bush vines"] };
    const two = { places: [{ name: "Resalso", quote: "El viñedo de Resalso está a 750 metros" }] };
    expect(levels(joinFacts([one, two]))).toMatchObject({ craft: "fine", placeFacts: "intimate" });
    expect(levels(one).placeFacts).toBe("regionOnly");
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
