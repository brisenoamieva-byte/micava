import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  DEFAULT_DISPLAY_CURRENCY,
  FALLBACK_USD_MXN,
  formatMoney,
  setMoneyRuntime,
} from "@/lib/money";
import {
  CAVATALE_REGISTRO_URL,
  CAVATALE_URL,
  PUBLIC_SIGNUP_HREF,
  buildInviteFriendText,
  buildMesaShareText,
  buildPublicCellarShareText,
  buildRegistroInviteUrl,
  buildShareBrandUrl,
  buildWineShareText,
  withCellarShareParams,
} from "@/lib/share-wine";
import { makeWine } from "./wine-fixture";

const WINE_URL = "https://cavatale.com/?utm_source=whatsapp&utm_medium=share&utm_campaign=wine";
const MESA_URL = "https://cavatale.com/?utm_source=whatsapp&utm_medium=share&utm_campaign=mesa";

beforeEach(() => {
  setMoneyRuntime({ display: "USD", usdMxn: 18 });
});

afterEach(() => {
  setMoneyRuntime({ display: DEFAULT_DISPLAY_CURRENCY, usdMxn: FALLBACK_USD_MXN });
});

const wine = makeWine({
  name: "Gran Reserva 904",
  winery: "La Rioja Alta",
  vintage: 2015,
  region: "Rioja",
  cavataleRating: 4.25,
  price: 900,
  priceCurrency: "MXN",
  slot: "3B",
  kimiSummary: "Una historia de barricas.",
  kimiCuriosity: "Se cría en roble americano.",
  kimiTalkHook: "¿Quién adivina la añada?",
  kimiPairings: ["Cordero asado", "Quesos curados"],
});

describe("brand links", () => {
  it("tags the brand URL by share type", () => {
    expect(buildShareBrandUrl("wine")).toBe(WINE_URL);
    expect(buildShareBrandUrl("mesa")).toBe(MESA_URL);
    expect(CAVATALE_URL).toBe("https://cavatale.com");
    expect(CAVATALE_REGISTRO_URL).toBe("https://cavatale.com/registro");
  });

  it("exposes the public signup CTA", () => {
    expect(PUBLIC_SIGNUP_HREF).toBe("/registro?from=public&utm_source=public_cellar");
  });
});

describe("buildWineShareText", () => {
  const price = formatMoney(50, "USD");

  it("builds the Spanish share with story lines and the wine brand link last", () => {
    expect(buildWineShareText(wine, undefined, "es")).toBe(
      [
        "Gran Reserva 904",
        "La Rioja Alta · 2015 · Rioja",
        `Cavatale 4.3 · ${price}`,
        "Ubicación: 3B",
        "\nUna historia de barricas.",
        "\nDato curioso: Se cría en roble americano.",
        "\nPara la mesa: ¿Quién adivina la añada?",
        `\n${WINE_URL}`,
      ].join("\n")
    );
  });

  it("localizes labels to English (the default for any non-'es' locale)", () => {
    const text = buildWineShareText(wine, undefined, "en");
    expect(text).toContain("Place: 3B");
    expect(text).toContain("Curious fact: Se cría en roble americano.");
    expect(text).toContain("For the table: ¿Quién adivina la añada?");
    expect(text).not.toContain("Ubicación");
    expect(text.endsWith(WINE_URL)).toBe(true);
    expect(buildWineShareText(wine)).toBe(text);
  });

  it("prefers discovery overrides over the stored story fields", () => {
    const text = buildWineShareText(
      wine,
      { story: "Historia nueva", curiosity: "Dato nuevo", talkHook: "Pregunta nueva" },
      "es"
    );
    expect(text).toContain("\n\nHistoria nueva\n");
    expect(text).toContain("Dato curioso: Dato nuevo");
    expect(text).toContain("Para la mesa: Pregunta nueva");
    expect(text).not.toContain("barricas");
  });

  it("omits empty optional lines but keeps name, price and link", () => {
    const bare = makeWine({ name: "Sencillo", winery: "Bodega", price: 900, priceCurrency: "MXN" });
    expect(buildWineShareText(bare, undefined, "es")).toBe(
      ["Sencillo", "Bodega", price, `\n${WINE_URL}`].join("\n")
    );
  });
});

describe("buildMesaShareText", () => {
  it("builds the Spanish table share with hook, first pairing and the mesa link last", () => {
    expect(buildMesaShareText(wine, "es")).toBe(
      [
        "Gran Reserva 904",
        "La Rioja Alta · 2015",
        "Cavatale 4.3",
        "Hueco 3B",
        "\n¿Quién adivina la añada?",
        "\nDato: Se cría en roble americano.",
        "\nMesa: Cordero asado",
        `\n${MESA_URL}`,
      ].join("\n")
    );
  });

  it("localizes labels to English", () => {
    const text = buildMesaShareText(wine, "en");
    expect(text).toContain("Slot 3B");
    expect(text).toContain("Note: Se cría en roble americano.");
    expect(text).toContain("Table: Cordero asado");
    expect(text).not.toContain("Quesos curados");
    expect(text.endsWith(MESA_URL)).toBe(true);
  });

  it("skips the rating line when unrated", () => {
    const text = buildMesaShareText({ ...wine, cavataleRating: null, slot: null }, "es");
    expect(text).not.toContain("Cavatale ");
    expect(text).not.toContain("Hueco");
  });
});

describe("buildRegistroInviteUrl", () => {
  it("keeps the uppercased code and language and tags the invite", () => {
    const url = new URL(buildRegistroInviteUrl(" abc12 ", "es"));
    expect(url.origin + url.pathname).toBe("https://cavatale.com/registro");
    expect(url.searchParams.get("codigo")).toBe("ABC12");
    expect(url.searchParams.get("lang")).toBe("es");
    expect(url.searchParams.get("utm_source")).toBe("invite");
    expect(url.searchParams.get("utm_medium")).toBe("whatsapp");
    expect(url.toString()).toBe(
      "https://cavatale.com/registro?lang=es&codigo=ABC12&utm_source=invite&utm_medium=whatsapp"
    );
  });

  it("works without a code and defaults to English", () => {
    expect(buildRegistroInviteUrl()).toBe(
      "https://cavatale.com/registro?lang=en&utm_source=invite&utm_medium=whatsapp"
    );
    expect(buildRegistroInviteUrl("   ", "es")).toBe(
      "https://cavatale.com/registro?lang=es&utm_source=invite&utm_medium=whatsapp"
    );
  });
});

describe("withCellarShareParams", () => {
  it("appends ref and cellar UTM params", () => {
    expect(withCellarShareParams("https://cavatale.com/u/ana", "ana")).toBe(
      "https://cavatale.com/u/ana?ref=ana&utm_source=whatsapp&utm_medium=share&utm_campaign=cellar"
    );
  });

  it("uses & when the URL already has a query", () => {
    expect(withCellarShareParams("https://cavatale.com/u/ana?x=1", "ana")).toBe(
      "https://cavatale.com/u/ana?x=1&ref=ana&utm_source=whatsapp&utm_medium=share&utm_campaign=cellar"
    );
  });
});

describe("buildInviteFriendText", () => {
  it("puts the code first and the pre-filled invite link last", () => {
    const text = buildInviteFriendText("abc12", "es");
    expect(text).toBe(
      [
        "Te invito a Cavatale.",
        "",
        "Tu código: ABC12",
        "",
        "Entra aquí (ya va con tu código):",
        buildRegistroInviteUrl("ABC12", "es"),
      ].join("\n")
    );
    expect(text).toContain("codigo=ABC12");
  });

  it("localizes to English and falls back to a code-less invite", () => {
    const withCode = buildInviteFriendText("abc12", "en");
    expect(withCode).toContain("Your code: ABC12");
    expect(withCode.endsWith(buildRegistroInviteUrl("ABC12", "en"))).toBe(true);

    expect(buildInviteFriendText(null, "en")).toBe(
      [
        "You're invited to Cavatale. It's free.",
        "",
        "Create your cellar here:",
        buildRegistroInviteUrl(null, "en"),
      ].join("\n")
    );
    expect(buildInviteFriendText("", "es")).toContain("Crea tu cava aquí:");
  });
});

describe("buildPublicCellarShareText", () => {
  it("prefixes the cellar URL with a localized line", () => {
    expect(buildPublicCellarShareText("https://cavatale.com/u/ana", "es")).toBe(
      "Te comparto mi cava en Cavatale.\n\nhttps://cavatale.com/u/ana"
    );
    expect(buildPublicCellarShareText("https://cavatale.com/u/ana", "en")).toBe(
      "Here's my cellar on Cavatale.\n\nhttps://cavatale.com/u/ana"
    );
  });
});
