import type { MetadataRoute } from "next";
import { WINE_PAGES } from "@/data/wine-pages";

const SITE = "https://cavatale.com";

/** Members' public cellars are left out: sharing a link is not asking to be indexed. */
export default function sitemap(): MetadataRoute.Sitemap {
  return [
    ...["", "/try", "/w", "/privacidad", "/terminos"].map((path) => ({ url: `${SITE}${path}` })),
    ...WINE_PAGES.map((w) => ({
      url: `${SITE}/w/${w.slug}`,
      lastModified: w.reviewedAt,
      images: [`${SITE}${w.photo}`],
    })),
  ];
}
