import { describe, expect, it } from "vitest";
import {
  CAVATALE_EVIDENCE_CLASSIFY_PROMPT,
  CAVATALE_EVIDENCE_KEYS,
  CAVATALE_RATING_WEIGHTS,
  CAVATALE_RATING_WEIGHTS_HYBRID,
  applyIdentityEvidenceAnchors,
  attachMarketConsensus,
  buildCavataleAxisBreakdown,
  computeCavataleRatingFromParts,
  computeOfficialFromEvidence,
  computePartsFromEvidence,
  evidenceAxisDistance,
  evidenceIsScorable,
  hasMarketConsensus,
  inferAgingTierFromFicha,
  mergeEvidenceMajority,
  mergeEvidenceSamples,
  parseCavataleEvidenceRaw,
  parseCavataleRatingEvidence,
  parseCavataleRatingEvidenceEnumsOnly,
  parseCavataleRatingParts,
  resolveAgingTierForScore,
  sanitizeCavataleEvidence,
  snapHalfPoint,
  snapMarketPoint,
  type AgingTier,
  type CavataleEvidenceParsed,
  type CavataleRatingCites,
  type CavataleRatingEvidence,
  type CraftLevel,
  type DistinctivenessLevel,
  type PeopleLevel,
  type PlaceFactsLevel,
  type TellabilityLevel,
} from "@/lib/cavatale-rating";

const CRAFT: CraftLevel[] = ["unknown", "basic", "sound", "fine", "outstanding"];
const PEOPLE: PeopleLevel[] = ["none", "generic", "named", "rich"];
const PLACE: PlaceFactsLevel[] = ["none", "regionOnly", "bottleSpecific", "intimate"];
const TELL: TellabilityLevel[] = ["none", "mild", "strong", "magnetic"];
const DISTINCT: DistinctivenessLevel[] = ["commodity", "typical", "distinct", "rare"];
const AGING: AgingTier[] = ["none", "entry", "aged", "reservaPlus"];

const ORDER = {
  craft: CRAFT,
  people: PEOPLE,
  placeFacts: PLACE,
  tellability: TELL,
  distinctiveness: DISTINCT,
  agingTier: AGING,
} as const satisfies Record<keyof CavataleRatingEvidence, readonly string[]>;

function rank<K extends keyof CavataleRatingEvidence>(
  key: K,
  value: CavataleRatingEvidence[K]
): number {
  return (ORDER[key] as readonly string[]).indexOf(value);
}

function allEvidence(): CavataleRatingEvidence[] {
  const out: CavataleRatingEvidence[] = [];
  for (const craft of CRAFT)
    for (const people of PEOPLE)
      for (const placeFacts of PLACE)
        for (const tellability of TELL)
          for (const distinctiveness of DISTINCT)
            for (const agingTier of AGING)
              out.push({ craft, people, placeFacts, tellability, distinctiveness, agingTier });
  return out;
}

const ALL = allEvidence();

function ev(over: Partial<CavataleRatingEvidence> = {}): CavataleRatingEvidence {
  return {
    craft: "sound",
    people: "generic",
    placeFacts: "regionOnly",
    tellability: "mild",
    distinctiveness: "typical",
    agingTier: "none",
    ...over,
  };
}

const NO_CITES: CavataleRatingCites = {
  craftCite: "",
  peopleCite: "",
  placeCite: "",
  tellCite: "",
  distinctCite: "",
};

function cites(over: Partial<CavataleRatingCites> = {}): CavataleRatingCites {
  return { ...NO_CITES, ...over };
}

const isOneDecimal = (n: number) => Math.abs(Math.round(n * 10) - n * 10) < 1e-9;

describe("weights and formula", () => {
  it("both weight sets sum to 1", () => {
    const sum = (o: Record<string, number>) => Object.values(o).reduce((a, b) => a + b, 0);
    expect(sum(CAVATALE_RATING_WEIGHTS)).toBeCloseTo(1, 10);
    expect(sum(CAVATALE_RATING_WEIGHTS_HYBRID)).toBeCloseTo(1, 10);
  });

  it("computes the evidence-only weighted average rounded to one decimal", () => {
    // 4×0.4 + 3×0.2 + 3×0.2 + 3×0.2
    expect(
      computeCavataleRatingFromParts({ taste: 4, story: 3, table: 3, originality: 3 })
    ).toBe(3.4);
    // 4.5×0.4 + 2.5×0.2 + 3.5×0.2 + 4×0.2 = 3.8
    expect(
      computeCavataleRatingFromParts({ taste: 4.5, story: 2.5, table: 3.5, originality: 4 })
    ).toBe(3.8);
  });

  it("uses hybrid weights when a market consensus is present", () => {
    // 4.2×0.5 + 4×0.22 + 3×0.09 + 3×0.07 + 3×0.12 = 3.82
    expect(
      computeCavataleRatingFromParts({ market: 4.2, taste: 4, story: 3, table: 3, originality: 3 })
    ).toBe(3.8);
  });

  it("ignores out-of-range or missing market values", () => {
    const base = { taste: 4, story: 3, table: 3, originality: 3 };
    for (const market of [null, undefined, 0, 0.99, 5.01, Number.NaN, Number.POSITIVE_INFINITY]) {
      expect(hasMarketConsensus({ ...base, market })).toBe(false);
      expect(computeCavataleRatingFromParts({ ...base, market })).toBe(3.4);
    }
    expect(hasMarketConsensus({ ...base, market: 1 })).toBe(true);
    expect(hasMarketConsensus({ ...base, market: 5 })).toBe(true);
  });

  it("maps uniform axes to themselves (both formulas)", () => {
    for (const v of [1, 2.5, 5]) {
      const parts = { taste: v, story: v, table: v, originality: v };
      expect(computeCavataleRatingFromParts(parts)).toBe(v);
      expect(computeCavataleRatingFromParts({ ...parts, market: v })).toBe(v);
    }
  });
});

describe("evidence → parts → score", () => {
  it("is null exactly when evidence is not scorable", () => {
    for (const e of ALL) {
      const score = computeOfficialFromEvidence(e);
      expect(score === null, JSON.stringify(e)).toBe(!evidenceIsScorable(e));
    }
    expect(
      computeOfficialFromEvidence(ev({ craft: "unknown", people: "generic", placeFacts: "regionOnly" }))
    ).toBeNull();
    expect(computeOfficialFromEvidence(ev({ craft: "unknown", people: "named" }))).not.toBeNull();
  });

  it("keeps every axis on the half-point grid within 1–5 and the score within 1–5", () => {
    let min = Infinity;
    let max = -Infinity;
    for (const e of ALL) {
      const parts = computePartsFromEvidence(e);
      if (!parts) continue;
      for (const axis of [parts.taste, parts.story, parts.table, parts.originality]) {
        expect(axis).toBeGreaterThanOrEqual(1);
        expect(axis).toBeLessThanOrEqual(5);
        expect(axis * 2).toBe(Math.round(axis * 2));
      }
      const score = computeCavataleRatingFromParts(parts);
      expect(isOneDecimal(score)).toBe(true);
      min = Math.min(min, score);
      max = Math.max(max, score);
      for (const market of [1, 3.7, 5]) {
        const hybrid = computeCavataleRatingFromParts({ ...parts, market });
        expect(hybrid).toBeGreaterThanOrEqual(1);
        expect(hybrid).toBeLessThanOrEqual(5);
        expect(isOneDecimal(hybrid)).toBe(true);
      }
    }
    // Evidence-only extremes: basic/none/none/commodity and outstanding+aged/rich/magnetic/intimate+rare.
    expect(min).toBe(1.8);
    expect(max).toBe(4.9);
  });

  it("is deterministic: same evidence → same score across repeated calls and copies", () => {
    const first = ALL.map((e) => computeOfficialFromEvidence(e));
    for (let run = 0; run < 3; run++) {
      expect(ALL.map((e) => computeOfficialFromEvidence({ ...e }))).toEqual(first);
    }
  });

  it("never lowers the score when one evidence axis is upgraded (unknown craft excluded)", () => {
    const keys = CAVATALE_EVIDENCE_KEYS;
    for (const e of ALL) {
      const base = computeOfficialFromEvidence(e);
      if (base == null) continue;
      for (const key of keys) {
        const order = ORDER[key] as readonly string[];
        const i = order.indexOf(e[key]);
        if (i >= order.length - 1) continue;
        if (key === "craft" && e.craft === "unknown") continue; // unknown is neutral (2.5) > basic (2.0)
        const up = { ...e, [key]: order[i + 1] } as CavataleRatingEvidence;
        const next = computeOfficialFromEvidence(up);
        expect(next, `${JSON.stringify(e)} ${key}↑`).not.toBeNull();
        expect(next!, `${JSON.stringify(e)} ${key}↑`).toBeGreaterThanOrEqual(base);
      }
    }
  });

  it("lets ficha aging text override the model aging tier", () => {
    const e = ev({ craft: "fine", agingTier: "entry" });
    expect(computePartsFromEvidence(e)!.taste).toBe(4);
    // fine + reservaPlus → 4 + 0.5 + 0.5
    expect(computePartsFromEvidence(e, { aging: "Gran Reserva" })!.taste).toBe(5);
    // Ficha without aging signal leaves the model tier alone.
    expect(computePartsFromEvidence(e, { aging: "" })!.taste).toBe(4);
    expect(
      computeOfficialFromEvidence(e, { aging: "Crianza 12 meses" })
    ).toBeGreaterThan(computeOfficialFromEvidence(e)!);
  });

  it("scores a known commercial line (sound/typical) above a commodity profile", () => {
    const commercial = ev({
      craft: "sound",
      people: "generic",
      placeFacts: "regionOnly",
      tellability: "mild",
      distinctiveness: "typical",
      agingTier: "entry",
    });
    const commodity = ev({
      craft: "basic",
      people: "none",
      placeFacts: "regionOnly",
      tellability: "none",
      distinctiveness: "commodity",
      agingTier: "entry",
    });
    expect(computeOfficialFromEvidence(commercial)).toBe(2.8);
    expect(computeOfficialFromEvidence(commodity)).toBe(2);
    // The commercial-brand anchor itself lives in the classifier prompt (no code cap).
    expect(CAVATALE_EVIDENCE_CLASSIFY_PROMPT).toMatch(/COMERCIAL[\s\S]*?craft=sound/);
  });
});

describe("buildCavataleAxisBreakdown", () => {
  it("lists evidence-only rows whose contributions rebuild the score", () => {
    for (const e of ALL) {
      const parts = computePartsFromEvidence(e);
      if (!parts) continue;
      const rows = buildCavataleAxisBreakdown(parts);
      expect(rows.map((r) => r.key)).toEqual(["taste", "originality", "story", "table"]);
      for (const r of rows) {
        expect(r.weight).toBe(CAVATALE_RATING_WEIGHTS[r.key as keyof typeof CAVATALE_RATING_WEIGHTS]);
        expect(r.contribution).toBe(Math.round(r.score * r.weight * 10) / 10);
      }
      const exact = rows.reduce((acc, r) => acc + r.score * r.weight, 0);
      expect(Math.round(exact * 10) / 10).toBe(computeCavataleRatingFromParts(parts));
      // Per-row rounding can drift from the total by at most 0.05 per row.
      const rounded = rows.reduce((acc, r) => acc + r.contribution, 0);
      expect(Math.abs(rounded - computeCavataleRatingFromParts(parts))).toBeLessThanOrEqual(0.25);
    }
  });

  it("puts market first with hybrid weights", () => {
    const parts = { market: 4.2, taste: 4, story: 3, table: 3, originality: 3 };
    const rows = buildCavataleAxisBreakdown(parts);
    expect(rows).toEqual([
      { key: "market", score: 4.2, weight: 0.5, contribution: 2.1 },
      { key: "taste", score: 4, weight: 0.22, contribution: 0.9 },
      { key: "originality", score: 3, weight: 0.12, contribution: 0.4 },
      { key: "story", score: 3, weight: 0.09, contribution: 0.3 },
      { key: "table", score: 3, weight: 0.07, contribution: 0.2 },
    ]);
    const exact = rows.reduce((acc, r) => acc + r.score * r.weight, 0);
    expect(Math.round(exact * 10) / 10).toBe(computeCavataleRatingFromParts(parts));
  });
});

describe("snapping and parsing parts", () => {
  it("snaps axes to half points and rejects out-of-range", () => {
    expect(snapHalfPoint(3.24)).toBe(3);
    expect(snapHalfPoint(3.26)).toBe(3.5);
    expect(snapHalfPoint(5.2)).toBe(5);
    expect(snapHalfPoint(5.3)).toBeNull();
    expect(snapHalfPoint(0.7)).toBeNull();
    expect(snapHalfPoint(Number.NaN)).toBeNull();
    expect(snapHalfPoint(null)).toBeNull();
  });

  it("snaps market to one decimal", () => {
    expect(snapMarketPoint(4.25)).toBe(4.3);
    expect(snapMarketPoint(3.94)).toBe(3.9);
    expect(snapMarketPoint(0.9)).toBeNull();
    expect(snapMarketPoint(undefined)).toBeNull();
  });

  it("parses Spanish/English aliases and comma decimals", () => {
    expect(
      parseCavataleRatingParts({ sabor: "3,7", historia: 4, mesa: "2.2", interes: 5, vivino: "4,15" })
    ).toEqual({ taste: 3.5, story: 4, table: 2, originality: 5, market: 4.2 });
    expect(parseCavataleRatingParts({ taste: 3, story: 3, table: 3 })).toBeNull();
    expect(parseCavataleRatingParts({ taste: 3, story: 3, table: 3, originality: 9 })).toBeNull();
    expect(parseCavataleRatingParts("3,3,3,3")).toBeNull();
  });

  it("attaches or strips market consensus without touching axes", () => {
    const parts = { taste: 4, story: 3, table: 3, originality: 3 };
    expect(attachMarketConsensus(parts, 4.16)).toEqual({ ...parts, market: 4.2 });
    expect(attachMarketConsensus({ ...parts, market: 4 }, null)).toEqual({ ...parts, market: null });
    expect(attachMarketConsensus(null, 4)).toBeNull();
    expect(computeCavataleRatingFromParts(attachMarketConsensus(parts, 7)!)).toBe(3.4);
  });
});

describe("aging tier", () => {
  it("infers tiers from ficha text", () => {
    expect(inferAgingTierFromFicha("Gran Reserva")).toBe("reservaPlus");
    expect(inferAgingTierFromFicha("Vieilles Vignes")).toBe("reservaPlus");
    expect(inferAgingTierFromFicha("Crianza")).toBe("aged");
    expect(inferAgingTierFromFicha("12 meses en barrica")).toBe("aged");
    expect(inferAgingTierFromFicha("Joven")).toBe("entry");
    expect(inferAgingTierFromFicha("")).toBe("none");
    expect(inferAgingTierFromFicha(null)).toBe("none");
  });

  // TODO(bug): cavatale-rating.ts `inferAgingTierFromFicha` matches /años?/ AFTER
  // stripping diacritics, so "años" (→ "anos") never matches. Flip to `it` once fixed.
  it.fails("treats 'N años' in the ficha as aged", () => {
    expect(inferAgingTierFromFicha("2 años en botella")).toBe("aged");
  });

  it("prefers ficha over the model tier only when the ficha has a signal", () => {
    expect(resolveAgingTierForScore("reservaPlus", "Joven")).toBe("entry");
    expect(resolveAgingTierForScore("aged", "")).toBe("aged");
    expect(resolveAgingTierForScore("entry", null)).toBe("entry");
  });
});

describe("sanitizeCavataleEvidence", () => {
  it("downgrades 'outstanding' craft without a supporting cite", () => {
    expect(sanitizeCavataleEvidence(ev({ craft: "outstanding" }), NO_CITES).craft).toBe("sound");
    expect(
      sanitizeCavataleEvidence(
        ev({ craft: "outstanding" }),
        cites({ craftCite: "Muy bien hecho, equilibrado y largo" })
      ).craft
    ).toBe("fine");
    expect(
      sanitizeCavataleEvidence(
        ev({ craft: "outstanding" }),
        cites({ craftCite: "Considerado un icono de Ribera del Duero" })
      ).craft
    ).toBe("outstanding");
  });

  it("lowers the score when an outstanding claim is unsupported", () => {
    const claim = ev({ craft: "outstanding", agingTier: "aged" });
    const supported = sanitizeCavataleEvidence(claim, cites({ craftCite: "Referencia mundial, world-class" }));
    const unsupported = sanitizeCavataleEvidence(claim, NO_CITES);
    expect(computeOfficialFromEvidence(supported)!).toBeGreaterThan(
      computeOfficialFromEvidence(unsupported)!
    );
  });

  it("requires a substantive cite for 'fine' craft", () => {
    expect(sanitizeCavataleEvidence(ev({ craft: "fine" }), cites({ craftCite: "Buen vino" })).craft).toBe("sound");
    expect(
      sanitizeCavataleEvidence(ev({ craft: "fine" }), cites({ craftCite: "Elaborado con precisión y tipicidad" }))
        .craft
    ).toBe("fine");
  });

  it("requires a proper name (and a human link for 'rich') for people", () => {
    const people = (level: PeopleLevel, peopleCite: string) =>
      sanitizeCavataleEvidence(ev({ people: level }), cites({ peopleCite })).people;
    expect(people("rich", "")).toBe("none");
    expect(people("rich", "una familia local")).toBe("generic");
    expect(people("rich", "Alejandro Fernández")).toBe("named");
    expect(people("rich", "Fundada por Alejandro Fernández y su familia")).toBe("rich");
    expect(people("named", "el enólogo de la casa")).toBe("generic");
    expect(people("named", "Alejandro Fernández")).toBe("named");
  });

  // TODO(bug): cavatale-rating.ts `citeHasHumanLink` matches "son" as a substring, so
  // surnames like Anderson/Johnson (or Spanish "son") count as a human link and
  // keep an unsupported 'rich'. Flip to `it` once the regex uses word boundaries.
  it.fails("does not treat a '-son' surname as a human link", () => {
    expect(
      sanitizeCavataleEvidence(ev({ people: "rich" }), cites({ peopleCite: "Vinificado por Paul Anderson" }))
        .people
    ).toBe("named");
  });

  it("requires place specifics (and a human link for 'intimate')", () => {
    const place = (level: PlaceFactsLevel, placeCite: string) =>
      sanitizeCavataleEvidence(ev({ placeFacts: level }), cites({ placeCite })).placeFacts;
    expect(place("bottleSpecific", "")).toBe("none");
    expect(place("bottleSpecific", "Ribera del Duero")).toBe("regionOnly");
    expect(place("bottleSpecific", "Viñedo La Cruz, parcela de 2 ha")).toBe("bottleSpecific");
    expect(place("intimate", "Viñedo La Cruz, parcela de 2 ha")).toBe("bottleSpecific");
    expect(place("intimate", "Finca plantada por el abuelo Manuel en 1950")).toBe("intimate");
  });

  // TODO(bug): cavatale-rating.ts `citeHasPlaceSpecifics` lists "vineedo" (typo) instead of
  // "vinedo", so a short "Viñedo …" cite is not recognized as bottle-specific.
  it.fails("recognizes a short 'Viñedo …' cite as place-specific", () => {
    expect(
      sanitizeCavataleEvidence(ev({ placeFacts: "bottleSpecific" }), cites({ placeCite: "Viñedo El Alto" }))
        .placeFacts
    ).toBe("bottleSpecific");
  });

  it("requires longer cites for stronger tellability and distinctiveness", () => {
    const tell = (level: TellabilityLevel, tellCite: string) =>
      sanitizeCavataleEvidence(ev({ tellability: level }), cites({ tellCite })).tellability;
    expect(tell("magnetic", "x".repeat(28))).toBe("magnetic");
    expect(tell("magnetic", "x".repeat(20))).toBe("strong");
    expect(tell("strong", "x".repeat(10))).toBe("mild");
    expect(tell("strong", "")).toBe("none");

    const distinct = (level: DistinctivenessLevel, distinctCite: string) =>
      sanitizeCavataleEvidence(ev({ distinctiveness: level }), cites({ distinctCite })).distinctiveness;
    expect(distinct("rare", "x".repeat(20))).toBe("rare");
    expect(distinct("rare", "x".repeat(15))).toBe("distinct");
    expect(distinct("rare", "")).toBe("typical");
    expect(distinct("distinct", "corto")).toBe("typical");
    expect(distinct("commodity", "")).toBe("commodity");
  });

  it("never upgrades, keeps agingTier, and is idempotent", () => {
    const citeSets = [
      NO_CITES,
      cites({
        craftCite: "Icono de la región",
        peopleCite: "Fundada por Ana López y su familia",
        placeCite: "Finca del abuelo Juan, parcela El Alto",
        tellCite: "Una historia de mesa larga y muy concreta sobre la bodega",
        distinctCite: "Uva casi extinta recuperada en 1990",
      }),
      cites({ craftCite: "bien hecho y limpio", peopleCite: "la casa", placeCite: "Rioja Alta zona" }),
    ];
    for (const c of citeSets) {
      for (const e of ALL) {
        const out = sanitizeCavataleEvidence(e, c);
        for (const key of CAVATALE_EVIDENCE_KEYS) {
          expect(rank(key, out[key]), key).toBeLessThanOrEqual(rank(key, e[key]));
        }
        expect(out.agingTier).toBe(e.agingTier);
        expect(sanitizeCavataleEvidence(out, c)).toEqual(out);
      }
    }
  });

  it("collapses unsupported high claims to a single floor per axis", () => {
    const floors: Array<[keyof CavataleRatingEvidence, string[], string]> = [
      ["craft", ["fine", "outstanding"], "sound"],
      ["people", ["named", "rich"], "none"],
      ["placeFacts", ["bottleSpecific", "intimate"], "none"],
      ["distinctiveness", ["distinct", "rare"], "typical"],
    ];
    for (const [key, claims, floor] of floors) {
      for (const claim of claims) {
        const out = sanitizeCavataleEvidence({ ...ev(), [key]: claim } as CavataleRatingEvidence, NO_CITES);
        expect(out[key], `${key}=${claim}`).toBe(floor);
      }
    }
  });

  // TODO(bug): cavatale-rating.ts sanitize for tellability: 'magnetic' with no cite
  // falls to 'mild', but 'strong' with no cite falls to 'none' — claiming more wins.
  it.fails("does not reward an unsupported 'magnetic' over an unsupported 'strong'", () => {
    const magnetic = sanitizeCavataleEvidence(ev({ tellability: "magnetic" }), NO_CITES);
    const strong = sanitizeCavataleEvidence(ev({ tellability: "strong" }), NO_CITES);
    expect(rank("tellability", magnetic.tellability)).toBeLessThanOrEqual(
      rank("tellability", strong.tellability)
    );
  });
});

describe("parsing raw evidence", () => {
  const raw = {
    craft: "outstanding",
    people: "rich",
    placeFacts: "intimate",
    tellability: "magnetic",
    distinctiveness: "rare",
    agingTier: "aged",
    craftCite: "",
    peopleCite: "",
    placeCite: "",
    tellCite: "",
    distinctCite: "",
  };

  it("sanitizes by default and keeps raw enums with EnumsOnly", () => {
    expect(parseCavataleRatingEvidence(raw)).toEqual({
      craft: "sound",
      people: "none",
      placeFacts: "none",
      tellability: "mild",
      distinctiveness: "typical",
      agingTier: "aged",
    });
    expect(parseCavataleRatingEvidenceEnumsOnly(raw)).toEqual({
      craft: "outstanding",
      people: "rich",
      placeFacts: "intimate",
      tellability: "magnetic",
      distinctiveness: "rare",
      agingTier: "aged",
    });
  });

  it("accepts alias keys, trims values and rejects invalid enums", () => {
    expect(
      parseCavataleEvidenceRaw({
        calidad: " fine ",
        humans: "named",
        lugar: "regionOnly",
        mesa: "mild",
        rareza: "typical",
        aging: "entry",
        craft_cite: "  Muy   bien hecho  ",
      })
    ).toEqual({
      evidence: {
        craft: "fine",
        people: "named",
        placeFacts: "regionOnly",
        tellability: "mild",
        distinctiveness: "typical",
        agingTier: "entry",
      },
      cites: { ...NO_CITES, craftCite: "Muy bien hecho" },
    });
    expect(parseCavataleEvidenceRaw({ ...raw, craft: "legendary" })).toBeNull();
    expect(parseCavataleEvidenceRaw({ ...raw, agingTier: undefined })).toBeNull();
    expect(parseCavataleEvidenceRaw(null)).toBeNull();
  });
});

describe("merging classifier samples", () => {
  const s = (over: Partial<CavataleRatingEvidence>, c: Partial<CavataleRatingCites> = {}): CavataleEvidenceParsed => ({
    evidence: ev(over),
    cites: cites(c),
  });

  it("takes the majority per axis and is order-independent", () => {
    const samples = [
      s({ craft: "fine", people: "named" }, { craftCite: "Elaborado con gran precisión", peopleCite: "Ana López" }),
      s({ craft: "fine", people: "generic" }),
      s({ craft: "sound", people: "named" }),
    ];
    const expected = mergeEvidenceSamples(samples);
    expect(expected).toMatchObject({ craft: "fine", people: "named" });
    const perms = [
      [samples[0]!, samples[1]!, samples[2]!],
      [samples[2]!, samples[0]!, samples[1]!],
      [samples[1]!, samples[2]!, samples[0]!],
    ];
    for (const p of perms) {
      expect(mergeEvidenceSamples(p)).toEqual(expected);
      expect(computeOfficialFromEvidence(mergeEvidenceSamples(p)!)).toBe(
        computeOfficialFromEvidence(expected!)
      );
    }
  });

  it("sanitizes the merged result with the strongest cites", () => {
    const merged = mergeEvidenceSamples([
      s({ craft: "outstanding" }, { craftCite: "corto" }),
      s({ craft: "outstanding" }, { craftCite: "Un icono, referencia de la DO" }),
    ]);
    expect(merged!.craft).toBe("outstanding");
    const unsupported = mergeEvidenceSamples([
      s({ craft: "outstanding" }),
      s({ craft: "outstanding" }),
    ]);
    expect(unsupported!.craft).toBe("sound");
  });

  it("keeps the prior axis when no two samples agree, moves when two do", () => {
    const prior = ev({ craft: "sound" });
    const disagree = [ev({ craft: "basic" }), ev({ craft: "fine" }), ev({ craft: "outstanding" })];
    expect(mergeEvidenceMajority(disagree, prior)!.craft).toBe("sound");
    // No prior → median of tied ranks.
    expect(mergeEvidenceMajority(disagree)!.craft).toBe("fine");
    const agree = [ev({ craft: "fine" }), ev({ craft: "fine" }), ev({ craft: "basic" })];
    expect(mergeEvidenceMajority(agree, prior)!.craft).toBe("fine");
  });

  it("takes the highest aging tier and handles empty input", () => {
    expect(
      mergeEvidenceMajority([ev({ agingTier: "entry" }), ev({ agingTier: "reservaPlus" }), ev({ agingTier: "aged" })])!
        .agingTier
    ).toBe("reservaPlus");
    expect(mergeEvidenceMajority([])).toBeNull();
    expect(mergeEvidenceSamples([])).toBeNull();
  });

  it("counts differing axes", () => {
    expect(evidenceAxisDistance(ev(), ev())).toBe(0);
    expect(evidenceAxisDistance(ev(), ev({ craft: "fine", agingTier: "aged" }))).toBe(2);
    const max = ev({
      craft: "fine",
      people: "rich",
      placeFacts: "intimate",
      tellability: "strong",
      distinctiveness: "rare",
      agingTier: "aged",
    });
    expect(evidenceAxisDistance(ev(), max)).toBe(6);
  });
});

describe("applyIdentityEvidenceAnchors", () => {
  const inflated = ev({
    craft: "outstanding",
    people: "none",
    placeFacts: "none",
    tellability: "magnetic",
    distinctiveness: "rare",
  });

  it("pins Finca Resalso (entry line) to sound/typical whatever the classifier says", () => {
    const wine = { name: "Finca Resalso", winery: "Emilio Moro", region: "Ribera del Duero" };
    const { evidence, anchored } = applyIdentityEvidenceAnchors(wine, inflated);
    expect(anchored).toBe(true);
    expect(evidence).toEqual({
      craft: "sound",
      people: "named",
      placeFacts: "regionOnly",
      tellability: "strong",
      distinctiveness: "typical",
      agingTier: "none",
    });
    const scores = new Set(
      CRAFT.map((craft) => {
        const out = applyIdentityEvidenceAnchors(wine, { ...inflated, craft }).evidence;
        expect(out.craft).toBe("sound");
        return computeOfficialFromEvidence(out);
      })
    );
    expect(scores.size).toBe(1);
  });

  it("pins Malleolus to fine craft with at least distinct character", () => {
    const wine = { name: "Malleolus", winery: "Emilio Moro" };
    expect(applyIdentityEvidenceAnchors(wine, ev({ craft: "basic", distinctiveness: "commodity" })).evidence)
      .toMatchObject({ craft: "fine", distinctiveness: "distinct", people: "named" });
    expect(applyIdentityEvidenceAnchors(wine, inflated).evidence).toMatchObject({
      craft: "fine",
      distinctiveness: "rare",
    });
  });

  it("bounds other Emilio Moro lines (sound…fine, ≤ distinct) and uses Pesquera as a place floor", () => {
    const wine = { name: "Emilio Moro", winery: "BODEGAS  EMILIO   MORO", region: "Pesquera de Duero" };
    expect(applyIdentityEvidenceAnchors(wine, inflated).evidence).toMatchObject({
      craft: "fine",
      distinctiveness: "distinct",
      placeFacts: "bottleSpecific",
      tellability: "magnetic",
    });
    expect(applyIdentityEvidenceAnchors(wine, ev({ craft: "basic" })).evidence.craft).toBe("sound");
  });

  it("only raises people for famous houses and never lowers a floor axis", () => {
    const { evidence, anchored } = applyIdentityEvidenceAnchors(
      { name: "Único", winery: "Vega Sicilia" },
      inflated
    );
    expect(anchored).toBe(true);
    expect(evidence).toEqual({ ...inflated, people: "named" });
    expect(
      applyIdentityEvidenceAnchors({ name: "Mas La Plana", winery: "Familia Torres" }, ev({ people: "rich" }))
        .evidence.people
    ).toBe("rich");
  });

  it("leaves unknown wines untouched and does not mutate the input", () => {
    const input = ev({ craft: "outstanding" });
    const snapshot = { ...input };
    const out = applyIdentityEvidenceAnchors(
      { name: "Meiomi Pinot Noir", winery: "Meiomi", region: "California" },
      input
    );
    expect(out.anchored).toBe(false);
    expect(out.evidence).toEqual(input);
    expect(out.evidence).not.toBe(input);
    expect(input).toEqual(snapshot);
    expect(applyIdentityEvidenceAnchors({}, input).anchored).toBe(false);
  });
});
