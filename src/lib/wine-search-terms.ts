/** Search terms shared by the price and market consensus lookups. */

const GENERIC_WINERY_WORDS = new Set([
  "bodega",
  "bodegas",
  "vinedo",
  "vinedos",
  "vinicola",
  "winery",
  "wines",
  "vineyard",
  "vineyards",
  "cantina",
  "cantine",
  "azienda",
  "agricola",
  "domaine",
  "chateau",
  "y",
  "e",
  "de",
  "del",
  "la",
  "el",
  "sa",
  "sl",
]);

/** Lowercase words without accents or punctuation. */
export function words(value: string): string[] {
  return value
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim()
    .split(" ")
    .filter(Boolean);
}

/** True when every word of `part` already appears in `text`. */
export function mentions(text: string, part: string): boolean {
  const have = new Set(words(text));
  const need = words(part);
  return need.length > 0 && need.every((w) => have.has(w));
}

/** Winery words that identify it: "Bodegas y Viñedos San Román" → san, roman. */
export function wineryCore(winery?: string | null): string[] {
  return words(winery ?? "").filter((w) => !GENERIC_WINERY_WORDS.has(w));
}

/**
 * Wine name plus winery, unless the name already carries the winery.
 * A short name alone ("Prima") matches other wines ("Ópera Prima").
 */
export function wineWithWinery(name: string, winery?: string | null): string {
  const n = name.trim();
  const w = winery?.trim() ?? "";
  if (!w) return n;
  const core = wineryCore(w);
  if (core.length === 0 || mentions(n, core.join(" "))) return n;
  return `${n} ${w}`;
}
