import { describe, expect, it } from "vitest";
import { shareCardSlug } from "@/lib/share-card";
import { parseShareCardBody, shareCardSize } from "@/lib/share-card-request";
import { buildShareBrandUrl, withCellarShareParams } from "@/lib/share-wine";

describe("share card", () => {
  it("slugs a wine name for the download file", () => {
    expect(shareCardSlug("Catena Malbec")).toBe("catena-malbec");
    expect(shareCardSlug("Añada 2015")).toBe("anada-2015");
    expect(shareCardSlug("!!!")).toBe("vino");
  });

  it("accepts a named card and rejects a missing or oversized name", () => {
    expect(parseShareCardBody({ name: "Nebbia", rating: 4.6 })?.name).toBe(
      "Nebbia"
    );
    expect(parseShareCardBody({ name: "" })).toBeNull();
    expect(parseShareCardBody({ name: "x".repeat(81) })).toBeNull();
    expect(parseShareCardBody({ name: "Nebbia", hook: "x".repeat(161) })).toBeNull();
    expect(shareCardSize("feed")).toEqual({ width: 1080, height: 1350 });
    expect(shareCardSize("story")).toEqual({ width: 1080, height: 1920 });
  });

  it("keeps WhatsApp share links tagged", () => {
    expect(buildShareBrandUrl("mesa")).toBe(
      "https://cavatale.com/?utm_source=whatsapp&utm_medium=share&utm_campaign=mesa"
    );
    expect(withCellarShareParams("https://cavatale.com/u/ana", "ana")).toContain(
      "utm_campaign=cellar"
    );
  });
});
