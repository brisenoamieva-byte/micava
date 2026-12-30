import { afterEach, describe, expect, it, vi } from "vitest";

const search = vi.hoisted(() => vi.fn());
vi.mock("@/lib/kimi-web-search", () => ({ searchWebHits: search }));

import {
  gatherStorySources,
  htmlToBlocks,
  isAboutWine,
  isUnreadable,
  isOfficialSite,
  keepSupported,
  quoteIsIn,
  splitSentences,
  storyWeight,
  unsupportedTerms,
  type SourcePage,
} from "@/lib/story-sources";
import { isPublicPageUrl, parseStorySources } from "@/lib/story-source-link";

const lan = { name: "LAN A Mano", winery: "LAN", region: "Rioja", country: "España", vintage: 2019 };
const lanPage: SourcePage = {
  title: "Bodegas LAN",
  url: "https://bodegaslan.com/en/",
  text: "Bodegas LAN was founded in 1972 in Fuenmayor. The winemaker is María Barúa. Its Unification Hall opened during the last century.",
};

/** Runs the check with a model that approves everything with the given quote. */
async function check(
  story: { summary?: string; curiosity?: string; hook?: string },
  options: { pages?: SourcePage[]; quote?: string; wine?: typeof lan; supported?: boolean } = {}
) {
  return keepSupported({
    story: {
      kimiSummary: story.summary ?? null,
      kimiCuriosity: story.curiosity ?? null,
      kimiTalkHook: story.hook ?? null,
    },
    wine: options.wine ?? lan,
    pages: options.pages ?? [lanPage],
    ask: async () =>
      JSON.stringify({
        checks: Array.from({ length: 9 }, (_, i) => ({
          n: i + 1,
          supported: options.supported ?? true,
          quote: options.quote ?? "Bodegas LAN was founded in 1972",
        })),
      }),
  });
}

describe("checking a story against its sources", () => {
  it("keeps what the sources say and drops an invented owner", async () => {
    const out = await check({
      summary:
        "Bodegas LAN nació en 1972 en Fuenmayor. Juan Luis Cañas la dirige con su familia.",
    });
    expect(out?.kimiSummary).toBe("Bodegas LAN nació en 1972 en Fuenmayor.");
  });

  it("drops invented years even if the model approves them", async () => {
    expect((await check({ summary: "Bodegas LAN nació en 1969 en Fuenmayor." }))?.kimiSummary).toBeNull();
  });

  it("drops a sentence whose quote is not in the sources", async () => {
    const out = await check(
      { summary: "Bodegas LAN nació en 1972 en Fuenmayor." },
      { quote: "LAN was the very first winery" }
    );
    expect(out?.kimiSummary).toBeNull();
  });

  it("does not sharpen a vague date into a decade", async () => {
    const out = await check({ curiosity: "La sala se abrió en los años ochenta." });
    expect(out?.kimiCuriosity).toBeNull();
  });

  it("needs a quote that names the kinship", async () => {
    const curiosity = "María Barúa es nieta del fundador.";
    expect((await check({ curiosity }))?.kimiCuriosity).toBeNull();
    const pages = [{ ...lanPage, text: "María Barúa is the granddaughter of the founder." }];
    const quote = "is the granddaughter of the founder";
    expect((await check({ curiosity }, { pages, quote }))?.kimiCuriosity).toBe(curiosity);
  });

  it("only the winery's own site can say who is there today", async () => {
    const curiosity = "María Barúa sigue al frente de los vinos.";
    expect((await check({ curiosity }))?.kimiCuriosity).toBe(curiosity);
    const blog = { ...lanPage, url: "https://someblog.com/lan" };
    expect((await check({ curiosity }, { pages: [blog] }))?.kimiCuriosity).toBeNull();
  });

  it("drops a true sentence that tells nothing", async () => {
    expect((await check({ summary: "Por ahora no reciben visitas." }))?.kimiSummary).toBeNull();
  });

  it("does not start with a sentence that points to a removed one", async () => {
    const out = await check({
      summary: "La fundó Eduardo Ferrer. Allí LAN madura sus uvas. Bodegas LAN nació en 1972 en Fuenmayor.",
    });
    expect(out?.kimiSummary).toBe("Bodegas LAN nació en 1972 en Fuenmayor.");
  });

  it("notices a story in the wrong language", () => {
    const story = {
      kimiSummary: "Founded in 1972, the winery works with its own vines and oak.",
      kimiCuriosity: null,
      kimiTalkHook: null,
    };
    expect(isUnreadable(story, "es")).toBe(true);
    expect(isUnreadable(story, "en")).toBe(false);
    expect(storyWeight(story, "es")).toBeLessThan(1);
  });

  it("says the check failed instead of approving", async () => {
    const story = { kimiSummary: "Bodegas LAN nació en 1972.", kimiCuriosity: null, kimiTalkHook: null };
    const base = { story, wine: lan, pages: [lanPage] };
    expect(await keepSupported({ ...base, ask: async () => null })).toBeNull();
    expect(await keepSupported({ ...base, ask: async () => "no json" })).toBeNull();
  });
});

describe("text helpers", () => {
  it("accepts translated words but not other names", () => {
    expect(unsupportedTerms("Se sirvió en la Unificación de Italia.", lanPage.text)).toEqual([]);
    expect(unsupportedTerms("La fundó Eduardo Ferrer.", lanPage.text)).toEqual(["Eduardo", "Ferrer"]);
  });
  it("needs a literal quote of at least three words", () => {
    expect(quoteIsIn("founded in 1972 ... María Barúa", lanPage.text)).toBe(true);
    expect(quoteIsIn("in 1972", lanPage.text)).toBe(false);
    expect(quoteIsIn("founded in 1973 in Fuenmayor", lanPage.text)).toBe(false);
  });
  it("does not cut sentences at initials", () => {
    expect(splitSentences("L. A. Cetto llegó en 1928. Plantó Nebbiolo.")).toHaveLength(2);
  });
  it("reads paragraphs without scripts or menus", () => {
    expect(htmlToBlocks("<nav>Menu</nav><script>x()</script><p>Vi&ntilde;edo &amp; bodega</p>")).toEqual([
      "Viñedo & bodega",
    ]);
  });
  it("values a full story over a short one, and one without accents least", () => {
    const full = { kimiSummary: "Una. Dos.", kimiCuriosity: "Tres.", kimiTalkHook: null };
    expect(storyWeight(full)).toBeGreaterThan(storyWeight({ ...full, kimiCuriosity: null }));
    expect(storyWeight({ ...full, kimiSummary: "Tras noventa anos. Dos." })).toBe(1);
    expect(storyWeight(null)).toBe(0);
  });
});

describe("choosing sources", () => {
  afterEach(() => vi.unstubAllGlobals());
  const page = (text: string) =>
    new Response(`<p>${text}</p>`, { headers: { "content-type": "text/html; charset=utf-8" } });
  const about = `Bodegas Faustino was founded in 1861 by Eleuterio Martínez Arzok in Oyón. ${"The family kept its vineyards. ".repeat(8)}`;
  const faustino = { name: "Faustino I", winery: "Faustino", region: "Rioja" };

  it("recognizes the winery's own site", () => {
    expect(isOfficialSite("https://www.bodegasfaustino.com/", "Faustino")).toBe(true);
    expect(isOfficialSite("https://madero.com/x", "Casa Madero")).toBe(true);
    expect(isOfficialSite("https://faustinorivero.com/", "Faustino")).toBe(false);
  });

  it("skips namesakes, social sites and tracking codes", async () => {
    search.mockResolvedValue([
      { title: "Rivero", url: "https://faustinorivero.com/en/", snippet: "" },
      { title: "Vivino", url: "https://www.vivino.com/faustino", snippet: "" },
      { title: "Blog", url: "https://blog.example.com/faustino?srsltid=abc&id=2", snippet: "" },
      { title: "Faustino", url: "https://www.bodegasfaustino.com/", snippet: "" },
    ]);
    vi.stubGlobal("fetch", vi.fn(async () => page(about)));
    const pages = await gatherStorySources({ apiKey: "k", wine: faustino });
    expect(pages?.map((p) => p.url)).toEqual([
      "https://www.bodegasfaustino.com/",
      "https://blog.example.com/faustino?id=2",
    ]);
  });

  it("tells a failed search apart from nothing found", async () => {
    search.mockResolvedValue(null);
    expect(await gatherStorySources({ apiKey: "k", wine: faustino })).toBeNull();
    search.mockResolvedValue([]);
    expect(await gatherStorySources({ apiKey: "k", wine: faustino })).toEqual([]);
  });

  it("ignores pages about another winery", () => {
    expect(isAboutWine("Bodegas Muga was founded in 1932.", lan)).toBe(false);
    expect(isAboutWine(lanPage.text, lan)).toBe(true);
  });

  it("never reads private addresses or shows unsafe links", () => {
    for (const url of ["http://localhost/a", "http://127.0.0.1/", "http://192.168.1.1/", "javascript:alert(1)"]) {
      expect(isPublicPageUrl(url)).toBe(false);
    }
    expect(parseStorySources([{ title: "x", url: "javascript:alert(1)" }]) ?? []).toEqual([]);
  });
});
