/**
 * Cavatale Library: one shared record per wine and vintage, so everyone sees
 * the same score, price and story, and a known wine needs no new lookup.
 *
 * Server only. The tables have no public policies: reads and writes go through
 * the service key, never through a visitor's session.
 */

import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type {
  CavataleRatingEvidence,
  CavataleRatingParts,
} from "@/lib/cavatale-rating";
import type { KimiResearch } from "@/lib/kimi-research";
import type { MatchConfidence } from "@/lib/types";
import {
  labelText,
  libraryKey,
  type LibraryWine,
} from "@/lib/wine-library-key";

const DAY_MS = 24 * 60 * 60 * 1000;

export type LibraryScore = {
  rating: number;
  parts: CavataleRatingParts;
  evidence: CavataleRatingEvidence | null;
  vivino: number | null;
  wineSearcher100: number | null;
  source: "vivino" | "wine-searcher" | "blended" | null;
  confidence: "high" | "medium" | "low" | null;
  matchKind: "exact" | "all_vintages" | "wrong_variant" | "unknown" | null;
};

export type LibraryPrice = {
  priceMxn: number;
  source: "local" | "international" | null;
  confidence: MatchConfidence | null;
  notes: string | null;
};

export type LibraryStory = Omit<KimiResearch, "kimiCheckedAt">;

type Data = { score: LibraryScore; price: LibraryPrice; story: LibraryStory };
export type LibraryPart = keyof Data;

export type LibraryEntry<P extends LibraryPart = LibraryPart> = {
  data: Data[P];
  checkedAt: string;
  /** Reviewed by Cavatale: never expires and never gets overwritten. */
  locked: boolean;
};

type StoredEntry = LibraryEntry & { part: LibraryPart; variant: string };
type StoredWine = { entries: StoredEntry[] };

export interface LibraryStore {
  read(key: string): Promise<StoredWine | null>;
  saveWine(key: string, wine: LibraryWine): Promise<void>;
  /** Saves unless someone else saved first; returns what the Library now holds. */
  saveEntry(
    key: string,
    entry: { part: LibraryPart; variant: string; data: Data[LibraryPart]; checkedAt: string },
    replaces: string | null
  ): Promise<StoredEntry | null>;
}

/** How long an answer stays good. A score without Market is retried soon. */
export function isFresh(
  part: LibraryPart,
  entry: LibraryEntry,
  now = Date.now()
): boolean {
  if (entry.locked) return true;
  const age = now - Date.parse(entry.checkedAt);
  if (!Number.isFinite(age)) return false;
  if (part === "price") return age < 30 * DAY_MS;
  if (part === "story") return age < 365 * DAY_MS;
  const market = (entry.data as LibraryScore).parts?.market;
  return age < (market != null ? 180 : 7) * DAY_MS;
}

function supabaseStore(db: SupabaseClient): LibraryStore {
  const readEntry = async (key: string, part: LibraryPart, variant: string) => {
    const { data } = await db
      .from("library_entries")
      .select("part, variant, data, checked_at, locked")
      .match({ wine_key: key, part, variant })
      .maybeSingle();
    return data ? toEntry(data) : null;
  };

  return {
    async read(key) {
      const { data, error } = await db
        .from("library_wines")
        .select("library_entries(part, variant, data, checked_at, locked)")
        .eq("key", key)
        .maybeSingle();
      if (error) throw new Error(error.message);
      if (!data) return null;
      return { entries: (data.library_entries ?? []).map(toEntry) };
    },
    async saveWine(key, wine) {
      const { error } = await db
        .from("library_wines")
        .upsert({ key, ...wine }, { onConflict: "key", ignoreDuplicates: true });
      if (error) throw new Error(error.message);
    },
    async saveEntry(key, entry, replaces) {
      const row = { data: entry.data, checked_at: entry.checkedAt };
      const id = { wine_key: key, part: entry.part, variant: entry.variant };
      const { error } =
        replaces == null
          ? await db.from("library_entries").upsert(
              { ...id, ...row },
              { onConflict: "wine_key,part,variant", ignoreDuplicates: true }
            )
          : await db
              .from("library_entries")
              .update(row)
              .match({ ...id, checked_at: replaces, locked: false });
      if (error) throw new Error(error.message);
      return readEntry(key, entry.part, entry.variant);
    },
  };
}

function toEntry(row: {
  part: string;
  variant: string;
  data: unknown;
  checked_at: string;
  locked: boolean;
}): StoredEntry {
  return {
    part: row.part as LibraryPart,
    variant: row.variant,
    data: row.data as Data[LibraryPart],
    checkedAt: row.checked_at,
    locked: row.locked,
  };
}

/** Same rules without a database: tests, and `npm run dev` without the key. */
export function memoryStore(): LibraryStore {
  const wines = new Map<string, StoredWine>();
  return {
    async read(key) {
      const wine = wines.get(key);
      return wine ? structuredClone(wine) : null;
    },
    async saveWine(key) {
      if (!wines.has(key)) wines.set(key, { entries: [] });
    },
    async saveEntry(key, entry, replaces) {
      const wine = wines.get(key);
      if (!wine) return null;
      const at = wine.entries.findIndex(
        (e) => e.part === entry.part && e.variant === entry.variant
      );
      if (at < 0) wine.entries.push({ ...entry, locked: false });
      else if (!wine.entries[at].locked && wine.entries[at].checkedAt === replaces) {
        wine.entries[at] = { ...entry, locked: false };
      }
      return structuredClone(
        wine.entries.find((e) => e.part === entry.part && e.variant === entry.variant)!
      );
    },
  };
}

const devGlobal = globalThis as { __cavataleLibrary?: LibraryStore };

function defaultStore(): LibraryStore | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (url && key) {
    return supabaseStore(
      createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } })
    );
  }
  if (process.env.NODE_ENV === "development") {
    return (devGlobal.__cavataleLibrary ??= memoryStore());
  }
  return null;
}

export type OpenLibrary = {
  key: string;
  /** Label fields that are safe to use in a lookup everyone will see. */
  wine: LibraryWine;
  fresh<P extends LibraryPart>(part: P, variant?: string): LibraryEntry<P> | null;
  /** Last known answer even if expired, to keep the next one steady. */
  last<P extends LibraryPart>(part: P, variant?: string): LibraryEntry<P> | null;
  /** Returns the shared answer: normally `data`, or the one saved first. */
  save<P extends LibraryPart>(part: P, data: Data[P], variant?: string): Promise<Data[P]>;
};

/**
 * Opens the shared record for a bottle. Null means "work without the Library":
 * not configured, not reachable, or the bottle cannot be identified safely.
 */
export async function openLibrary(
  raw: Partial<Record<keyof LibraryWine, unknown>>,
  opts: { canWrite: boolean; store?: LibraryStore | null }
): Promise<OpenLibrary | null> {
  const store = opts.store === undefined ? defaultStore() : opts.store;
  if (!store) return null;

  const vintage =
    typeof raw.vintage === "number" && Number.isInteger(raw.vintage) ? raw.vintage : null;
  const wine: LibraryWine = {
    name: labelText(raw.name, 12),
    winery: labelText(raw.winery, 10),
    country: labelText(raw.country, 4),
    region: labelText(raw.region),
    type: labelText(raw.type, 3),
    grape: labelText(raw.grape, 12),
    aging: labelText(raw.aging),
    vintage,
  };
  // A field that was filled in but not usable is a doubt, not a blank.
  const dropped = (["name", "winery", "country", "region", "type", "grape", "aging"] as const).some(
    (field) => !wine[field] && raw[field] != null && String(raw[field]).trim() !== ""
  );
  const key = dropped ? null : libraryKey(wine);
  if (!key) return null;

  let stored: StoredWine | null;
  try {
    stored = await store.read(key);
  } catch (e) {
    console.warn("[library] read failed", e instanceof Error ? e.message : e);
    return null;
  }

  const find = <P extends LibraryPart>(part: P, variant: string) =>
    (stored?.entries.find((e) => e.part === part && e.variant === variant) as
      | LibraryEntry<P>
      | undefined) ?? null;

  return {
    key,
    wine,
    last: (part, variant = "") => find(part, variant),
    fresh(part, variant = "") {
      const entry = find(part, variant);
      return entry && isFresh(part, entry) ? entry : null;
    },
    async save(part, data, variant = "") {
      if (!opts.canWrite) return data;
      try {
        await store.saveWine(key, wine);
        const now = await store.saveEntry(
          key,
          { part, variant, data, checkedAt: new Date().toISOString() },
          find(part, variant)?.checkedAt ?? null
        );
        return (now?.data as typeof data | undefined) ?? data;
      } catch (e) {
        console.warn("[library] save failed", e instanceof Error ? e.message : e);
        return data;
      }
    },
  };
}
