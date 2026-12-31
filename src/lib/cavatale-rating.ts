/**
 * Cavatale official score methodology (v3 — hybrid).
 *
 * Question answered: “¿Qué tan fuerte es esta botella como elección de cava
 * para abrir y contar algo verdadero — anclada al consenso público?”
 *
 * When a market consensus (Vivino / Wine-Searcher) is available:
 *   Mercado  50% — public community/critic consensus (1–5)
 *              exact vintage OR same-line all-vintages (fair for new years)
 *   Oficio   22% — craft of the line + aging signal
 *   Lugar    12% — place specificity + character
 *   Gente     9% — named humans / human link
 *   Mesa      7% — tellability at dinner
 *
 * Without market data, falls back to evidence-only (v2):
 *   Oficio 40% · Lugar 20% · Gente 20% · Mesa 20%
 *
 * The levels come from facts quoted in pages we read (cavatale-evidence.ts), and
 * the formula is fixed. Same evidence + same market → same score.
 * Fairness: commercial known brands score as sound/typical, not basic/commodity;
 * market all-vintages of the same line anchors new vintages instead of null.
 */

/** Judged axes; `market` is optional — present → hybrid weights. */
export type CavataleRatingParts = {
  /** Public consensus 1–5 (Vivino / WS-mapped). Omit/null → evidence-only. */
  market?: number | null;
  taste: number;
  story: number;
  table: number;
  originality: number;
};

/** Evidence-only weights (no public consensus). */
export const CAVATALE_RATING_WEIGHTS = {
  taste: 0.4,
  originality: 0.2,
  story: 0.2,
  table: 0.2,
} as const;

/** Hybrid weights when market consensus is present (exact SKU). */
export const CAVATALE_RATING_WEIGHTS_HYBRID = {
  market: 0.5,
  taste: 0.22,
  originality: 0.12,
  story: 0.09,
  table: 0.07,
} as const;

/** Snap to half-points 1.0–5.0 so component scores stay comparable across runs. */
export function snapHalfPoint(value: number | null | undefined): number | null {
  if (value == null || !Number.isFinite(value)) return null;
  const snapped = Math.round(value * 2) / 2;
  if (snapped < 1 || snapped > 5) return null;
  return snapped;
}

/** Market axis uses Vivino-style one-decimal precision (not half-points). */
export function snapMarketPoint(value: number | null | undefined): number | null {
  if (value == null || !Number.isFinite(value)) return null;
  const snapped = Math.round(value * 10) / 10;
  if (snapped < 1 || snapped > 5) return null;
  return snapped;
}

export function hasMarketConsensus(parts: CavataleRatingParts): boolean {
  const m = parts.market;
  return m != null && Number.isFinite(m) && m >= 1 && m <= 5;
}

/**
 * Attach (or strip) market consensus onto evidence axes.
 * Does not invent a score — null market → evidence-only formula.
 */
export function attachMarketConsensus(
  parts: CavataleRatingParts | null,
  market: number | null | undefined
): CavataleRatingParts | null {
  if (!parts) return null;
  const m = snapMarketPoint(market ?? null);
  return {
    taste: parts.taste,
    story: parts.story,
    table: parts.table,
    originality: parts.originality,
    market: m,
  };
}

/** Deterministic official score from axes (+ market when present). */
export function computeCavataleRatingFromParts(
  parts: CavataleRatingParts
): number {
  if (hasMarketConsensus(parts)) {
    const w = CAVATALE_RATING_WEIGHTS_HYBRID;
    const raw =
      (parts.market as number) * w.market +
      parts.taste * w.taste +
      parts.story * w.story +
      parts.table * w.table +
      parts.originality * w.originality;
    return Math.round(raw * 10) / 10;
  }
  const raw =
    parts.taste * CAVATALE_RATING_WEIGHTS.taste +
    parts.story * CAVATALE_RATING_WEIGHTS.story +
    parts.table * CAVATALE_RATING_WEIGHTS.table +
    parts.originality * CAVATALE_RATING_WEIGHTS.originality;
  return Math.round(raw * 10) / 10;
}

function asOptionalNumber(value: unknown): number | null {
  if (value == null || value === "") return null;
  const n =
    typeof value === "number" ? value : Number(String(value).replace(",", "."));
  return Number.isFinite(n) ? n : null;
}

export function parseCavataleRatingParts(
  raw: unknown
): CavataleRatingParts | null {
  if (!raw || typeof raw !== "object") return null;
  const o = raw as Record<string, unknown>;
  const taste = snapHalfPoint(
    asOptionalNumber(o.taste ?? o.sabor ?? o.copa ?? o.flavor)
  );
  const story = snapHalfPoint(
    asOptionalNumber(o.story ?? o.historia ?? o.authenticity ?? o.autenticidad)
  );
  const table = snapHalfPoint(
    asOptionalNumber(o.table ?? o.mesa ?? o.experience ?? o.experiencia)
  );
  const originality = snapHalfPoint(
    asOptionalNumber(
      o.originality ?? o.interes ?? o.interest ?? o.originalidad
    )
  );
  const market = snapMarketPoint(
    asOptionalNumber(
      o.market ?? o.mercado ?? o.consensus ?? o.vivino ?? o.kimiVivino
    )
  );
  if (
    taste == null ||
    story == null ||
    table == null ||
    originality == null
  ) {
    return null;
  }
  return { taste, story, table, originality, market };
}

export type CraftLevel =
  | "unknown"
  | "basic"
  | "sound"
  | "fine"
  | "outstanding";
export type PeopleLevel = "none" | "generic" | "named" | "rich";
export type PlaceFactsLevel =
  | "none"
  | "regionOnly"
  | "bottleSpecific"
  | "intimate";
export type TellabilityLevel = "none" | "mild" | "strong" | "magnetic";
export type DistinctivenessLevel =
  | "commodity"
  | "typical"
  | "distinct"
  | "rare";
export type AgingTier = "none" | "entry" | "aged" | "reservaPlus";

/** Version of the rules in cavatale-evidence.ts. Shared scores from older rules are worked out again. */
export const EVIDENCE_RULES = 2;

/** Structured evidence the model must classify; scores are derived in code. */
export type CavataleRatingEvidence = {
  craft: CraftLevel;
  people: PeopleLevel;
  placeFacts: PlaceFactsLevel;
  tellability: TellabilityLevel;
  distinctiveness: DistinctivenessLevel;
  agingTier: AgingTier;
  /** Rules used to read it from pages and the label. Missing on scores made from model memory. */
  sourced?: number;
};

/** Concrete citations that justify high enums (anti-inflation). */
export type CavataleRatingCites = {
  craftCite: string;
  peopleCite: string;
  placeCite: string;
  tellCite: string;
  distinctCite: string;
};

const CRAFT: readonly CraftLevel[] = [
  "unknown",
  "basic",
  "sound",
  "fine",
  "outstanding",
];
const PEOPLE: readonly PeopleLevel[] = ["none", "generic", "named", "rich"];
const PLACE: readonly PlaceFactsLevel[] = [
  "none",
  "regionOnly",
  "bottleSpecific",
  "intimate",
];
const TELL: readonly TellabilityLevel[] = [
  "none",
  "mild",
  "strong",
  "magnetic",
];
const DISTINCT: readonly DistinctivenessLevel[] = [
  "commodity",
  "typical",
  "distinct",
  "rare",
];
const AGING: readonly AgingTier[] = [
  "none",
  "entry",
  "aged",
  "reservaPlus",
];

function pickEnum<T extends string>(
  raw: unknown,
  allowed: readonly T[]
): T | null {
  if (typeof raw !== "string") return null;
  const v = raw.trim();
  return (allowed as readonly string[]).includes(v) ? (v as T) : null;
}

function asCite(raw: unknown): string {
  if (typeof raw !== "string") return "";
  return raw.trim().replace(/\s+/g, " ").slice(0, 240);
}

function citeHasSubstance(cite: string, minLen = 12): boolean {
  return cite.replace(/\s/g, "").length >= minLen;
}

/** Proper-name signal: at least one Capitalized token ≥2 letters. */
function citeHasProperName(cite: string): boolean {
  if (!cite.trim()) return false;
  return /(?:^|[\s,./(«"'])[\p{Lu}][\p{L}'’-]{1,}/u.test(cite);
}

function citeHasHumanLink(cite: string): boolean {
  const c = cite
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{M}/gu, "");
  return (
    /padre|madre|hijo|hija|familia|fund|herencia|generacion|esposa|esposo|nieto|abuelo|duo|pareja|sucesor|founder|family|daughter|heir/.test(
      c
    ) || /\bson\s+of\b|\b(?:his|her|their|the)\s+son\b/.test(c)
  );
}

function citeHasPlaceSpecifics(cite: string): boolean {
  const c = cite
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{M}/gu, "");
  if (
    /vineyard|vinedo|vina|parcela|pago|finca|pueblo|aldea|single\s*vineyard|lieu-?dit|cru|terroir\s+de/.test(
      c
    )
  ) {
    return true;
  }
  // Generic DO-only cites don't count as bottle-specific.
  if (
    /^(ribera(\s+del\s+duero)?|rioja|priorat|mendoza|valle de guadalupe|bordeaux|burgundy|toscana|chianti)[\s.]*$/i.test(
      cite.trim()
    )
  ) {
    return false;
  }
  return citeHasSubstance(cite, 18);
}

function citeSupportsOutstanding(cite: string): boolean {
  const c = cite
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{M}/gu, "");
  return /icono|referencia|benchmark|grand\s*cru|primera\s*linea|cult|legendary|benchmark|world[- ]class|mejor\s+de/.test(
    c
  );
}

export function parseCavataleRatingCites(raw: unknown): CavataleRatingCites {
  const o =
    raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  return {
    craftCite: asCite(o.craftCite ?? o.craft_cite ?? o.craftJustification),
    peopleCite: asCite(
      o.peopleCite ?? o.people_cite ?? o.peopleJustification ?? o.personas
    ),
    placeCite: asCite(o.placeCite ?? o.place_cite ?? o.placeJustification),
    tellCite: asCite(
      o.tellCite ?? o.tell_cite ?? o.tellabilityCite ?? o.mesaCite
    ),
    distinctCite: asCite(
      o.distinctCite ?? o.distinct_cite ?? o.originalityCite
    ),
  };
}

/**
 * Downgrade optimistic enums that lack concrete citations.
 * Same bottle + same real facts → same sanitized evidence → same score.
 */
export function sanitizeCavataleEvidence(
  evidence: CavataleRatingEvidence,
  cites: CavataleRatingCites
): CavataleRatingEvidence {
  const { agingTier } = evidence;
  let { craft, people, placeFacts, tellability, distinctiveness } = evidence;

  if (craft === "outstanding" && !citeSupportsOutstanding(cites.craftCite)) {
    craft = citeHasSubstance(cites.craftCite, 15) ? "fine" : "sound";
  }
  if (craft === "fine" && !citeHasSubstance(cites.craftCite, 15)) {
    craft = "sound";
  }

  if (people === "rich") {
    if (!citeHasProperName(cites.peopleCite)) {
      people = citeHasSubstance(cites.peopleCite, 8) ? "generic" : "none";
    } else if (!citeHasHumanLink(cites.peopleCite)) {
      people = "named";
    }
  } else if (people === "named" && !citeHasProperName(cites.peopleCite)) {
    people = citeHasSubstance(cites.peopleCite, 8) ? "generic" : "none";
  }

  if (
    (placeFacts === "bottleSpecific" || placeFacts === "intimate") &&
    !citeHasPlaceSpecifics(cites.placeCite)
  ) {
    placeFacts = citeHasSubstance(cites.placeCite, 8) ? "regionOnly" : "none";
  }
  if (placeFacts === "intimate" && !citeHasHumanLink(cites.placeCite)) {
    placeFacts = "bottleSpecific";
  }

  if (tellability === "magnetic" && !citeHasSubstance(cites.tellCite, 28)) {
    tellability = citeHasSubstance(cites.tellCite, 16)
      ? "strong"
      : citeHasSubstance(cites.tellCite, 8)
        ? "mild"
        : "none";
  }
  if (tellability === "strong" && !citeHasSubstance(cites.tellCite, 16)) {
    tellability = citeHasSubstance(cites.tellCite, 8) ? "mild" : "none";
  }

  if (distinctiveness === "rare" && !citeHasSubstance(cites.distinctCite, 20)) {
    distinctiveness = citeHasSubstance(cites.distinctCite, 12)
      ? "distinct"
      : "typical";
  }
  if (
    distinctiveness === "distinct" &&
    !citeHasSubstance(cites.distinctCite, 12)
  ) {
    distinctiveness = "typical";
  }

  return {
    craft,
    people,
    placeFacts,
    tellability,
    distinctiveness,
    agingTier,
  };
}

export function parseCavataleRatingEvidence(
  raw: unknown
): CavataleRatingEvidence | null {
  const parsed = parseCavataleEvidenceRaw(raw);
  if (!parsed) return null;
  return sanitizeCavataleEvidence(parsed.evidence, parsed.cites);
}

/**
 * Enums only — no cite-based sanitize.
 * Use for stored prior evidence (cites are not persisted) so reloads
 * do not invent fake axis distance vs a fresh classify.
 */
export function parseCavataleRatingEvidenceEnumsOnly(
  raw: unknown
): CavataleRatingEvidence | null {
  return parseCavataleEvidenceRaw(raw)?.evidence ?? null;
}

export type CavataleEvidenceParsed = {
  evidence: CavataleRatingEvidence;
  cites: CavataleRatingCites;
};

/** Parse enums + cites without sanitizing. */
export function parseCavataleEvidenceRaw(
  raw: unknown
): CavataleEvidenceParsed | null {
  if (!raw || typeof raw !== "object") return null;
  const o = raw as Record<string, unknown>;
  const craft = pickEnum(o.craft ?? o.calidad ?? o.tasteCraft, CRAFT);
  const people = pickEnum(o.people ?? o.personas ?? o.humans, PEOPLE);
  const placeFacts = pickEnum(o.placeFacts ?? o.lugar ?? o.place, PLACE);
  const tellability = pickEnum(
    o.tellability ?? o.mesa ?? o.tableHook,
    TELL
  );
  const distinctiveness = pickEnum(
    o.distinctiveness ?? o.originality ?? o.rareza,
    DISTINCT
  );
  const agingTier = pickEnum(
    o.agingTier ?? o.aging ?? o.añejamiento,
    AGING
  );
  if (
    !craft ||
    !people ||
    !placeFacts ||
    !tellability ||
    !distinctiveness ||
    !agingTier
  ) {
    return null;
  }
  return {
    evidence: {
      craft,
      people,
      placeFacts,
      tellability,
      distinctiveness,
      agingTier,
      // The first version was saved as `true`.
      ...(o.sourced === true ? { sourced: 1 } : typeof o.sourced === "number" ? { sourced: o.sourced } : {}),
    },
    cites: parseCavataleRatingCites(o),
  };
}

/** Infer aging tier from ficha text (deterministic; complements model enum). */
export function inferAgingTierFromFicha(
  aging: string | null | undefined
): AgingTier {
  const a = (aging ?? "").toLowerCase().normalize("NFD").replace(/\p{M}/gu, "");
  if (!a.trim()) return "none";
  if (
    /gran\s*reserva|reserva\s+especial|vieilles?\s*vignes|old\s*vines?|extra\s*aged|premier\s*cru|grand\s*cru/.test(
      a
    )
  ) {
    return "reservaPlus";
  }
  if (
    /reserva|crianza|barrica|roble|oak|elevage|eleve|aged|anada|\banos?\b|meses|months|years/.test(
      a
    )
  ) {
    return "aged";
  }
  if (/joven|young|sin\s*barrica|unoaked|sin\s*crianza/.test(a)) {
    return "entry";
  }
  return "none";
}

/**
 * When the ficha states crianza, trust it over an optimistic model enum.
 * Model may still fill when ficha has no aging signal.
 */
export function resolveAgingTierForScore(
  evidenceTier: AgingTier,
  fichaAging?: string | null
): AgingTier {
  const fromFicha = inferAgingTierFromFicha(fichaAging);
  if (fromFicha !== "none") return fromFicha;
  return evidenceTier;
}

/** Enough signal to publish a score (not pure guesswork). */
export function evidenceIsScorable(e: CavataleRatingEvidence): boolean {
  if (e.craft !== "unknown") return true;
  if (e.people === "named" || e.people === "rich") return true;
  if (e.placeFacts === "bottleSpecific" || e.placeFacts === "intimate") {
    return true;
  }
  return false;
}

function clampHalf(n: number): number {
  return snapHalfPoint(Math.min(5, Math.max(1, n))) ?? 1;
}

/** Oficio = craft reputation/style clarity + aging signal (not palate fantasy). */
export function mapTasteAxis(e: CavataleRatingEvidence): number {
  const base: Record<CraftLevel, number> = {
    unknown: 2.5,
    basic: 2.0,
    sound: 3.0,
    fine: 4.0,
    outstanding: 4.5,
  };
  let score = base[e.craft];
  if (e.craft === "sound" || e.craft === "fine" || e.craft === "outstanding") {
    if (e.agingTier === "aged" || e.agingTier === "reservaPlus") score += 0.5;
  }
  if (e.craft === "fine" && e.agingTier === "reservaPlus") score += 0.5;
  return clampHalf(score);
}

/** Gente = named humans / human link only (place lives in Lugar). */
export function mapStoryAxis(e: CavataleRatingEvidence): number {
  const people: Record<PeopleLevel, number> = {
    none: 2.0,
    generic: 2.5,
    named: 3.5,
    rich: 4.5,
  };
  return clampHalf(people[e.people]);
}

/** Mesa = how tellable the real facts are at dinner (+ character lift). */
export function mapTableAxis(e: CavataleRatingEvidence): number {
  const base: Record<TellabilityLevel, number> = {
    none: 2.0,
    mild: 3.0,
    strong: 4.0,
    magnetic: 4.5,
  };
  let score = base[e.tellability];
  const peopleLift =
    (e.people === "named" || e.people === "rich") &&
    e.tellability !== "none";
  const characterLift =
    e.distinctiveness === "distinct" || e.distinctiveness === "rare";
  // One lift max — strong+named+distinct must not auto-cap at 5.0.
  if (peopleLift || characterLift) score += 0.5;
  return clampHalf(score);
}

/** Lugar = place specificity + distinctiveness vs commodity DO filler. */
export function mapOriginalityAxis(e: CavataleRatingEvidence): number {
  const place: Record<PlaceFactsLevel, number> = {
    none: 1.5,
    regionOnly: 2.5,
    bottleSpecific: 3.5,
    intimate: 4.5,
  };
  const characterAdj: Record<DistinctivenessLevel, number> = {
    commodity: -0.5,
    typical: 0,
    distinct: 0.5,
    rare: 1.0,
  };
  return clampHalf(place[e.placeFacts] + characterAdj[e.distinctiveness]);
}

/**
 * Map structured evidence → four half-point axes (deterministic).
 * Ficha aging text wins over model agingTier when present.
 */
export function computePartsFromEvidence(
  evidence: CavataleRatingEvidence,
  ficha?: { aging?: string | null }
): CavataleRatingParts | null {
  const agingTier = resolveAgingTierForScore(
    evidence.agingTier,
    ficha?.aging
  );
  const e: CavataleRatingEvidence = { ...evidence, agingTier };
  if (!evidenceIsScorable(e)) return null;
  return {
    taste: mapTasteAxis(e),
    story: mapStoryAxis(e),
    table: mapTableAxis(e),
    originality: mapOriginalityAxis(e),
  };
}

export function computeOfficialFromEvidence(
  evidence: CavataleRatingEvidence,
  ficha?: { aging?: string | null }
): number | null {
  const parts = computePartsFromEvidence(evidence, ficha);
  return parts ? computeCavataleRatingFromParts(parts) : null;
}

export type CavataleAxisKey =
  | "market"
  | "taste"
  | "story"
  | "table"
  | "originality";

export type CavataleAxisBreakdownRow = {
  key: CavataleAxisKey;
  score: number;
  weight: number;
  contribution: number;
};

/** Rows for UI: axis score × weight → contribution to total. */
export function buildCavataleAxisBreakdown(
  parts: CavataleRatingParts
): CavataleAxisBreakdownRow[] {
  if (hasMarketConsensus(parts)) {
    const w = CAVATALE_RATING_WEIGHTS_HYBRID;
    const keys: CavataleAxisKey[] = [
      "market",
      "taste",
      "originality",
      "story",
      "table",
    ];
    return keys.map((key) => {
      const weight = w[key];
      const score = parts[key] as number;
      return {
        key,
        score,
        weight,
        contribution: Math.round(score * weight * 10) / 10,
      };
    });
  }
  const keys: Array<"taste" | "originality" | "story" | "table"> = [
    "taste",
    "originality",
    "story",
    "table",
  ];
  return keys.map((key) => {
    const weight = CAVATALE_RATING_WEIGHTS[key];
    const score = parts[key];
    return {
      key,
      score,
      weight,
      contribution: Math.round(score * weight * 10) / 10,
    };
  });
}

export type CavataleEvidenceKey = Exclude<keyof CavataleRatingEvidence, "sourced">;

export const CAVATALE_EVIDENCE_KEYS: CavataleEvidenceKey[] = [
  "craft",
  "people",
  "placeFacts",
  "tellability",
  "distinctiveness",
  "agingTier",
];

/** Prompt block: explicit rubric + enum checklist (shared by research-wine). */
export const CAVATALE_RATING_RUBRIC_PROMPT = `## Rating Cavatale v3 — híbrido (reproducible)

Pregunta: ¿qué tan fuerte es esta botella como elección de cava para abrir y contar algo verdadero, anclada al consenso público?
NO es solo Vivino. NO es solo folklore. Es consenso de mercado + ADN Cavatale.

El SERVIDOR:
1) busca consenso público (Vivino 1–5 y/o Wine-Searcher 0–100) con web search
   (misma cosecha o all-vintages de la MISMA línea; no otra variante),
2) baja enums sin cita suficiente,
3) calcula el total con pesos fijos:
   CON consenso: 50% Mercado · 22% Oficio · 12% Lugar · 9% Gente · 7% Mesa.
   SIN consenso: 40% Oficio · 20% Lugar · 20% Gente · 20% Mesa.
Justicia: el consenso público ancla el total; la evidencia no debe hundir una línea
comercial tipica a “fracaso” ni inflar marketing a icono.

Devuelve OBLIGATORIAMENTE ratingEvidence si la identidad es clara.
NUNCA uses cavataleRating libre como fuente de verdad.
El campo vivino es estimación secundaria; el consenso oficial lo fija el servidor.
Si hay crianza en ficha, agingTier debe respetarla (Joven→entry; Crianza/Reserva→aged; Gran Reserva→reservaPlus).
No trates dos variantes de la misma casa como el mismo vino.

### ratingEvidence — enums + citas

Incluye SIEMPRE: craftCite, peopleCite, placeCite, tellCite, distinctCite ("" si no hay hecho).

craft: unknown / basic / sound / fine / outstanding
- fine = reputación clara de calidad de ESA línea (alta gama Ribera/Valbuena cuenta).
- outstanding casi nunca (icono de categoría).

people: none / generic / named / rich
- named exige nombre propio real (fundador, familia, enólogo) que conozcas con certeza.
- PROHIBIDO inventar «hermanos/familia + apellido de la bodega» por etimología. Sin certeza → people=none|generic y peopleCite "".

placeFacts: none / regionOnly / bottleSpecific / intimate
- bottleSpecific si hay pueblo (Valbuena), milla de oro, viñedo propio, paraje — NO basta “Ribera del Duero” genérica.

tellability: none / mild / strong / magnetic
distinctiveness: commodity / typical / distinct / rare
agingTier: none / entry / aged / reservaPlus

### Anti-inflado y anti-castigo (justicia)
- Sin cita → el servidor degrada. No inventes citas ni biografías.
- Misma evidencia → mismos enums.
- No regales outstanding/rich/magnetic/rare.
- Línea de entrada de casa seria (Finca Resalso / Emilio Moro entry): craft=sound, distinctiveness=typical, people=named. NO fine+distinct.
- Línea comercial de marca conocida / blend multi-región (Meiomi Pinot California, etc.): craft=sound, distinctiveness=typical, placeFacts=regionOnly, tellability=mild; people=named solo con fundador verificable. NO basic+commodity (eso es marca blanca sin identidad).
- No trates como commodity una bodega seria de pueblo/milla de oro con proyecto real.
- Casa con fundador público VERIFICABLE → people=named con cita real. Si no estás seguro del nombre → no inventes; people=none|generic.
- Si la evidencia previa ya era precisa y los hechos no cambiaron → mismos enums (estabilidad).
- El consenso Vivino lo fija el servidor: tú no lo inventes NI castigues la evidencia para “compensar” un Vivino alto o bajo.
- NUNCA menciones Vivino en summary/curiosity/talkHook/pairingNote.`;
