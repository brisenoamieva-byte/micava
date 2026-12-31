/**
 * Market consensus rating lookup (Vivino community + Wine-Searcher aggregate)
 * via Kimi $web_search — same pattern as price research.
 */

import { extractJsonObject } from "@/lib/scan-label";
import { kimiChatWithWebSearch } from "@/lib/kimi-web-search";
import type { KimiTokenUsage } from "@/lib/kimi-usage";
import { mentions, wineWithWinery } from "@/lib/wine-search-terms";

const MODEL = process.env.KIMI_MODEL?.trim() || "kimi-k2.6";
export const CONSENSUS_RESEARCH_MAX_ROUNDS = 3;

/** Market scores use one decimal (Vivino-style), not half-points. */
export function snapMarketScore(value: number | null | undefined): number | null {
  if (value == null || !Number.isFinite(value)) return null;
  const snapped = Math.round(value * 10) / 10;
  if (snapped < 1 || snapped > 5) return null;
  return snapped;
}

export type WineConsensusIdentity = {
  name: string;
  winery?: string;
  country?: string;
  region?: string;
  vintage?: number | null;
  type?: string;
  grape?: string;
  aging?: string;
};

export type WineConsensusResult = {
  /** Blended 1–5 market score ready for Cavatale hybrid formula. */
  score: number | null;
  vivino: number | null;
  wineSearcher100: number | null;
  source: "vivino" | "wine-searcher" | "blended" | null;
  confidence: "high" | "medium" | "low" | null;
  /** How tightly the public hit matches this SKU. */
  matchKind: "exact" | "all_vintages" | "wrong_variant" | "unknown" | null;
  notes: string | null;
  usage: KimiTokenUsage | null;
  error: string | null;
};

/** Map Wine-Searcher / critic 50–100 aggregate onto a Vivino-like 1–5 band. */
export function critic100ToFiveScale(score100: number): number | null {
  if (!Number.isFinite(score100)) return null;
  const s = Math.min(100, Math.max(50, score100));
  // 50→1.0 … 100→5.0 linear, then snap to one decimal.
  const raw = 1 + ((s - 50) / 50) * 4;
  return snapMarketScore(raw);
}

function asNum(v: unknown): number | null {
  if (v == null || v === "") return null;
  const n = typeof v === "number" ? v : Number(String(v).replace(",", "."));
  return Number.isFinite(n) ? n : null;
}

function asStr(v: unknown): string | null {
  if (typeof v !== "string") return null;
  const t = v.trim();
  return t || null;
}

function clampVivino(n: number | null): number | null {
  if (n == null) return null;
  if (n < 1 || n > 5) return null;
  return snapMarketScore(n);
}

export function blendMarketScores(
  vivino: number | null,
  wineSearcher100: number | null
): {
  score: number | null;
  source: WineConsensusResult["source"];
} {
  const v = clampVivino(vivino);
  const ws = critic100ToFiveScale(wineSearcher100 ?? NaN);
  if (v != null && ws != null) {
    const blended = snapMarketScore(v * 0.7 + ws * 0.3);
    return { score: blended, source: "blended" };
  }
  if (v != null) return { score: v, source: "vivino" };
  if (ws != null) return { score: ws, source: "wine-searcher" };
  return { score: null, source: null };
}

/**
 * Prefer a stable prior when the new lookup only wobbles slightly.
 * Does not freeze — large market moves still apply.
 */
export function stabilizeMarketScore(
  prior: number | null | undefined,
  incoming: number | null,
  maxWobble = 0.15
): number | null {
  if (incoming == null) {
    return prior != null && Number.isFinite(prior)
      ? snapMarketScore(prior)
      : null;
  }
  if (prior == null || !Number.isFinite(prior)) return incoming;
  if (Math.abs(incoming - prior) <= maxWobble) return snapMarketScore(prior);
  return incoming;
}

function buildConsensusSystem(): string {
  return `Eres un investigador de calificaciones públicas de vino. Usa web_search.
Busca SOLO el promedio comunitario Vivino (escala 1–5) y/o el score agregado Wine-Searcher (0–100) de ESTA botella exacta (línea + crianza + uva + cosecha).
NO inventes números. Misma bodega ≠ misma botella.
El promedio de Vivino aparece como "Community reviews. 3.8. 17608 ratings" o "3.8 (17608 ratings)" en la página de ESE vino (mira el título y la URL). No uses la nota de un usuario suelto, la de otro vino que salga en la misma página ni el promedio de la bodega. Si hay varias páginas de la misma línea, usa la que tenga más ratings.
Devuelve SOLO JSON:
{"vivino":number|null,"wineSearcher100":number|null,"confidence":"high"|"medium"|"low","matchKind":"exact"|"all_vintages"|"wrong_variant"|"unknown","notes":string}

matchKind:
- exact: misma línea/designación y preferible misma cosecha (o claramente esa SKU).
- all_vintages: promedio de la MISMA línea/designación sin desglose por cosecha (válido y preferible a null cuando la añada es nueva o hay pocas reseñas de ese año).
- wrong_variant: el hit es otra crianza, otra uva, otra línea de la casa, o botella distinta.
- unknown: no queda claro.

Regla de justicia: si encuentras Vivino/WS de la misma línea (Meiomi Pinot Noir, etc.) pero solo “all vintages” o la añada pedida aún no tiene masa de reviews → matchKind=all_vintages + números reales. NO dejes vivino=null por no hallar la cosecha exacta. wrong_variant solo si es OTRA línea/crianza/uva.`;
}

function buildConsensusUser(wine: WineConsensusIdentity): string {
  const vintage =
    wine.vintage != null && Number.isFinite(wine.vintage)
      ? String(wine.vintage)
      : "sin añada";
  return `Identidad exacta (NO sustituyas por otra variante de la casa):
- Nombre / línea: ${wine.name}
- Bodega: ${wine.winery || "—"}
- País/región: ${wine.country || "—"} / ${wine.region || "—"}
- Tipo: ${wine.type || "—"}
- Uva: ${wine.grape || "—"}
- Crianza / designación: ${wine.aging || "—"}
- Cosecha: ${vintage}

Busca Vivino average (1–5) y Wine-Searcher aggregate (≈0–100) de ESTA línea.
Prioridad: (1) misma cosecha si existe con reviews, (2) all vintages de la MISMA línea, (3) null solo si no hay hit fiable.
Si la cosecha es reciente y solo hay all-vintages de esa línea → matchKind=all_vintages (NO null).
Otra crianza/uva/línea de la casa → matchKind=wrong_variant.
JSON final obligatorio.`;
}

function emptyResult(
  usage: KimiTokenUsage | null,
  error: string
): WineConsensusResult {
  return {
    score: null,
    vivino: null,
    wineSearcher100: null,
    source: null,
    confidence: null,
    matchKind: null,
    notes: null,
    usage,
    error,
  };
}

/**
 * Short queries that rank this wine's own Vivino page, not its siblings.
 * "Community reviews ratings" is how that page words its average: asked for
 * "rating", the search often returned the page with a snippet that left it out.
 * The year is left out too, because the average covers every vintage.
 */
export function buildVivinoSearchQueries(wine: WineConsensusIdentity): string[] {
  const bottle = wineWithWinery(wine.name, wine.winery);
  const region = wine.region && !mentions(wine.name, wine.region) ? wine.region : "";
  const ask = "Vivino community reviews ratings";
  return [...new Set([`${bottle} ${ask}`, [bottle, region, ask].filter(Boolean).join(" ")])];
}

/**
 * Look up public market ratings for a bottle (Vivino + Wine-Searcher).
 */
export async function researchWineMarketConsensus(options: {
  apiKey: string;
  wine: WineConsensusIdentity;
  priorScore?: number | null;
}): Promise<WineConsensusResult> {
  const { apiKey, wine, priorScore } = options;

  const result = await kimiChatWithWebSearch({
    apiKey,
    model: MODEL,
    system: buildConsensusSystem(),
    user: buildConsensusUser(wine),
    maxRounds: CONSENSUS_RESEARCH_MAX_ROUNDS,
    maxTokens: 512,
    searchQuery: [
      wine.name,
      wine.winery,
      wine.aging,
      wine.grape,
      wine.vintage != null ? String(wine.vintage) : "",
      "Vivino rating Wine-Searcher",
    ]
      .filter(Boolean)
      .join(" "),
    extraSearchQueries: buildVivinoSearchQueries(wine),
  });

  if (!result.content) {
    const kept = stabilizeMarketScore(priorScore ?? null, null);
    return {
      ...emptyResult(
        result.usage,
        result.error || "Búsqueda de consenso sin contenido."
      ),
      score: kept,
      vivino: kept,
      source: kept != null ? "vivino" : null,
      notes: "Se reutilizó consenso previo por fallo de búsqueda.",
      error: null,
    };
  }

  try {
    const raw = extractJsonObject(result.content) as Record<string, unknown>;
    const vivino = clampVivino(asNum(raw.vivino ?? raw.vivinoRating));
    const wineSearcher100 = asNum(
      raw.wineSearcher100 ?? raw.wine_searcher ?? raw.criticScore ?? raw.score
    );
    const wsOk =
      wineSearcher100 != null &&
      wineSearcher100 >= 50 &&
      wineSearcher100 <= 100
        ? wineSearcher100
        : null;
    const { score: blended, source } = blendMarketScores(vivino, wsOk);
    const confidenceRaw = asStr(raw.confidence)?.toLowerCase();
    const confidence =
      confidenceRaw === "high" ||
      confidenceRaw === "medium" ||
      confidenceRaw === "low"
        ? confidenceRaw
        : null;
    const matchRaw = asStr(raw.matchKind ?? raw.match_kind)?.toLowerCase();
    const matchKind =
      matchRaw === "exact" ||
      matchRaw === "all_vintages" ||
      matchRaw === "wrong_variant" ||
      matchRaw === "unknown"
        ? matchRaw
        : blended != null
          ? ("unknown" as const)
          : null;

    // Hybrid market: exact SKU OR same-line all-vintages (fair for new vintages).
    // Still reject wrong_variant / unknown / low confidence.
    const usableForHybrid =
      blended != null &&
      (matchKind === "exact" || matchKind === "all_vintages") &&
      confidence !== "low";
    const score = usableForHybrid
      ? stabilizeMarketScore(priorScore ?? null, blended)
      : null;

    if (score == null) {
      return {
        score: null,
        vivino,
        wineSearcher100: wsOk,
        source: null,
        confidence,
        matchKind,
        notes: asStr(raw.notes),
        usage: result.usage,
        error:
          matchKind === "wrong_variant"
            ? "El rating público es de otra variante (crianza/uva/línea)."
            : "Sin rating público fiable de esta línea para el score híbrido.",
      };
    }

    return {
      score,
      vivino,
      wineSearcher100: wsOk,
      source,
      confidence,
      matchKind,
      notes: asStr(raw.notes),
      usage: result.usage,
      error: null,
    };
  } catch (e) {
    // Do not invent matchKind=exact. Reuse prior score only as soft continuity
    // when the lookup failed — route still only uses .score for hybrid.
    const kept = stabilizeMarketScore(priorScore ?? null, null);
    return {
      ...emptyResult(
        result.usage,
        e instanceof Error
          ? `JSON de consenso inválido: ${e.message}`
          : "JSON de consenso inválido."
      ),
      score: kept,
      vivino: kept,
      source: kept != null ? "vivino" : null,
      matchKind: null,
      confidence: null,
      error: null,
      notes: "Se reutilizó consenso previo por JSON inválido.",
    };
  }
}
