import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import sitemap from "@/app/sitemap";
import { ALL_WINE_PAGES, findWinePage, WINE_PAGES, winePageLabel } from "@/data/wine-pages";
import { computeCavataleRatingFromParts } from "@/lib/cavatale-rating";

const migration = (file: string) =>
  readFileSync(path.join(process.cwd(), "supabase/migrations", file), "utf8");
// Prima's first score was replaced in 027.
const sql =
  migration("026_wine_library.sql").replaceAll('{"rating":3.5,', "") + migration("027_prima_score.sql");

describe("public wine pages", () => {
  it.each(ALL_WINE_PAGES.map((w) => [w.slug, w] as const))("%s is consistent", (_slug, w) => {
    expect(computeCavataleRatingFromParts(w.parts)).toBe(w.rating);
    // The page and the Library must never show two scores for one wine.
    expect(sql).toContain(`"rating":${w.rating},"parts":${JSON.stringify(w.parts)}`);
    expect(existsSync(path.join(process.cwd(), "public", w.photo))).toBe(true);
    expect(w.en.story.length).toBe(w.es.story.length);
  });

  it("does not repeat the winery in the label", () => {
    expect(ALL_WINE_PAGES.map(winePageLabel)).toEqual([
      "Podere 414 Morellino di Scansano 2023",
      "Ramón Bilbao Crianza 2021",
      "San Román Prima 2020",
    ]);
  });

  it("lists every wine in the sitemap and no member cellar", () => {
    const urls = sitemap().map((e) => e.url);
    for (const w of WINE_PAGES) expect(urls).toContain(`https://cavatale.com/w/${w.slug}`);
    expect(urls.some((u) => u.includes("/u/"))).toBe(false);
  });

  it("keeps hidden wines out of pages and sitemap", () => {
    const urls = sitemap().map((e) => e.url);
    for (const w of ALL_WINE_PAGES.filter((x) => x.hidden)) {
      expect(findWinePage(w.slug)).toBeNull();
      expect(urls).not.toContain(`https://cavatale.com/w/${w.slug}`);
    }
  });
});
