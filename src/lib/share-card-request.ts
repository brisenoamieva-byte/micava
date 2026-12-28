export type ShareCardFormat = "feed" | "story";

export type ShareCardInput = {
  name: string;
  winery: string;
  vintage: number | null;
  hook: string;
  curiosity: string;
  pairing: string;
  rating: number | null;
  locale: "es" | "en";
  format: ShareCardFormat;
};

const NAME_MAX = 80;
const FIELD_MAX = 160;

function clip(value: unknown, max: number): string | null {
  if (value == null) return "";
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (trimmed.length > max) return null;
  return trimmed;
}

/** Validate the share-card POST body. Null means 400. */
export function parseShareCardBody(raw: unknown): ShareCardInput | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const body = raw as Record<string, unknown>;
  const name = clip(body.name, NAME_MAX);
  if (!name) return null;

  const winery = clip(body.winery, FIELD_MAX);
  const hook = clip(body.hook, FIELD_MAX);
  const curiosity = clip(body.curiosity, FIELD_MAX);
  const pairing = clip(body.pairing, FIELD_MAX);
  if (winery == null || hook == null || curiosity == null || pairing == null) {
    return null;
  }

  let vintage: number | null = null;
  if (body.vintage != null && body.vintage !== "") {
    const year =
      typeof body.vintage === "number"
        ? body.vintage
        : typeof body.vintage === "string"
          ? Number(body.vintage)
          : NaN;
    if (!Number.isInteger(year) || year < 1800 || year > 2100) return null;
    vintage = year;
  }

  let rating: number | null = null;
  if (body.rating != null && body.rating !== "") {
    const value =
      typeof body.rating === "number"
        ? body.rating
        : typeof body.rating === "string"
          ? Number(body.rating)
          : NaN;
    if (!Number.isFinite(value) || value < 0 || value > 5) return null;
    rating = value;
  }

  const locale = body.locale === "es" ? "es" : "en";
  const format = body.format === "story" ? "story" : "feed";
  if (body.format != null && body.format !== "feed" && body.format !== "story") {
    return null;
  }
  if (body.locale != null && body.locale !== "es" && body.locale !== "en") {
    return null;
  }

  return {
    name,
    winery,
    vintage,
    hook,
    curiosity,
    pairing,
    rating,
    locale,
    format,
  };
}

export function shareCardSize(format: ShareCardFormat): {
  width: number;
  height: number;
} {
  return format === "story"
    ? { width: 1080, height: 1920 }
    : { width: 1080, height: 1350 };
}
