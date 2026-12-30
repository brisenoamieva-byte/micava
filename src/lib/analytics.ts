import { isSpiritType } from "@/lib/bottle-types";
import type { CellarLogEntry, CellarUnit, Wine } from "@/lib/types";
import { getEmptySlots } from "@/lib/wines";

export type NamedCount = {
  name: string;
  count: number;
  value: number;
  share: number;
};

export type BandCount = {
  label: string;
  count: number;
  share: number;
};

/** Wine you liked (≥4★) that is gone or nearly gone from the cellar. */
export type ReplenishItem = {
  name: string;
  winery: string;
  country: string;
  myRating: number;
  note: string | null;
  /** Bottles still in inventory matching name+winery. */
  inStock: number;
  lastOpenedAt: string;
};

export type CellarInsights = {
  bottles: number;
  value: number;
  avgPrice: number | null;
  /** Mean Cavatale rating (bottles with a Cavatale score only). */
  avgCavatale: number | null;
  /** @deprecated Prefer avgCavatale; kept as alias for callers. */
  avgVivino: number | null;
  countries: number;
  regions: number;
  /** Grid stats are null when no cellar units are known (nothing to measure against). */
  occupancy: number | null;
  emptySlots: number | null;
  totalSlots: number | null;
  /** Single-unit grid size, e.g. "12×6". Prefer `unitCount` + i18n for multi-unit. */
  occupancyLabel: string;
  unitCount: number;
  byCountry: NamedCount[];
  byType: NamedCount[];
  byRegion: NamedCount[];
  cavataleBands: BandCount[];
  /** @deprecated Prefer cavataleBands. */
  vivinoBands: BandCount[];
  priceBands: BandCount[];
  vintages: { year: number; count: number }[];
  topByCavatale: Wine[];
  /** @deprecated Prefer topByCavatale. */
  topByVivino: Wine[];
  topByPrice: Wine[];
  /** Highest Cavatale among wines only. */
  topByCavataleWine: Wine[];
  /** Highest Cavatale among spirits only. */
  topByCavataleSpirit: Wine[];
  /** Highest price among wines only. */
  topByPriceWine: Wine[];
  /** Highest price among spirits only. */
  topByPriceSpirit: Wine[];
  wineCount: number;
  spiritCount: number;
  toReplenish: ReplenishItem[];
};

function sum(nums: number[]) {
  return nums.reduce((a, b) => a + b, 0);
}

/**
 * Same label on the shelf: name, winery and vintage.
 * Each physical bottle stays its own row (counts, slots, purchase price).
 * Shared card fields (country, price, rating, story) follow the latest update.
 */
export function wineIdentityKey(
  w: Pick<Wine, "name" | "winery" | "vintage">
): string {
  return [w.name, w.winery, w.vintage ?? ""]
    .map((s) => String(s).trim().toLowerCase())
    .join("|");
}

function blankText(value: string | null | undefined): boolean {
  const trimmed = (value ?? "").trim();
  return !trimmed || trimmed === "Otro";
}

function stampOf(w: Wine, updatedAt?: string | null): number {
  let best = 0;
  for (const raw of [
    updatedAt,
    w.kimiCheckedAt,
    w.lastCheckedAt,
    w.kimiPriceCheckedAt,
  ]) {
    if (!raw) continue;
    const time = Date.parse(raw);
    if (!Number.isNaN(time) && time > best) best = time;
  }
  return best;
}

function completeness(w: Wine): number {
  let score = 0;
  if (!blankText(w.country)) score += 2;
  if (w.region.trim()) score += 1;
  if (w.type.trim()) score += 1;
  if (w.grape.trim()) score += 1;
  if (w.kimiSummary) score += 3;
  if (w.cavataleRating != null) score += 2;
  if (w.price != null) score += 2;
  if (w.labelImageUrl) score += 1;
  return score;
}

/** Keep this physical bottle's place and what you paid. Everything else comes from the latest copy. */
export function applyBottleProfile(target: Wine, source: Wine): Wine {
  return {
    ...source,
    id: target.id,
    cellarId: target.cellarId,
    slot: target.slot,
    col: target.col,
    row: target.row,
    purchasePrice: target.purchasePrice,
  };
}

const SHARED_PROFILE_KEYS = [
  "name",
  "winery",
  "country",
  "region",
  "type",
  "grape",
  "aging",
  "vintage",
  "vivino",
  "cavataleRating",
  "cavataleParts",
  "cavataleEvidence",
  "price",
  "priceCurrency",
  "externalRating",
  "ratingSource",
  "lastCheckedAt",
  "matchConfidence",
  "kimiVivino",
  "kimiPrice",
  "kimiPriceCurrency",
  "kimiPriceSource",
  "kimiPriceConfidence",
  "kimiPriceNotes",
  "kimiPriceCheckedAt",
  "kimiSummary",
  "kimiCuriosity",
  "kimiTalkHook",
  "kimiPairings",
  "kimiPairingNote",
  "kimiSources",
  "kimiCheckedAt",
  "kimiConfidence",
  "kimiUserNote",
  "labelImageUrl",
] as const satisfies readonly (keyof Wine)[];

function profilesMatch(a: Wine, b: Wine): boolean {
  const aligned = applyBottleProfile(a, b);
  return SHARED_PROFILE_KEYS.every(
    (key) => JSON.stringify(aligned[key]) === JSON.stringify(a[key])
  );
}

function preferText(incoming: string, previous: string, blank = false): string {
  if (blank ? blankText(incoming) : !incoming.trim()) return previous;
  return incoming;
}

function preferValue<T>(incoming: T | null | undefined, previous: T | null | undefined): T | null {
  return incoming != null ? incoming : previous ?? null;
}

/**
 * A new copy should not wipe a filled card with empty fields.
 * Values the new bottle actually has replace the previous ones.
 */
export function overlayBottleProfile(previous: Wine, incoming: Wine): Wine {
  return {
    ...incoming,
    winery: preferText(incoming.winery, previous.winery),
    country: preferText(incoming.country, previous.country, true),
    region: preferText(incoming.region, previous.region),
    type: preferText(incoming.type, previous.type),
    grape: preferText(incoming.grape, previous.grape),
    aging: preferText(incoming.aging, previous.aging),
    vintage: incoming.vintage ?? previous.vintage,
    vivino: preferValue(incoming.vivino, previous.vivino),
    cavataleRating: preferValue(incoming.cavataleRating, previous.cavataleRating),
    cavataleParts: incoming.cavataleParts ?? previous.cavataleParts,
    cavataleEvidence: incoming.cavataleEvidence ?? previous.cavataleEvidence,
    price: preferValue(incoming.price, previous.price),
    priceCurrency:
      incoming.price != null ? incoming.priceCurrency : previous.priceCurrency,
    externalRating: preferValue(incoming.externalRating, previous.externalRating),
    ratingSource: incoming.ratingSource ?? previous.ratingSource,
    lastCheckedAt: incoming.lastCheckedAt ?? previous.lastCheckedAt,
    matchConfidence: incoming.matchConfidence ?? previous.matchConfidence,
    kimiVivino: preferValue(incoming.kimiVivino, previous.kimiVivino),
    kimiPrice: preferValue(incoming.kimiPrice, previous.kimiPrice),
    kimiPriceCurrency:
      incoming.kimiPrice != null
        ? incoming.kimiPriceCurrency
        : previous.kimiPriceCurrency,
    kimiPriceSource: incoming.kimiPriceSource ?? previous.kimiPriceSource,
    kimiPriceConfidence:
      incoming.kimiPriceConfidence ?? previous.kimiPriceConfidence,
    kimiPriceNotes: incoming.kimiPriceNotes ?? previous.kimiPriceNotes,
    kimiPriceCheckedAt: incoming.kimiPriceCheckedAt ?? previous.kimiPriceCheckedAt,
    kimiSummary: incoming.kimiSummary ?? previous.kimiSummary,
    kimiCuriosity: incoming.kimiCuriosity ?? previous.kimiCuriosity,
    kimiTalkHook: incoming.kimiTalkHook ?? previous.kimiTalkHook,
    kimiPairings: incoming.kimiPairings ?? previous.kimiPairings,
    kimiPairingNote: incoming.kimiPairingNote ?? previous.kimiPairingNote,
    // Sources belong to their story: never credit one story with another's.
    kimiSources: incoming.kimiSummary ? incoming.kimiSources ?? null : previous.kimiSources ?? null,
    kimiCheckedAt: incoming.kimiCheckedAt ?? previous.kimiCheckedAt,
    kimiConfidence: incoming.kimiConfidence ?? previous.kimiConfidence,
    kimiUserNote: incoming.kimiUserNote ?? previous.kimiUserNote,
    labelImageUrl: incoming.labelImageUrl ?? previous.labelImageUrl,
    id: incoming.id,
    cellarId: incoming.cellarId,
    slot: incoming.slot,
    col: incoming.col,
    row: incoming.row,
    purchasePrice: incoming.purchasePrice,
  };
}

function pickCanonical(list: Wine[], updatedAtById?: Map<string, string | null>): Wine {
  return [...list].sort((a, b) => {
    const time =
      stampOf(b, updatedAtById?.get(b.id)) - stampOf(a, updatedAtById?.get(a.id));
    if (time !== 0) return time;
    return completeness(b) - completeness(a);
  })[0];
}

/**
 * Copies of the same bottle take the card of the most recently updated one.
 * Slot and purchase price stay on each physical bottle.
 */
/** Place a new copy beside its twins and give every copy the combined card. */
export function alignNewBottle(
  existing: Wine[],
  created: Wine
): { bottle: Wine; wines: Wine[] } {
  const key = wineIdentityKey(created);
  const siblings = existing.filter((wine) => wineIdentityKey(wine) === key);
  const bottle = siblings.length
    ? overlayBottleProfile(pickCanonical(siblings), created)
    : created;
  const wines = [
    bottle,
    ...existing.map((wine) =>
      wineIdentityKey(wine) === key ? applyBottleProfile(wine, bottle) : wine
    ),
  ];
  return { bottle, wines };
}

export function homologateCellar(
  wines: Wine[],
  updatedAtById?: Map<string, string | null>
): { wines: Wine[]; changed: Wine[] } {
  const groups = new Map<string, Wine[]>();
  for (const wine of wines) {
    const key = wineIdentityKey(wine);
    const list = groups.get(key) ?? [];
    list.push(wine);
    groups.set(key, list);
  }
  const canonical = new Map<string, Wine>();
  for (const [key, list] of groups) {
    if (list.length < 2) continue;
    canonical.set(key, pickCanonical(list, updatedAtById));
  }
  const changed: Wine[] = [];
  const next = wines.map((wine) => {
    const source = canonical.get(wineIdentityKey(wine));
    if (!source || source.id === wine.id) return wine;
    if (profilesMatch(wine, source)) return wine;
    const aligned = applyBottleProfile(wine, source);
    changed.push(aligned);
    return aligned;
  });
  return { wines: next, changed };
}

/** Match catalog lines for replenishment (name + winery, any vintage). */
function replenishKey(w: { name: string; winery: string }): string {
  return [w.name, w.winery]
    .map((s) => String(s).trim().toLowerCase())
    .join("|");
}

function preferBottle(a: Wine, b: Wine): Wine {
  const aC = a.cavataleRating ?? 0;
  const bC = b.cavataleRating ?? 0;
  if (aC !== bC) return aC > bC ? a : b;
  return (a.price ?? 0) >= (b.price ?? 0) ? a : b;
}

/** Official quality score for dashboard ranking (Cavatale only). */
export function qualityScore(
  w: Pick<Wine, "cavataleRating">
): number | null {
  return w.cavataleRating ?? null;
}

/** One representative bottle per SKU identity (name/winery/vintage/aging/grape). */
export function uniqueWinesByIdentity(wines: Wine[]): Wine[] {
  const map = new Map<string, Wine>();
  for (const w of wines) {
    const key = wineIdentityKey(w);
    const prev = map.get(key);
    map.set(key, prev ? preferBottle(prev, w) : w);
  }
  return [...map.values()];
}

function groupCount(
  items: Wine[],
  keyFn: (w: Wine) => string,
  valueOf: (w: Wine) => number = (w) => w.price ?? 0
): NamedCount[] {
  const map = new Map<string, { count: number; value: number }>();
  for (const w of items) {
    const key = keyFn(w) || "__none__";
    const cur = map.get(key) ?? { count: 0, value: 0 };
    cur.count += 1;
    cur.value += valueOf(w);
    map.set(key, cur);
  }
  const total = items.length || 1;
  return [...map.entries()]
    .map(([name, v]) => ({
      name,
      count: v.count,
      value: v.value,
      share: v.count / total,
    }))
    .sort((a, b) => b.count - a.count || b.value - a.value);
}

function buildReplenish(
  wines: Wine[],
  history: CellarLogEntry[]
): ReplenishItem[] {
  const stock = new Map<string, number>();
  for (const w of wines) {
    const key = replenishKey(w);
    stock.set(key, (stock.get(key) ?? 0) + 1);
  }

  const best = new Map<
    string,
    {
      name: string;
      winery: string;
      country: string;
      myRating: number;
      note: string | null;
      lastOpenedAt: string;
    }
  >();

  for (const e of history) {
    if (e.action !== "opened" || (e.myRating ?? 0) < 4) continue;
    const key = replenishKey(e.wine);
    const prev = best.get(key);
    if (
      !prev ||
      (e.myRating ?? 0) > prev.myRating ||
      ((e.myRating ?? 0) === prev.myRating && e.at > prev.lastOpenedAt)
    ) {
      best.set(key, {
        name: e.wine.name,
        winery: e.wine.winery,
        country: e.wine.country,
        myRating: e.myRating ?? 4,
        note: e.note,
        lastOpenedAt: e.at,
      });
    }
  }

  return [...best.entries()]
    .map(([key, meta]) => ({
      ...meta,
      inStock: stock.get(key) ?? 0,
    }))
    .filter((item) => item.inStock <= 1)
    .sort(
      (a, b) =>
        a.inStock - b.inStock ||
        b.myRating - a.myRating ||
        b.lastOpenedAt.localeCompare(a.lastOpenedAt)
    )
    .slice(0, 5);
}

export function buildInsights(
  wines: Wine[],
  cellars: CellarUnit[] = [],
  history: CellarLogEntry[] = [],
  money?: {
    display: "USD" | "MXN";
    toDisplay: (amount: number, currency: string | null | undefined) => number;
  }
): CellarInsights {
  const shownPrice = (w: Wine): number | null => {
    if (w.price == null) return null;
    return money ? money.toDisplay(w.price, w.priceCurrency) : w.price;
  };
  const withPrice = wines.filter((w) => shownPrice(w) != null);
  const withCavatale = wines.filter((w) => w.cavataleRating != null);
  const value = sum(withPrice.map((w) => shownPrice(w) ?? 0));
  const winesOnly = wines.filter((w) => !isSpiritType(w.type));
  const spiritsOnly = wines.filter((w) => isSpiritType(w.type));

  let emptySlots: number | null = null;
  let totalSlots: number | null = null;
  if (cellars.length > 0) {
    emptySlots = 0;
    totalSlots = 0;
    for (const unit of cellars) {
      totalSlots += unit.cols * unit.rows.length;
      emptySlots += getEmptySlots(wines, unit.cols, unit.rows, unit.id).length;
    }
  }
  const occupancy =
    totalSlots == null || emptySlots == null
      ? null
      : totalSlots
        ? (totalSlots - emptySlots) / totalSlots
        : 0;

  const occupancyLabel =
    cellars.length === 1
      ? `${cellars[0].cols}×${cellars[0].rows.length}`
      : "";

  // Classification bands: only bottles with a real Cavatale rating.
  const scoreDefs = [
    { label: "4.2+", test: (v: number) => v >= 4.2 },
    { label: "4.0–4.1", test: (v: number) => v >= 4.0 && v < 4.2 },
    { label: "3.7–3.9", test: (v: number) => v >= 3.7 && v < 4.0 },
    { label: "< 3.7", test: (v: number) => v < 3.7 },
  ];
  const cavataleBands: BandCount[] = scoreDefs.map((b) => {
    const count = withCavatale.filter((w) =>
      b.test(w.cavataleRating ?? 0)
    ).length;
    return {
      label: b.label,
      count,
      share: withCavatale.length ? count / withCavatale.length : 0,
    };
  });

  const priceDefs =
    money?.display === "USD"
      ? [
          { label: "priceUsdUpTo25", test: (p: number) => p <= 25 },
          { label: "priceUsd26to40", test: (p: number) => p > 25 && p <= 40 },
          { label: "priceUsd41to70", test: (p: number) => p > 40 && p <= 70 },
          { label: "priceUsdOver70", test: (p: number) => p > 70 },
        ]
      : [
          { label: "priceUpTo400", test: (p: number) => p <= 400 },
          { label: "price401to600", test: (p: number) => p > 400 && p <= 600 },
          { label: "price601to900", test: (p: number) => p > 600 && p <= 900 },
          { label: "priceOver900", test: (p: number) => p > 900 },
        ];
  const priceBands: BandCount[] = priceDefs.map((b) => {
    const count = withPrice.filter((w) => b.test(shownPrice(w) ?? 0)).length;
    return {
      label: b.label,
      count,
      share: withPrice.length ? count / withPrice.length : 0,
    };
  });

  const yearMap = new Map<number, number>();
  for (const w of wines) {
    if (w.vintage == null) continue;
    yearMap.set(w.vintage, (yearMap.get(w.vintage) ?? 0) + 1);
  }
  const vintages = [...yearMap.entries()]
    .map(([year, count]) => ({ year, count }))
    .sort((a, b) => a.year - b.year);

  function topCavatale(pool: Wine[]): Wine[] {
    return uniqueWinesByIdentity(pool.filter((w) => qualityScore(w) != null))
      .sort(
        (a, b) =>
          (qualityScore(b) ?? 0) - (qualityScore(a) ?? 0) ||
          (shownPrice(b) ?? 0) - (shownPrice(a) ?? 0)
      )
      .slice(0, 5);
  }

  function topPrice(pool: Wine[]): Wine[] {
    return uniqueWinesByIdentity(pool.filter((w) => shownPrice(w) != null))
      .sort((a, b) => (shownPrice(b) ?? 0) - (shownPrice(a) ?? 0))
      .slice(0, 5);
  }

  const topByCavataleWine = topCavatale(winesOnly);
  const topByCavataleSpirit = topCavatale(spiritsOnly);
  const topByPriceWine = topPrice(winesOnly);
  const topByPriceSpirit = topPrice(spiritsOnly);
  // Legacy combined lists stay wine-first when both exist (UI uses split fields).
  const topByCavatale =
    topByCavataleWine.length > 0 ? topByCavataleWine : topByCavataleSpirit;
  const topByPrice =
    topByPriceWine.length > 0 ? topByPriceWine : topByPriceSpirit;

  // Only real Cavatale scores — never blend Vivino into “Media Cavatale”.
  const avgCavatale =
    withCavatale.length > 0
      ? sum(withCavatale.map((w) => w.cavataleRating ?? 0)) /
        withCavatale.length
      : null;

  return {
    bottles: wines.length,
    value,
    avgPrice: withPrice.length ? value / withPrice.length : null,
    avgCavatale,
    avgVivino: avgCavatale,
    countries: new Set(wines.map((w) => w.country).filter(Boolean)).size,
    regions: new Set(wines.map((w) => w.region).filter(Boolean)).size,
    occupancy,
    emptySlots,
    totalSlots,
    occupancyLabel,
    unitCount: cellars.length,
    byCountry: groupCount(wines, (w) => w.country, (w) => shownPrice(w) ?? 0),
    byType: groupCount(wines, (w) => w.type, (w) => shownPrice(w) ?? 0),
    byRegion: groupCount(wines, (w) => w.region, (w) => shownPrice(w) ?? 0).slice(0, 8),
    cavataleBands,
    vivinoBands: cavataleBands,
    priceBands,
    vintages,
    topByCavatale,
    topByVivino: topByCavatale,
    topByPrice,
    topByCavataleWine,
    topByCavataleSpirit,
    topByPriceWine,
    topByPriceSpirit,
    wineCount: winesOnly.length,
    spiritCount: spiritsOnly.length,
    toReplenish: buildReplenish(wines, history),
  };
}
