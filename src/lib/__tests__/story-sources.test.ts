import { afterEach, describe, expect, it, vi } from "vitest";

const search = vi.hoisted(() => vi.fn());
vi.mock("@/lib/kimi-web-search", () => ({ searchWebHits: search }));

import {
  gatherStorySources,
  htmlToBlocks,
  isAboutWine,
  isUnreadable,
  isOfficialSite,
  officialSiteWords,
  keepSupported,
  namesSisterWine,
  pickPassages,
  quoteIsIn,
  splitSentences,
  storyWeight,
  unsupportedTerms,
  wineTerms,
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

describe("the wine itself, not only its winery", () => {
  const diablo = { name: "Diablo Dark Red", winery: "Concha y Toro", region: "Maule", country: "Chile", grape: "Syrah, Malbec", vintage: 2021 };
  const company: SourcePage = {
    title: "Our history",
    url: "https://conchaytoro.com/en/our-history/",
    text: "Concha y Toro was born in 1883. We are present in over 130 countries.",
  };
  const press: SourcePage = {
    title: "Diablo launch",
    url: "https://example.com/diablo",
    text: "Concha y Toro is launching Diablo. The blend is aged for six months, six weeks and six days in homage to its namesake. Diablo is sold in 40 countries.",
    wine: true,
  };
  const quoted = async (summary: string, quote: string) =>
    (await keepSupported({
      story: { kimiSummary: summary, kimiCuriosity: null, kimiTalkHook: null },
      wine: diablo,
      pages: [press, company],
      ask: async () => JSON.stringify({ checks: [{ n: 1, supported: true, quote }] }),
    }))?.kimiSummary ?? null;

  it("knows which words name the wine", () => {
    expect(wineTerms(diablo)).toEqual(["diablo"]);
    expect(wineTerms({ name: "Emilio Moro", winery: "Emilio Moro" })).toEqual([]);
    expect(wineTerms({ name: "Casa Madero 3V", winery: "Casa Madero" })).toEqual(["3v"]);
  });

  it("does not give the company's figures to the wine or its brand", async () => {
    const quote = "We are present in over 130 countries";
    expect(await quoted("Es la versión menos convencional de una marca que vende en más de 130 países.", quote)).toBeNull();
    const fair = "Concha y Toro, la empresa que lo hace, está presente en más de 130 países del mundo.";
    expect(await quoted(fair, quote)).toBe(fair);
    const own = "Este vino, Diablo, se vende ya en 40 países, según contó la prensa en su lanzamiento.";
    expect(await quoted(own, "Diablo is sold in 40 countries")).toBe(own);
  });

  it("does not repeat a sales rank without its year", async () => {
    const quote = "Concha y Toro is launching Diablo";
    expect(await quoted("Este vino se ha convertido en el tinto de mezcla chileno más vendido en su mercado principal.", quote)).toBeNull();
    expect(await quoted("Diablo has become the No. 1 selling Chilean red blend in the market where it was launched first.", quote)).toBeNull();
  });

  it("drops a curiosity that says the summary again", async () => {
    const quote = "aged for six months, six weeks and six days";
    const summary = "Diablo pasa por barricas de roble durante exactamente seis meses, seis semanas y seis días, un guiño a su nombre.";
    const run = async (kimiCuriosity: string) =>
      (await keepSupported({
        story: { kimiSummary: summary, kimiCuriosity, kimiTalkHook: null },
        wine: diablo,
        pages: [press, company],
        ask: async () => JSON.stringify({ checks: [{ n: 1, supported: true, quote }, { n: 2, supported: true, quote: "Concha y Toro was born in 1883" }] }),
      }))?.kimiCuriosity;
    expect(await run("Este vino tiene una crianza que dura exactamente seis meses, seis semanas y seis días en barricas.")).toBeNull();
    expect(await run("El proceso de crianza se calcula de forma exacta en seis meses, seis semanas y seis días con distintos tuestes.")).toBeNull();
    expect(await run("Concha y Toro nació en 1883.")).toBe("Concha y Toro nació en 1883.");
  });

  it("does not pin another year's blend on this vintage", async () => {
    const quote = "aged for six months, six weeks and six days";
    expect(await quoted("La añada 2021 de Diablo se crió seis meses, seis semanas y seis días, un guiño a su nombre.", quote)).toBeNull();
    const plain = "Diablo se cría seis meses, seis semanas y seis días, un guiño de la bodega a su propio nombre.";
    expect(await quoted(plain, quote)).toBe(plain);
  });

  it("tells a sister wine apart", () => {
    expect(namesSisterWine("Casillero del Diablo Dark Red Blend", diablo)).toBe(true);
    expect(namesSisterWine("Diablo, a nod to Casillero del Diablo", diablo)).toBe(false);
    expect(namesSisterWine("La crianza de Diablo", diablo)).toBe(false);
  });

  it("keeps how the wine is made even in a long page", () => {
    const filler = Array.from({ length: 60 }, (_, i) => `The company opened its office number ${i} in 1990, and the family was proud of that day.`);
    const aging = "Aged in American and French oak, for 6 months, 6 weeks and 6 days.";
    expect(pickPassages([...filler, aging], ["concha", "toro"])).not.toContain(aging);
    expect(pickPassages([...filler, aging], ["concha", "toro"], ["diablo"])).toContain(aging);
  });

  it("opens the wine's own page although the winery has many", async () => {
    const urls = ["https://conchaytoro.com/a", "https://conchaytoro.com/b", "https://conchaytoro.com/c", "https://conchaytoro.com/en/vinos/diablo/", "https://shop.example.com/casillero-del-diablo-dark-red"];
    search.mockResolvedValue(urls.map((url, i) => ({ title: `Page ${i}`, url, snippet: "" })));
    const text = `Concha y Toro makes Diablo in Maule. ${"The winery was founded in 1883 by the family. ".repeat(8)}`;
    vi.stubGlobal("fetch", vi.fn(async () => new Response(`<p>${text}</p>`, { headers: { "content-type": "text/html" } })));
    const pages = await gatherStorySources({ apiKey: "k", wine: diablo });
    vi.unstubAllGlobals();
    expect(pages?.[0].url).toBe(urls[3]);
    expect(pages?.map((p) => p.url)).not.toContain(urls[4]);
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
  it("ignores markup hidden inside attributes", () => {
    expect(htmlToBlocks(`<table data-mw='{"x":"<b>junk</b>"}'><tr><td>Founded in 1883</td></tr></table>`)).toEqual(["Founded in 1883"]);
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

  it("asks for the winery's site in its own language", () => {
    expect(officialSiteWords("Italia")).toContain("sito ufficiale");
    expect(officialSiteWords("France")).toContain("site officiel");
    expect(officialSiteWords("Sudáfrica")).toContain("official website");
    expect(officialSiteWords("España")).toContain("sitio oficial");
    expect(officialSiteWords(null)).toContain("sitio oficial");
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
