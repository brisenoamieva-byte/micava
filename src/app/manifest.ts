import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Cavatale",
    short_name: "Cavatale",
    description:
      "Scan the label, ask for the story, and build the map of your cellar.",
    // Cache-bust start_url so installed apps pick up orientation: any.
    start_url: "/cava?v=orient2",
    scope: "/",
    display: "standalone",
    orientation: "any",
    background_color: "#e5e2da",
    theme_color: "#e5e2da",
    lang: "en",
    categories: ["lifestyle", "food"],
    icons: [
      {
        src: "/icons/icon-192.png",
        sizes: "192x192",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icons/icon-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icons/icon-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
  };
}
