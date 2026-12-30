/**
 * Decides when two bottles are the same wine in the Cavatale Library.
 *
 * Every label fact is part of the identity: winery, name, vintage, type,
 * grapes, country, region and aging. One difference makes it another wine, and
 * a missing fact is never guessed: that bottle is looked up on its own.
 * A repeated lookup costs cents; another wine's story or price costs trust.
 */

import { normalizeCountry } from "@/lib/wine-countries";
import { words, wineryCore } from "@/lib/wine-search-terms";

export type LibraryWine = {
  name: string;
  winery: string;
  country: string;
  region: string;
  type: string;
  grape: string;
  aging: string;
  vintage: number | null;
};

/** Legal designations printed on some labels and left out by many people. */
const DESIGNATIONS = new Set([
  "do",
  "doc",
  "doca",
  "docg",
  "igt",
  "igp",
  "aoc",
  "aop",
  "ac",
  "ava",
]);

const TIER = /\b(gran reserva|reserva|riserva|crianza|roble|joven)\b/;
const TIER_ALL = new RegExp(TIER.source, "g");

function tierIn(text: string): string | null {
  const tier = TIER.exec(text)?.[1];
  if (!tier) return null;
  return tier === "riserva" ? "reserva" : tier.replace(" ", "-");
}

/**
 * "Crianza · 14 meses" → crianza, 14m. "14 meses de crianza" only describes
 * time → 14m. Anything else is kept as written, so it still tells wines apart.
 */
function parseAging(aging: string): { tier: string | null; detail: string } {
  const text = words(aging).join(" ");
  const tier = new RegExp(`^${TIER.source}`).test(text) ? tierIn(text) : null;
  const time = /\b(\d+) (mes|meses|months?|ano|anos|years?)\b/.exec(text);
  if (time) {
    const n = Number(time[1]) * (/^(ano|year)/.test(time[2]) ? 12 : 1);
    return { tier, detail: `${n}m` };
  }
  const rest = tier ? text.replace(TIER, "").trim() : text;
  return { tier, detail: rest.split(" ").filter(Boolean).join("-") };
}

const GRAPE_SYNONYMS: Record<string, string> = {
  "tinta de toro": "tempranillo",
  "tinta del pais": "tempranillo",
  "tinto fino": "tempranillo",
  "tinto del pais": "tempranillo",
  cencibel: "tempranillo",
  "ull de llebre": "tempranillo",
  grenache: "garnacha",
  "garnacha tinta": "garnacha",
  shiraz: "syrah",
  mourvedre: "monastrell",
  "pinot grigio": "pinot gris",
};

/** All grapes, in one spelling and any order. A blend is not its main grape. */
function grapeSet(value: string): string {
  const list = value
    .split(/[,;/+&·]|\d+\s*%|\s(?:y|and|e|con|with)\s/i)
    .map((part) =>
      words(part)
        .filter((w) => !/^\d+$/.test(w))
        .join(" ")
    )
    .filter(Boolean)
    .map((g) => (GRAPE_SYNONYMS[g] ?? g).replace(/ /g, "-"));
  return [...new Set(list)].sort().join("+");
}

const plain = (value: string) =>
  words(value)
    .filter((w) => !DESIGNATIONS.has(w))
    .join("-");

/** Only still wines always have a vintage; the rest may be sold without one. */
const NEEDS_VINTAGE = new Set(["tinto", "blanco", "rosado"]);

/** Stable id for a wine and vintage, or null when it cannot be identified safely. */
export function libraryKey(wine: LibraryWine): string | null {
  const winery = wineryCore(wine.winery);
  const fullName = words(wine.name);
  const type = words(wine.type).join("-");
  const grapes = grapeSet(wine.grape);
  const country = words(normalizeCountry(wine.country) ?? "").join("-");
  const region = plain(wine.region);
  if (!winery.length || !fullName.length || !type || !grapes) return null;
  if (!country || country === "otro" || !region) return null;
  if (wine.vintage == null && NEEDS_VINTAGE.has(type)) return null;

  const nameText = fullName.join(" ");
  const nameTier = tierIn(nameText);
  const aging = parseAging(wine.aging);
  // The name says Reserva and the aging field says Crianza: one is wrong.
  if (nameTier && aging.tier && nameTier !== aging.tier) return null;

  const inWinery = new Set(winery);
  const carriesWinery = winery.every((w) => fullName.includes(w));
  const line = nameText
    .replace(TIER_ALL, " ")
    .split(" ")
    .filter(Boolean)
    .filter((w) => !DESIGNATIONS.has(w))
    .filter((w) => w !== String(wine.vintage ?? ""))
    .filter((w) => !(carriesWinery && inWinery.has(w)));

  return [
    winery.join("-"),
    line.join("-") || "_",
    wine.vintage ?? "nv",
    type,
    grapes,
    country,
    region,
    nameTier ?? aging.tier ?? "_",
    aging.detail || "_",
  ].join("|");
}

const PLAIN_TEXT = /^[\p{L}\p{M}\p{N}\s.,;:'’"“”«»&()%/°ºª·+-]+$/u;

/**
 * Text typed by one person reaches an answer that everyone will see, so
 * anything longer than a label field is left out of the shared lookup.
 */
export function labelText(value: unknown, maxWords = 8): string {
  if (typeof value !== "string") return "";
  const text = value.trim().replace(/\s+/g, " ");
  if (!text || text.length > 80 || !PLAIN_TEXT.test(text)) return "";
  return text.split(" ").length <= maxWords ? text : "";
}
