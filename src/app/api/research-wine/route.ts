import { NextResponse } from "next/server";
import { guardKimiApi } from "@/lib/api-guard";
import {
  CAVATALE_RATING_RUBRIC_PROMPT,
  CAVATALE_EVIDENCE_CLASSIFY_PROMPT,
  CAVATALE_EVIDENCE_RESPONSE_SCHEMA,
  applyIdentityEvidenceAnchors,
  attachMarketConsensus,
  computePartsFromEvidence,
  evidenceAxisDistance,
  mergeEvidenceSamples,
  parseCavataleEvidenceRaw,
  parseCavataleRatingEvidenceEnumsOnly,
  type CavataleEvidenceParsed,
  type CavataleRatingEvidence,
  type CavataleRatingParts,
} from "@/lib/cavatale-rating";
import {
  geminiGenerateJson,
  isLlmCapacityError,
  resolveKimiFallback,
  resolvePrimaryLlm,
  RESEARCH_WINE_RESPONSE_SCHEMA,
} from "@/lib/gemini";
import {
  assessKimiStoryQuality,
  buildUserCorrectionPromptBlock,
  normalizeUserCorrectionNote,
  parseKimiResearchFromModelText,
  polishKimiResearchNarratives,
  resolveOfficialCavataleRating,
  wineIdentityForResearch,
  type KimiResearch,
} from "@/lib/kimi-research";
import { extractJsonObject } from "@/lib/scan-label";
import {
  addKimiUsage,
  KIMI_API_TEMPERATURE,
  parseKimiUsage,
  recordKimiUsage,
  type KimiTokenUsage,
} from "@/lib/kimi-usage";
import { resolveMarketGeoFromRequest } from "@/lib/market-geo";
import {
  researchWineRetailPrice,
  type WinePriceResearchResult,
} from "@/lib/wine-price-research";
import {
  researchWineMarketConsensus,
  type WineConsensusResult,
} from "@/lib/wine-consensus-research";
import {
  STORY_CHECK_SCHEMA,
  buildSourcesPrompt,
  gatherStorySources,
  isUnreadable,
  keepSupported,
  noSourcesStory,
  rewritePrompt,
  storyWeight,
} from "@/lib/story-sources";
import {
  openLibrary,
  type LibraryScore,
  type OpenLibrary,
} from "@/lib/wine-library";

export const runtime = "nodejs";
export const maxDuration = 120;

const KIMI_BASE = "https://api.moonshot.ai/v1";
const KIMI_MODEL = process.env.KIMI_MODEL?.trim() || "kimi-k2.6";
const USAGE_ROUTE = "research-wine";

const SYSTEM = `Eres el narrador y crítico de Cavatale: conviertes una botella de una cava personal en algo que la gente QUIERE escuchar y contar, y clasificas evidencia para el Rating Cavatale oficial.

Regla #0 — VERDAD antes que teatro: está PROHIBIDO inventar. Si no sabes un hecho, no lo digas. Una historia corta y honesta vale más que una inventada “para impresionar”.
No inventes dueños, fundadores, “hermanos/familia X”, enólogos, fechas, premios, anécdotas ni biografías. En especial: NO fabriques parentesco solo porque el apellido coincide con el nombre de la bodega (p. ej. nunca digas «los hermanos Barrigón» solo porque la bodega se llama Barrigón).

El clic "Contar historia" debe valer la pena. Prohibido sonar a ficha de tienda, catálogo Vivino o párrafo de Wikipedia sobre la denominación. Escribe con calidez y precisión — teatro solo si está anclado en hechos que sí conozcas.

Prioridad narrativa (en este orden):
1) HECHOS VERIFICABLES de ESTA botella/bodega — estilo, añada, crianza, lugar concreto, proyecto conocido.
2) PERSONAS — solo si tienes certeza razonable e independiente (fundador/a, enólogo/a, dueño con nombre público). Si no, OMITE personas; no rellenes.
3) Nunca un folleto genérico de la DO ni marketing vacío.

Responde SOLO con JSON válido (sin markdown) con estas claves:
ratingEvidence, ratingParts, cavataleRating, vivino, price, confidence, summary, curiosity, talkHook, pairings, pairingNote, originWinery, originCountry, originRegion, originType.

Identidad de la botella (para rellenar la ficha si el usuario la dejó vacía):
- originWinery: productor real, o "" si no estás seguro.
- originCountry: país de ESTA botella. Nombre en español de un país vinícola conocido (México, Francia, Líbano, Italia…), o "" si no estás seguro. No uses el país del usuario.
- originRegion: DO / valle / appellation, o "".
- originType: exactamente uno de Tinto | Blanco | Rosado | Espumoso | Ron | Whisky | Tequila | Mezcal | Gin | Cognac | Otro destilado, o "" si no estás seguro.
Si la ficha ya trae bodega, país, región o tipo, repítelos solo si son correctos. Si están vacíos o son un valor por defecto que contradice la botella, escribe el dato real.

${CAVATALE_RATING_RUBRIC_PROMPT}

## Estimaciones de referencia (secundarias)

- vivino (number|null): mejor estimación del promedio comunitario 1–5 de ESTA botella; si no hay señal, null. Independiente de cavataleRating. Nunca inventes un Vivino “bonito”.
- price (number|null): déjalo null. El servidor busca precio de menudeo con web search (geo del usuario) y lo guarda en MXN. No inventes precios de memoria.
- confidence: "high" | "medium" | "low". "high" SOLO si la identidad es clara Y los hechos narrativos que afirmas son los que sí conoces (no por inventar personas). Si dudaste de gente/fechas, usa "medium" o "low".

## Campos narrativos — coherencia de UNA sola botella

Los cuatro campos hablan del MISMO vino concreto. Misma bodega, mismos hechos. No mezcles datos de otra etiqueta ni inventes para rellenar.

- summary (string): LA HISTORIA — 2–4 frases cortas (máx. ~80 palabras).
  Abre con un detalle vivo y VERIFICABLE de ESTA botella/bodega — NUNCA con denominación/región genérica ("X es una de las denominaciones más…", "Este tinto de Ribera…", "Se elabora en…").
  Nombres de personas SOLO con certeza. Si no los conoces: 2–3 frases honestas con lo concreto que sí sepas (lugar, estilo, añada, proyecto). Di la incertidumbre con naturalidad.
  Detalle concreto permitido: añada, crianza, viñedo/pueblo conocido, estilo — NO un nombre inventado.
  Prohibido wine-speak vacío: "equilibrio perfecto", "expresión del terroir", "final largo y sedoso", "notas de fruta roja y especias" sin anclaje factual.

- curiosity (string): EL DATO QUE SE REPITE — 1 frase (máx. 2, ~40 palabras). Hecho sorprendente VERIFICABLE del lugar/bodega/botella. Distinto del summary. Prohibido lo obvio y lo inventado. Si no tienes un dato sólido, una frase corta honesta sobre el estilo o el lugar concreto — nunca un parentesco fabricado.

- talkHook (string): EL GANCHO DE MESA — 1 frase corta anclada en un hecho real (no inventes provocaciones biográficas). Evita preguntas de cata ("¿notas fruta o madera?"). Distinto de summary y curiosity.

- pairings (string[]): 4 platillos CONCRETOS para ESTA botella, anclados al MERCADO del usuario (ver bloque de mercado). Piensa en lo que alguien pediría o cocinaría HOY con esta botella (casa, restaurante, cena informal) — no en un catálogo de platillos típicos/folclóricos del país. No listas genéricas de uva. No sugieras cocina solo-mexicana regional si el usuario NO está en México.

- pairingNote (string): 1 frase corta con el hilo del maridaje. Sin mencionar Vivino ni Cavatale.

## Prohibiciones de apertura (summary)

NO empieces con variantes de:
- "es una de las denominaciones/regiones/bodegas más…"
- "pertenece a la D.O. / denominación de origen…"
- "se elabora en la región de…"
- "conocido por sus vinos/uvas…"
- "este vino es un tinto/blanco de…"
- "representa la esencia/tradición de…"

## Reglas de oro

1. Verdad > teatro. Hechos de botella/lugar > personas (solo si las conoces) > marketing de denominación.
2. Nunca inventes dueños, fundadores, enólogos, parentescos, fechas familiares ni premios. No “hermanos/familia + apellido de la bodega” por etimología.
3. Si la ficha es incompleta o la identidad es dudosa: confidence "low" o "medium", ratingEvidence null si hace falta, summary corto y honesto — no rellenes con catálogo ni biografías.
4. summary, curiosity, talkHook y pairings NO repiten la misma idea.
5. No digas que consultaste Vivino/internet en vivo.
6. Idioma natural (México/LatAm por defecto en es; inglés natural en en). Sin emojis. Sin markdown dentro de los strings.
7. JSON estricto: comillas dobles solo para delimitar strings. Dentro de summary/curiosity/talkHook/pairingNote usa «» o ' si necesitas citar; sin saltos de línea literales dentro de strings.`;


function buildMarketPairingsBlock(market: {
  marketLabel: string;
  countryCode: string;
  isMexico: boolean;
  pairingCuisineHint: string;
}): string {
  return `

## Mercado del usuario (precio + maridaje) — OBLIGATORIO

País/mercado detectado: ${market.marketLabel} (${market.countryCode}).
Orientación de cocina: ${market.pairingCuisineHint}

Reglas de pairings (todas obligatorias):
- Piensa en comidas REALISTAS que alguien pediría o cocinaría en ${market.marketLabel} con ESTA botella: casa, restaurante, carne a la parrilla, pasta, pescado, quesos, asados, cena informal.
- El geo ancla el mercado (ingredientes y costumbres locales están bien), pero NO llenes la lista solo con platillos típicos/folclóricos del país.
- Máximo 1 ítem claramente "tradicional/emblemático" del lugar; el resto cotidianos o de carta internacional que sí se come ahí.
- Evita clichés repetidos de postcard: birria, mole, carnitas, tacos al pastor, chile en nogada, etc. salvo que el vino o el contexto lo pidan de verdad (y aun así, como mucho uno).
${
  market.isMexico
    ? `- En México: prioriza asados, cortes, pollo, pasta, mariscos, quesos, guisos cotidianos, brunch/cena de ciudad — no un menú de feria gastronómica.`
    : `- PROHIBIDO sugerir platillos solo-mexicanos regionales (birria, mole oaxaqueño, carnitas michoacanas, etc.) salvo que el vino sea mexicano y encaje de forma natural.
- Prefiere platos que alguien pediría en ${market.marketLabel} con esta botella.`
}`;
}

const LANG_ES = `

IDIOMA DE SALIDA (obligatorio):
Escribe summary, curiosity, talkHook, pairingNote y cada ítem de pairings en español natural (México/LatAm).`;

const LANG_EN = `

OUTPUT LANGUAGE (required):
Write summary, curiosity, talkHook, pairingNote, and every pairings item in natural English (US/international wine table tone). Keep dish names concrete and appropriate to the user's market (see market block). Do not default to Mexico-only regional dishes unless the market is Mexico. Do not write Spanish in those fields. originCountry stays the Spanish country name (or "").`;

function resolveLocale(raw: Body["locale"]): "es" | "en" {
  const m = typeof raw === "string" ? raw.trim().toLowerCase() : "";
  if (m === "es" || m.startsWith("es-")) return "es";
  return "en";
}

type ResearchMode = "cellar" | "encounter";

type Body = {
  name?: string;
  winery?: string;
  country?: string;
  region?: string;
  type?: string;
  grape?: string;
  aging?: string;
  vintage?: number | null;
  vivino?: number | null;
  /** Prior market consensus / Vivino estimate stored on the bottle. */
  kimiVivino?: number | null;
  cavataleRating?: number | null;
  price?: number | null;
  /** Owner dispute / report of error — NOT ground truth. */
  userCorrection?: string | null;
  /** Alias of userCorrection. */
  feedback?: string | null;
  /**
   * "encounter" = restaurant table tonight (Encuentro).
   * Bias talkHook toward something you can say out loud with the glass in hand.
   * Default / omit = cellar Contar historia.
   */
  mode?: ResearchMode | string | null;
  /**
   * "market" = refresh score + price + consensus without rewriting the story.
   * Used by batch "Actualizar cava".
   */
  refreshMode?: "full" | "market" | string | null;
  /**
   * @deprecated Scores always recompute from sanitized evidence.
   */
  recalculateRating?: boolean;
  /** UI locale: "en" | "es" (default en). Narratives follow this language. */
  locale?: string | null;
  /**
   * ISO 3166-1 alpha-2 market country for retail price search
   * (e.g. MX, US). Overrides Vercel geo / Accept-Language when set.
   */
  countryCode?: string | null;
  /** Alias of countryCode. */
  marketCountry?: string | null;
  /** Prior sanitized evidence (soft consistency anchor — not a score lock). */
  priorEvidence?: CavataleRatingEvidence | null;
  cavataleEvidence?: CavataleRatingEvidence | null;
};

const ENCOUNTER_TALKHOOK_BIAS = `

MODO ENCUENTRO (mesa de esta noche):
Esta consulta viene de un restaurante / mesa ahora — no de una cava en casa.
- talkHook es EL HÉROE: exactamente 1 frase (nunca 2) que se diga EN VOZ ALTA con la copa en la mano.
- Tono: oral, provocador, humano — para esta mesa esta noche. No suena a pregunta de cata ni a tip genérico de sommelier.
- Preferí un "¿sabían que…?" anclado SOLO en hechos reales de ESTA botella. Si no conoces un secreto de gente, usa un hecho concreto de lugar/estilo/añada — no inventes biografías.
- Prohibido: "¿notas…?", "busca aromas de…", "ideal para maridar con…", preguntas de degustación, ganchos genéricos de región/DO, parentescos inventados.
- summary y curiosity siguen siendo el relato completo; talkHook es lo que se lanza primero a la mesa.`;

function resolveMode(raw: Body["mode"]): ResearchMode {
  const m = typeof raw === "string" ? raw.trim().toLowerCase() : "";
  return m === "encounter" || m === "encuentro" ? "encounter" : "cellar";
}

type KimiChatResponse = {
  choices?: Array<{ message?: { content?: string | null } }>;
  error?: { message?: string };
  usage?: {
    prompt_tokens?: number;
    completion_tokens?: number;
    total_tokens?: number;
  };
};

function buildUserPrompt(identity: string, mode: ResearchMode): string {
  const talkHookHint =
    mode === "encounter"
      ? "talkHook (1 frase oral para decir YA en esta mesa, con la copa en la mano — provocación humana, no cata)"
      : "talkHook (provocación de mesa)";

  const opener =
    mode === "encounter"
      ? "Esta botella está en la mesa AHORA (restaurante / cena). Cuenta solo hechos que conozcas de ESTA botella/bodega. Nombra personas únicamente con certeza; si no, omítelas. Nunca inventes hermanos/familia a partir del nombre de la bodega."
      : "Esta botella está a punto de abrirse (o regalarse). Cuenta solo hechos que conozcas de ESTA botella/bodega. Nombra personas únicamente con certeza; si no, omítelas. Nunca inventes hermanos/familia a partir del nombre de la bodega.";

  return `${opener}

Dame JSON con:
1) ratingEvidence puede ir, pero el SERVIDOR clasifica evidencia en un paso aparte (tú prioriza el relato VERAZ).
2) ratingParts opcional; cavataleRating libre lo IGNORA el servidor.
3) summary (historia veraz; NUNCA abrir con denominación/región genérica; NUNCA inventar gente), curiosity, ${talkHookHint}, pairings + pairingNote.
4) vivino solo si lo conoces bien; price siempre null (precio lo busca el servidor con web search).
5) originWinery, originCountry, originRegion, originType: la identidad real de la botella. originCountry en español (Líbano, no Lebanon) o "" si no estás seguro. No inventes.
No metas Vivino en los textos narrativos.
${mode === "encounter" ? ENCOUNTER_TALKHOOK_BIAS : ""}
Ficha:\n\n${identity}`;
}

function finalizeResearch(
  content: string,
  opts?: { winery?: string | null }
): {
  research: Omit<KimiResearch, "kimiCheckedAt">;
  thinStory: boolean;
  ratingParts: ReturnType<typeof parseKimiResearchFromModelText>["ratingParts"];
  ratingEvidence: ReturnType<
    typeof parseKimiResearchFromModelText
  >["ratingEvidence"];
} {
  const parsed = polishKimiResearchNarratives(
    parseKimiResearchFromModelText(content),
    { winery: opts?.winery }
  );
  const { ratingParts, ratingEvidence, ...research } = parsed;
  const quality = assessKimiStoryQuality(research);
  return {
    research,
    thinStory: quality.thin,
    ratingParts,
    ratingEvidence,
  };
}

async function classifyEvidenceOnce(
  llm: { provider: "gemini" | "kimi"; apiKey: string; model: string },
  identity: string,
  prior: CavataleRatingEvidence | null,
  seed: number
): Promise<{
  sample: CavataleEvidenceParsed | null;
  usage: KimiTokenUsage | null;
}> {
  const priorBlock = prior
    ? `\n\nEvidencia previa (úsalá solo si era precisa; corrige si omitió nombres propios o hechos públicos claros):\n${JSON.stringify(prior)}`
    : "";
  const userText = `Clasifica evidencia Cavatale con precisión (ni inflar ni castigar). Misma ficha → mismos enums.${priorBlock}\n\nFicha:\n${identity}`;
  const system =
    CAVATALE_EVIDENCE_CLASSIFY_PROMPT + "\n\n" + CAVATALE_RATING_RUBRIC_PROMPT;

  if (llm.provider === "gemini") {
    try {
      const out = await geminiGenerateJson({
        apiKey: llm.apiKey,
        model: llm.model,
        system,
        userText,
        maxTokens: 1024,
        temperature: 0,
        seed,
        responseSchema: CAVATALE_EVIDENCE_RESPONSE_SCHEMA,
      });
      const raw = extractJsonObject(out.content) as Record<string, unknown>;
      const sample = parseCavataleEvidenceRaw(
        raw.ratingEvidence ?? raw.evidence ?? raw
      );
      return { sample, usage: out.usage };
    } catch {
      return { sample: null, usage: null };
    }
  }

  // Kimi path (fallback / primary without Gemini)
  try {
    const kimiRes = await fetch(`${KIMI_BASE}/chat/completions`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${llm.apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: llm.model || KIMI_MODEL,
        thinking: { type: "disabled" },
        temperature: KIMI_API_TEMPERATURE,
        seed,
        response_format: { type: "json_object" },
        max_tokens: 1024,
        messages: [
          { role: "system", content: system },
          { role: "user", content: userText },
        ],
      }),
    });
    const rawText = await kimiRes.text();
    const payload = JSON.parse(rawText) as KimiChatResponse;
    const usage = parseKimiUsage(payload);
    const content = payload.choices?.[0]?.message?.content?.trim();
    if (!kimiRes.ok || !content) return { sample: null, usage };
    const raw = extractJsonObject(content) as Record<string, unknown>;
    const sample = parseCavataleEvidenceRaw(
      raw.ratingEvidence ?? raw.evidence ?? raw
    );
    return { sample, usage };
  } catch {
    return { sample: null, usage: null };
  }
}

/**
 * Three cold classifications → majority on raw enums → sanitize once.
 * Axis moves only when ≥2 samples agree (method agreement, not score freeze).
 */
async function classifyEvidenceStable(
  llm: { provider: "gemini" | "kimi"; apiKey: string; model: string },
  identity: string,
  prior: CavataleRatingEvidence | null
): Promise<{
  evidence: CavataleRatingEvidence | null;
  usage: KimiTokenUsage | null;
}> {
  const runs = await Promise.all([
    classifyEvidenceOnce(llm, identity, prior, 42),
    classifyEvidenceOnce(llm, identity, prior, 43),
    classifyEvidenceOnce(llm, identity, prior, 44),
  ]);
  let usage = runs.reduce(
    (acc, r) => addKimiUsage(acc, r.usage),
    null as KimiTokenUsage | null
  );
  let samples = runs
    .map((r) => r.sample)
    .filter((e): e is CavataleEvidenceParsed => e != null);

  // Retry failed slots once so majority is not a 1-sample lottery.
  if (samples.length < 2) {
    const retries = await Promise.all(
      [45, 46, 47]
        .slice(0, 3 - samples.length)
        .map((seed) => classifyEvidenceOnce(llm, identity, prior, seed))
    );
    usage = retries.reduce((acc, r) => addKimiUsage(acc, r.usage), usage);
    samples = [
      ...samples,
      ...retries
        .map((r) => r.sample)
        .filter((e): e is CavataleEvidenceParsed => e != null),
    ];
  }

  return { evidence: mergeEvidenceSamples(samples, prior), usage };
}

async function callStoryLlm(
  llm: { provider: "gemini" | "kimi"; apiKey: string; model: string },
  userContent: string,
  locale: "es" | "en",
  marketBlock: string,
  opts?: { temperature?: number; maxTokens?: number }
): Promise<
  | { ok: true; content: string; usage: KimiTokenUsage | null }
  | { ok: false; status: number; error: string; detail?: string; usage: KimiTokenUsage | null }
> {
  const system =
    SYSTEM + marketBlock + (locale === "en" ? LANG_EN : LANG_ES);

  if (llm.provider === "gemini") {
    try {
      const out = await geminiGenerateJson({
        apiKey: llm.apiKey,
        model: llm.model,
        system,
        userText: userContent,
        maxTokens: opts?.maxTokens ?? 8192,
        // Low temperature: storytelling must stay factual, not creative fiction.
        temperature: opts?.temperature ?? 0.25,
        responseSchema: RESEARCH_WINE_RESPONSE_SCHEMA,
      });
      return { ok: true, content: out.content, usage: out.usage };
    } catch (e) {
      const usage =
        e && typeof e === "object" && "usage" in e
          ? ((e as { usage?: KimiTokenUsage | null }).usage ?? null)
          : null;
      const message =
        e instanceof Error
          ? e.message
          : "No se pudo contactar a la IA. Revisa la conexión e intenta de nuevo.";
      return {
        ok: false,
        status: isLlmCapacityError(message) ? 503 : 502,
        error: message,
        usage,
      };
    }
  }

  let kimiRes: Response;
  try {
    kimiRes = await fetch(`${KIMI_BASE}/chat/completions`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${llm.apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: llm.model || KIMI_MODEL,
        thinking: { type: "disabled" },
        // kimi-k2.6 only accepts 0.6 — ignore lower opts used for Gemini.
        temperature: KIMI_API_TEMPERATURE,
        response_format: { type: "json_object" },
        max_tokens: opts?.maxTokens ?? 2048,
        messages: [
          { role: "system", content: system },
          { role: "user", content: userContent },
        ],
      }),
    });
  } catch {
    return {
      ok: false,
      status: 502,
      error: "No se pudo contactar a la IA. Revisa la conexión e intenta de nuevo.",
      usage: null,
    };
  }

  const rawText = await kimiRes.text();
  let payload: KimiChatResponse;
  try {
    payload = JSON.parse(rawText) as KimiChatResponse;
  } catch {
    return {
      ok: false,
      status: 502,
      error: "La respuesta no se pudo leer. Inténtalo otra vez.",
      detail: rawText.slice(0, 200),
      usage: null,
    };
  }

  const usage = parseKimiUsage(payload);

  if (!kimiRes.ok) {
    return {
      ok: false,
      status: 502,
      error: "No se pudo completar. Inténtalo en un momento.",
      detail: payload.error?.message,
      usage,
    };
  }

  const content = payload.choices?.[0]?.message?.content?.trim();
  if (!content) {
    return {
      ok: false,
      status: 502,
      error: "No hubo respuesta. Inténtalo otra vez.",
      usage,
    };
  }
  return { ok: true, content, usage };
}

/** One plain JSON question, for checking the story against its sources. */
async function askJson(
  llm: { provider: "gemini" | "kimi"; apiKey: string; model: string },
  system: string,
  userText: string
): Promise<{ content: string | null; usage: KimiTokenUsage | null }> {
  try {
    if (llm.provider === "gemini") {
      return await geminiGenerateJson({
        apiKey: llm.apiKey,
        model: llm.model,
        system,
        userText,
        maxTokens: 4096,
        temperature: 0,
        responseSchema: STORY_CHECK_SCHEMA,
      });
    }
    const res = await fetch(`${KIMI_BASE}/chat/completions`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${llm.apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: llm.model || KIMI_MODEL,
        thinking: { type: "disabled" },
        temperature: KIMI_API_TEMPERATURE,
        response_format: { type: "json_object" },
        max_tokens: 4096,
        messages: [
          { role: "system", content: system },
          { role: "user", content: userText },
        ],
      }),
    });
    const payload = (await res.json()) as KimiChatResponse;
    const content = res.ok ? payload.choices?.[0]?.message?.content?.trim() : null;
    return { content: content || null, usage: parseKimiUsage(payload) };
  } catch {
    return { content: null, usage: null };
  }
}

type KimiStory = Omit<KimiResearch, "kimiCheckedAt">;

type OfficialScore = {
  rating: number | null;
  parts: CavataleRatingParts | null;
  evidence: CavataleRatingEvidence | null;
  vivino: number | null;
};

/** The score everyone sees for this wine: the saved one, or this one once saved. */
async function shareScore(
  library: OpenLibrary | null,
  saved: LibraryScore | null,
  next: Omit<OfficialScore, "vivino"> & { consensus: WineConsensusResult }
): Promise<OfficialScore> {
  if (saved) return saved;
  const { rating, parts, evidence, consensus } = next;
  const own = { rating, parts, evidence, vivino: consensus.vivino };
  // A failed search says nothing about the wine, so it is not worth keeping.
  const answered = consensus.score != null || consensus.matchKind != null;
  if (!library || !answered || rating == null || !parts || !evidence) return own;
  return library.save("score", {
    rating,
    parts,
    evidence,
    vivino: consensus.vivino,
    wineSearcher100: consensus.wineSearcher100,
    source: consensus.source,
    confidence: consensus.confidence,
    matchKind: consensus.matchKind,
  });
}

async function sharePrice(
  library: OpenLibrary | null,
  country: string,
  saved: boolean,
  found: WinePriceResearchResult
) {
  const { priceMxn, source, confidence, notes } = found;
  if (!library || saved || priceMxn == null) {
    return { priceMxn, source, confidence, notes };
  }
  return library.save("price", { priceMxn, source, confidence, notes }, country);
}

export async function POST(request: Request) {
  const guard = await guardKimiApi(request, { allowTryDemo: true });
  if (!guard.ok) return guard.response;

  const llm = resolvePrimaryLlm();
  if (!llm) {
    return NextResponse.json(
      { error: "Falta GEMINI_API_KEY o KIMI_API_KEY en el servidor." },
      { status: 503 }
    );
  }
  const kimiKeyForPrice = process.env.KIMI_API_KEY?.trim() || null;

  let body: Body;
  try {
    body = (await request.json()) as Body;
  } catch {
    return NextResponse.json({ error: "JSON inválido." }, { status: 400 });
  }

  const name = body.name?.trim();
  if (!name) {
    return NextResponse.json({ error: "Falta el nombre del vino." }, { status: 400 });
  }

  const correctionRaw = body.userCorrection ?? body.feedback ?? null;
  let correctionNote: string | null = null;
  if (correctionRaw != null && String(correctionRaw).trim()) {
    const checked = normalizeUserCorrectionNote(String(correctionRaw));
    if (!checked.ok) {
      return NextResponse.json({ error: checked.error }, { status: 400 });
    }
    correctionNote = checked.note;
  }

  const mode = resolveMode(body.mode);
  const refreshMode =
    body.refreshMode === "market" ? "market" : ("full" as const);
  const locale = resolveLocale(body.locale);
  const market = resolveMarketGeoFromRequest(
    request,
    body.countryCode ?? body.marketCountry ?? null
  );

  // Shared record for this wine. Anonymous visitors read it but never write it.
  const library = await openLibrary(body, {
    canWrite: guard.userId != null || process.env.NODE_ENV === "development",
  });
  const priceVariant = market.countryCode;
  const storyVariant = [locale, market.countryCode, mode].join(":");
  const savedScore = library?.fresh("score")?.data ?? null;
  const savedPrice = library?.fresh("price", priceVariant) ?? null;
  // An owner's correction makes the story personal; score and price stay shared.
  // Stories saved before sources existed are written again.
  const sharedStory = library?.fresh("story", storyVariant)?.data ?? null;
  const savedStory = !correctionNote && sharedStory?.kimiSources?.length ? sharedStory : null;

  const ownIdentity = wineIdentityForResearch({
    name,
    winery: body.winery ?? "",
    country: body.country ?? "",
    region: body.region ?? "",
    type: body.type ?? "",
    grape: body.grape ?? "",
    aging: body.aging ?? "",
    vintage: body.vintage ?? null,
    vivino: body.vivino ?? null,
    cavataleRating: body.cavataleRating ?? null,
    price: body.price ?? null,
  });
  // With the Library, one owner's saved values must not move everyone's answer:
  // the only prior is the Library's own last score.
  const identity = library
    ? wineIdentityForResearch({
        ...library.wine,
        vivino: null,
        cavataleRating: null,
        price: null,
      })
    : ownIdentity;
  const lastScore = library?.last("score")?.data ?? null;
  const existingRating = library
    ? (lastScore?.rating ?? null)
    : body.cavataleRating != null && Number.isFinite(body.cavataleRating)
      ? body.cavataleRating
      : null;
  const priorMarket = library
    ? (lastScore?.parts.market ?? null)
    : body.kimiVivino != null && Number.isFinite(body.kimiVivino)
      ? body.kimiVivino
      : body.vivino != null && Number.isFinite(body.vivino)
        ? body.vivino
        : null;
  const correctionBlock = correctionNote
    ? buildUserCorrectionPromptBlock(correctionNote)
    : "";
  const userPrompt = buildUserPrompt(identity, mode) + correctionBlock;

  const wineForPrice = library?.wine ?? {
    name,
    winery: body.winery ?? "",
    country: body.country ?? "",
    region: body.region ?? "",
    type: body.type ?? "",
    grape: body.grape ?? "",
    aging: body.aging ?? "",
    vintage: body.vintage ?? null,
  };

  const marketBlock = buildMarketPairingsBlock(market);
  const userId = guard.userId;
  const storyModel = llm.model;
  const priceModel = process.env.KIMI_MODEL?.trim() || "kimi-k2.6";
  const priorEvidence = library
    ? (lastScore?.evidence ?? null)
    : (parseCavataleRatingEvidenceEnumsOnly(
        body.priorEvidence ?? body.cavataleEvidence
      ) ?? null);

  const lookUpPrice = async (): Promise<WinePriceResearchResult> => {
    if (savedPrice) {
      return {
        ...savedPrice.data,
        priceLocal: null,
        currency: null,
        usage: null,
        error: null,
      };
    }
    if (!kimiKeyForPrice) {
      return {
        priceMxn: null,
        priceLocal: null,
        currency: null,
        source: null,
        confidence: null,
        usage: null,
        error: "Sin KIMI_API_KEY para precio",
        notes: null,
      };
    }
    return researchWineRetailPrice({
      apiKey: kimiKeyForPrice,
      wine: wineForPrice,
      market,
    });
  };
  const lookUpEvidence = async () =>
    savedScore
      ? { evidence: savedScore.evidence, usage: null }
      : classifyEvidenceStable(llm, identity, priorEvidence);
  const lookUpConsensus = async (): Promise<WineConsensusResult> => {
    if (savedScore) {
      return {
        score: savedScore.parts.market ?? null,
        vivino: savedScore.vivino,
        wineSearcher100: savedScore.wineSearcher100,
        source: savedScore.source,
        confidence: savedScore.confidence,
        matchKind: savedScore.matchKind,
        notes: null,
        usage: null,
        error: null,
      };
    }
    if (!kimiKeyForPrice) {
      return {
        score: null,
        vivino: null,
        wineSearcher100: null,
        source: null,
        confidence: null,
        matchKind: null,
        notes: null,
        usage: null,
        error: "Sin KIMI_API_KEY para consenso",
      };
    }
    return researchWineMarketConsensus({
      apiKey: kimiKeyForPrice,
      wine: wineForPrice,
      priorScore: priorMarket,
    });
  };
  /** Which parts came from the shared record, for tests and debugging. */
  const libraryInfo = library
    ? {
        library: {
          score: savedScore != null,
          price: savedPrice != null,
          story: savedStory != null,
        },
      }
    : {};

  // ——— Market-only refresh: no story rewrite (batch-friendly) ———
  if (refreshMode === "market") {
    const [priceLookup, evidencePass, consensusLookup] = await Promise.all([
      lookUpPrice(),
      lookUpEvidence(),
      lookUpConsensus(),
    ]);

    await recordKimiUsage({
      userId,
      route: `${USAGE_ROUTE}-evidence`,
      model: storyModel,
      usage: evidencePass.usage,
    });
    await recordKimiUsage({
      userId,
      route: `${USAGE_ROUTE}-price`,
      model: priceModel,
      usage: priceLookup.usage,
    });
    await recordKimiUsage({
      userId,
      route: `${USAGE_ROUTE}-consensus`,
      model: priceModel,
      usage: consensusLookup.usage,
    });

    let ratingEvidence = evidencePass.evidence;
    let evidenceDelta = 99;
    if (ratingEvidence) {
      // Distance vs prior BEFORE identity anchors (anchors fire every run).
      if (priorEvidence) {
        evidenceDelta = evidenceAxisDistance(priorEvidence, ratingEvidence);
      }
      const anchoredResult = applyIdentityEvidenceAnchors(
        {
          name: body.name,
          winery: body.winery,
          region: body.region,
        },
        ratingEvidence
      );
      ratingEvidence = anchoredResult.evidence;
    }
    const partsFromEvidence = ratingEvidence
      ? computePartsFromEvidence(ratingEvidence, {
          aging: body.aging ?? null,
        })
      : null;
    // Hybrid market only from exact consensus — never revive body.vivino.
    const marketScore = consensusLookup.score;
    const officialParts = attachMarketConsensus(partsFromEvidence, marketScore);
    const official = await shareScore(library, savedScore, {
      parts: officialParts,
      rating: resolveOfficialCavataleRating({
        existing: existingRating,
        parts: officialParts,
        evidenceDelta,
        maxStep: 0.3,
      }),
      evidence: ratingEvidence,
      consensus: consensusLookup,
    });
    const shownPrice = await sharePrice(library, priceVariant, savedPrice != null, priceLookup);
    const kimiPrice = shownPrice.priceMxn;
    const kimiVivino =
      official.vivino ??
      official.parts?.market ??
      (library ? null : body.kimiVivino) ??
      null;
    const checkedAt = savedPrice?.checkedAt ?? new Date().toISOString();

    return NextResponse.json({
      research: {
        cavataleRating: official.rating,
        cavataleParts: official.parts,
        cavataleEvidence: official.evidence,
        kimiVivino,
        kimiPrice,
        kimiPriceCurrency: kimiPrice != null ? "MXN" : null,
        kimiPriceSource:
          kimiPrice != null ? shownPrice.source ?? "research" : null,
        kimiPriceConfidence:
          kimiPrice != null ? shownPrice.confidence ?? null : null,
        kimiPriceNotes: kimiPrice != null ? shownPrice.notes ?? null : null,
        kimiSummary: null,
        kimiCuriosity: null,
        kimiTalkHook: null,
        kimiPairings: null,
        kimiPairingNote: null,
        kimiCheckedAt: checkedAt,
        kimiConfidence: consensusLookup.confidence,
      },
      refreshMode: "market",
      ...libraryInfo,
      thinStory: false,
      ratingLocked: false,
      provider: llm.provider,
      market: {
        countryCode: market.countryCode,
        marketLabel: market.marketLabel,
      },
      consensus: {
        score: consensusLookup.score,
        vivino: consensusLookup.vivino,
        wineSearcher100: consensusLookup.wineSearcher100,
        source: consensusLookup.source,
        confidence: consensusLookup.confidence,
        matchKind: consensusLookup.matchKind,
      },
      ...(priceLookup.priceMxn == null && priceLookup.error
        ? { priceLookupError: priceLookup.error }
        : {}),
      ...(consensusLookup.score == null && consensusLookup.error
        ? { consensusLookupError: consensusLookup.error }
        : {}),
    });
  }

  // The story is written from pages about this winery, never from memory.
  const sourcesReady = savedStory
    ? Promise.resolve([])
    : gatherStorySources({ apiKey: kimiKeyForPrice, wine: wineForPrice });
  const [first, priceLookup, evidencePass, consensusLookup] = await Promise.all([
    savedStory
      ? ({ ok: true, content: "", usage: null } as const)
      : sourcesReady.then((pages) =>
          pages
            ? callStoryLlm(llm, userPrompt + buildSourcesPrompt(pages), locale, marketBlock)
            : ({ ok: false, status: 503, error: "busy", usage: null } as const)
        ),
    lookUpPrice(),
    lookUpEvidence(),
    lookUpConsensus(),
  ]);

  const foundPages = await sourcesReady;
  const pages = foundPages ?? [];
  const storyPrompt = userPrompt + buildSourcesPrompt(pages);

  /** Keep provider spend separate so the usage hint can split Kimi vs Gemini. */
  let primaryStoryUsage: KimiTokenUsage | null = first.usage;
  let fallbackStoryUsage: KimiTokenUsage | null = null;
  let evidenceUsage: KimiTokenUsage | null = evidencePass.usage;
  const priceUsage = priceLookup.usage;
  const consensusUsage = consensusLookup.usage;

  async function flushUsageMeters() {
    await recordKimiUsage({
      userId,
      route: USAGE_ROUTE,
      model: storyModel,
      usage: primaryStoryUsage,
    });
    if (fallbackStoryUsage) {
      await recordKimiUsage({
        userId,
        route: USAGE_ROUTE,
        model: priceModel,
        usage: fallbackStoryUsage,
      });
    }
    await recordKimiUsage({
      userId,
      route: `${USAGE_ROUTE}-evidence`,
      model: storyModel,
      usage: evidenceUsage,
    });
    await recordKimiUsage({
      userId,
      route: `${USAGE_ROUTE}-price`,
      model: priceModel,
      usage: priceUsage,
    });
    await recordKimiUsage({
      userId,
      route: `${USAGE_ROUTE}-consensus`,
      model: priceModel,
      usage: consensusUsage,
    });
  }

  if (priceLookup.priceMxn == null) {
    console.warn("[research-wine] price lookup empty", {
      wine: name,
      market: market.countryCode,
      error: priceLookup.error,
      notes: priceLookup.notes,
    });
  }
  if (consensusLookup.score == null) {
    console.warn("[research-wine] market consensus empty", {
      wine: name,
      error: consensusLookup.error,
      notes: consensusLookup.notes,
    });
  }

  // Gemini capacity spikes should not kill Contar historia — fall back to Kimi.
  let storyCall: Awaited<ReturnType<typeof callStoryLlm>> = first;
  if (!storyCall.ok && foundPages && llm.provider === "gemini") {
    const kimi = resolveKimiFallback();
    if (kimi) {
      console.warn("[research-wine] story Gemini failed; trying Kimi", {
        wine: name,
        error: storyCall.error,
      });
      const kimiOut = await callStoryLlm(kimi, storyPrompt, locale, marketBlock);
      fallbackStoryUsage = addKimiUsage(fallbackStoryUsage, kimiOut.usage);
      if (kimiOut.ok) {
        storyCall = kimiOut;
      } else {
        storyCall = {
          ok: false,
          status: kimiOut.status,
          error: kimiOut.error,
          detail: kimiOut.detail ?? storyCall.error,
          usage: kimiOut.usage,
        };
      }
    }
  }

  // A failed search or check is not "no sources": ask to try again instead.
  const storyBusy = async () => {
    await flushUsageMeters();
    return NextResponse.json(
      {
        error:
          locale === "en"
            ? "The story can't be told right now. Try again in a moment."
            : "No se pudo contar la historia ahora. Reintenta en un momento.",
      },
      { status: 503 }
    );
  };
  if (!foundPages) return storyBusy();

  if (!storyCall.ok) {
    await flushUsageMeters();
    const busy = isLlmCapacityError(storyCall.error);
    return NextResponse.json(
      {
        error: busy
          ? locale === "en"
            ? "The story can't be told right now. Try again in a moment."
            : "No se pudo contar la historia ahora. Reintenta en un momento."
          : storyCall.error,
        detail: storyCall.detail,
      },
      { status: busy ? 503 : storyCall.status }
    );
  }

  const storyWinery = body.winery ?? "";

  let finalized: ReturnType<typeof finalizeResearch> | null = null;
  let storyContent = storyCall.content;
  try {
    finalized = savedStory
      ? {
          research: savedStory,
          thinStory: false,
          ratingParts: null,
          ratingEvidence: null,
        }
      : finalizeResearch(storyContent, { winery: storyWinery });
  } catch (firstParseError) {
    // Gemini Flash sometimes emits invalid JSON; one constrained retry, then Kimi.
    const retryPrompt =
      storyPrompt +
      `\n\nIMPORTANTE: Tu JSON anterior era inválido. Responde SOLO con un único objeto JSON válido. En summary/curiosity/talkHook NO uses comillas dobles internas ni saltos de línea; usa frases cortas. No inventes personas ni parentescos.`;

    let lastDetail = storyContent;
    if (llm.provider === "gemini") {
      const recovered = await callStoryLlm(llm, retryPrompt, locale, marketBlock, {
        temperature: 0.15,
        maxTokens: 8192,
      });
      primaryStoryUsage = addKimiUsage(primaryStoryUsage, recovered.usage);
      if (recovered.ok) {
        lastDetail = recovered.content;
        try {
          finalized = finalizeResearch(recovered.content, {
            winery: storyWinery,
          });
          storyContent = recovered.content;
        } catch {
          /* fall through to Kimi */
        }
      }
    }

    if (!finalized) {
      const kimi = resolveKimiFallback();
      if (kimi && llm.provider === "gemini") {
        const kimiOut = await callStoryLlm(kimi, retryPrompt, locale, marketBlock);
        fallbackStoryUsage = addKimiUsage(fallbackStoryUsage, kimiOut.usage);
        if (kimiOut.ok) {
          lastDetail = kimiOut.content;
          try {
            finalized = finalizeResearch(kimiOut.content, {
              winery: storyWinery,
            });
            storyContent = kimiOut.content;
          } catch (e) {
            await flushUsageMeters();
            return NextResponse.json(
              {
                error:
                  e instanceof Error
                    ? e.message
                    : "No se pudo interpretar la historia. Reintenta.",
                detail: kimiOut.content.slice(0, 400),
              },
              { status: 502 }
            );
          }
        }
      }
    }

    if (!finalized) {
      await flushUsageMeters();
      return NextResponse.json(
        {
          error:
            firstParseError instanceof Error
              ? firstParseError.message
              : "No se pudo interpretar la historia. Reintenta.",
          detail: lastDetail.slice(0, 400),
        },
        { status: 502 }
      );
    }
  }

  // Evidence from dedicated cold classify only (×3 + majority + sanitize once).
  // Never score from story-pass ratingEvidence — narrative variance must not swing the score.
  let ratingEvidence = evidencePass.evidence;
  if (!ratingEvidence && !savedScore) {
    const retry = await classifyEvidenceStable(llm, identity, priorEvidence);
    evidenceUsage = addKimiUsage(evidenceUsage, retry.usage);
    ratingEvidence = retry.evidence;
  }
  let evidenceDelta = 99;
  if (ratingEvidence) {
    if (priorEvidence) {
      evidenceDelta = evidenceAxisDistance(priorEvidence, ratingEvidence);
    }
    const anchoredResult = applyIdentityEvidenceAnchors(
      {
        name: body.name,
        winery: body.winery,
        region: body.region,
      },
      ratingEvidence
    );
    ratingEvidence = anchoredResult.evidence;
  }
  const partsFromEvidence = ratingEvidence
    ? computePartsFromEvidence(ratingEvidence, {
        aging: body.aging ?? null,
      })
    : null;
  const evidenceParts = partsFromEvidence ?? finalized.ratingParts;
  // Hybrid market only from exact consensus lookup — no body/story vivino fallback.
  const marketScore = consensusLookup.score;
  const officialParts = attachMarketConsensus(evidenceParts, marketScore);
  const official = await shareScore(library, savedScore, {
    parts: officialParts,
    rating: resolveOfficialCavataleRating({
      existing: existingRating,
      parts: officialParts,
      evidenceDelta,
      maxStep: 0.3,
    }),
    evidence: ratingEvidence,
    consensus: consensusLookup,
  });

  // Only the geo web-search price. A story guess is not a retail price.
  const shownPrice = await sharePrice(library, priceVariant, savedPrice != null, priceLookup);
  const kimiPrice = shownPrice.priceMxn;

  let story = finalized.research;
  let thinStory = finalized.thinStory;
  if (!savedStory) {
    const check = (draft: KimiStory) =>
      keepSupported({
        story: draft,
        wine: wineForPrice,
        pages,
        ask: async (system, user) => {
          const out = await askJson(llm, system, user);
          primaryStoryUsage = addKimiUsage(primaryStoryUsage, out.usage);
          const kimi = out.content || llm.provider === "kimi" ? null : resolveKimiFallback();
          if (!kimi) return out.content;
          const second = await askJson(kimi, system, user);
          fallbackStoryUsage = addKimiUsage(fallbackStoryUsage, second.usage);
          return second.content;
        },
      });
    let checked = pages.length > 0 ? await check(story) : null;
    // Too little survived: one plainer rewrite, and the fuller of the two stays.
    if (pages.length > 0 && storyWeight(checked, locale) < 4) {
      const plainer = storyPrompt + rewritePrompt(story, checked);
      let again = await callStoryLlm(llm, plainer, locale, marketBlock);
      primaryStoryUsage = addKimiUsage(primaryStoryUsage, again.usage);
      const kimi = again.ok || llm.provider === "kimi" ? null : resolveKimiFallback();
      if (kimi) {
        again = await callStoryLlm(kimi, plainer, locale, marketBlock);
        fallbackStoryUsage = addKimiUsage(fallbackStoryUsage, again.usage);
      }
      try {
        if (again.ok) {
          const draft = finalizeResearch(again.content, { winery: storyWinery }).research;
          const second = await check(draft);
          if (!checked || storyWeight(second, locale) > storyWeight(checked, locale)) checked = second;
        }
      } catch {
        /* unreadable rewrite: the first version stands */
      }
    }
    if (pages.length > 0 && (!checked || isUnreadable(checked, locale))) return storyBusy();
    // No sources, or nothing in the story survived the check: say so.
    const sourced = Boolean(checked?.kimiSummary);
    story = {
      ...story,
      ...(sourced ? checked : noSourcesStory(locale)),
      kimiSources: sourced ? pages.map(({ title, url }) => ({ title, url })) : null,
      kimiConfidence: sourced ? story.kimiConfidence : "uncertain",
    };
    thinStory = assessKimiStoryQuality(story).thin;
  }
  if (library && !savedStory && !correctionNote && !thinStory && story.kimiSources) {
    story = await library.save("story", story, storyVariant);
  }
  const kimiVivino =
    official.vivino ?? official.parts?.market ?? story.kimiVivino ?? null;

  await flushUsageMeters();

  const research = {
    ...story,
    cavataleRating: official.rating,
    cavataleParts: official.parts,
    cavataleEvidence: official.evidence,
    kimiVivino,
    kimiPrice,
    kimiPriceCurrency: kimiPrice != null ? "MXN" : null,
    kimiPriceSource:
      kimiPrice != null ? shownPrice.source ?? "research" : null,
    kimiPriceConfidence:
      kimiPrice != null ? shownPrice.confidence ?? null : null,
    kimiPriceNotes: kimiPrice != null ? shownPrice.notes ?? null : null,
    // The date shown next to the price: when it was really looked up.
    kimiCheckedAt: savedPrice?.checkedAt ?? new Date().toISOString(),
  };
  return NextResponse.json({
    research,
    ...libraryInfo,
    thinStory,
    ratingLocked: false,
    provider: llm.provider,
    market: {
      countryCode: market.countryCode,
      marketLabel: market.marketLabel,
    },
    consensus: {
      score: consensusLookup.score,
      vivino: consensusLookup.vivino,
      wineSearcher100: consensusLookup.wineSearcher100,
      source: consensusLookup.source,
      confidence: consensusLookup.confidence,
      matchKind: consensusLookup.matchKind,
    },
    ...(priceLookup.priceMxn == null && priceLookup.error
      ? { priceLookupError: priceLookup.error }
      : {}),
    ...(consensusLookup.score == null && consensusLookup.error
      ? { consensusLookupError: consensusLookup.error }
      : {}),
  });
}
