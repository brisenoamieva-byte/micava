/** Links to the pages a story was written from. Safe to import in the browser. */

export type StorySource = { title: string; url: string };

/** What we show instead of a story when no reliable source was found. */
export const NO_SOURCES_TEXT = {
  es: "No encontramos fuentes confiables sobre la historia de esta botella y preferimos no inventarla.",
  en: "We found no reliable sources about this bottle’s story, so we’d rather not make one up.",
};

const MAX_SOURCES = 5;

/** Only ordinary public web addresses: these come from search results. */
export function isPublicPageUrl(raw: string): boolean {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return false;
  }
  const host = url.hostname.toLowerCase();
  return (
    (url.protocol === "https:" || url.protocol === "http:") &&
    url.port === "" &&
    !url.username &&
    host.includes(".") &&
    !host.includes(":") &&
    !/^[\d.]+$/.test(host) &&
    !/\.(local|localhost|internal|lan|home|arpa)$/.test(host)
  );
}

/** Sources read back from storage: only real links survive. */
export function parseStorySources(raw: unknown): StorySource[] | null {
  if (!Array.isArray(raw)) return null;
  const list = raw
    .filter(
      (s): s is StorySource =>
        s != null &&
        typeof s === "object" &&
        typeof (s as StorySource).url === "string" &&
        isPublicPageUrl((s as StorySource).url)
    )
    .map((s) => ({ title: String(s.title ?? "").slice(0, 120), url: s.url }))
    .slice(0, MAX_SOURCES);
  return list.length > 0 ? list : null;
}
