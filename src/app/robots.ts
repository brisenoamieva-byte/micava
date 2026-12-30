import type { MetadataRoute } from "next";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: "*", allow: "/", disallow: ["/api/", "/auth/", "/cava"] },
    sitemap: "https://cavatale.com/sitemap.xml",
  };
}
