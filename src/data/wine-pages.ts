/**
 * Public wine pages (/w/...). Only wines whose facts were checked by a person
 * belong here: generated stories have placed wineries and people wrongly.
 * Sources for each fact: docs/instagram/wine-stories/wines/<slug>/publish.md
 */

import type { CavataleRatingParts } from "@/lib/cavatale-rating";

export type WinePageText = {
  title: string;
  place: string;
  description: string;
  photoAlt: string;
  story: string[];
  grapes: string;
  aging: string;
  drink: string;
  pairing: string;
  sources: string;
};

export type WinePage = {
  slug: string;
  name: string;
  winery: string;
  vintage: number;
  photo: string;
  /** Ready but not public yet: no page, no link, not in the sitemap. */
  hidden?: boolean;
  /** Date a person last checked the page (ISO). */
  reviewedAt: string;
  /** Same score as the locked record in migration 026. */
  rating: number;
  parts: CavataleRatingParts;
  en: WinePageText;
  es: WinePageText;
};

export const WINE_PHOTO_SIZE = { width: 960, height: 1200 };

export const ALL_WINE_PAGES: readonly WinePage[] = [
  {
    slug: "podere-414-morellino-2023",
    name: "Morellino di Scansano",
    winery: "Podere 414",
    vintage: 2023,
    photo: "/wines/podere-414-morellino-2023.jpg",
    reviewedAt: "2026-12-30",
    rating: 3.8,
    parts: { market: 3.9, taste: 3.5, originality: 4, story: 3.5, table: 4.5 },
    en: {
      title: "Why is this wine called 414?",
      place: "Morellino di Scansano DOCG · Maremma, Tuscany, Italy",
      description:
        "A farm number, a land reform and a grandfather’s promise: the story behind Podere 414 Morellino di Scansano 2023.",
      photoAlt: "Bottle of Podere 414 Morellino di Scansano 2023 beside a glass of red wine",
      story: [
        "In 1960, land reform split the great estates of Tuscany’s Maremma into numbered farms. This one was number 414.",
        "Giuseppe Valiani, known as “Il Bersagliere”, bought it in 1998 with his grandson Simone Castelli. Captured in Libya at 20, he had spent five years as a prisoner of war in India. He came home with a promise: food must never run out again.",
        "The farm in Magliano in Toscana is 100% organic today, and the number is still on every label.",
      ],
      grapes: "Sangiovese, with local grapes and a touch of Syrah",
      aging: "12 months in large casks and tonneaux",
      drink: "Still young. Estimated peak around 2035.",
      pairing: "Pasta with meat ragù",
      sources: "Podere 414 (podere414.it) and Cavatale",
    },
    es: {
      title: "¿Por qué este vino se llama 414?",
      place: "Morellino di Scansano DOCG · Maremma, Toscana, Italia",
      description:
        "Un número de granja, una reforma agraria y la promesa de un abuelo: la historia de Podere 414 Morellino di Scansano 2023.",
      photoAlt: "Botella de Podere 414 Morellino di Scansano 2023 junto a una copa de vino tinto",
      story: [
        "En 1960, la reforma agraria dividió las grandes fincas de la Maremma toscana en granjas numeradas. A esta le tocó el 414.",
        "Giuseppe Valiani, conocido como “Il Bersagliere”, la compró en 1998 con su nieto Simone Castelli. Capturado en Libia a los 20 años, había pasado cinco como prisionero de guerra en India. Volvió con una promesa: que la comida no faltara nunca más.",
        "Hoy la granja, en Magliano in Toscana, es 100% orgánica, y el número sigue en cada etiqueta.",
      ],
      grapes: "Sangiovese, con uvas locales y un toque de Syrah",
      aging: "12 meses en toneles grandes y tonneaux",
      drink: "Todavía joven. Mejor momento estimado: alrededor de 2035.",
      pairing: "Pasta con ragú de carne",
      sources: "Podere 414 (podere414.it) y Cavatale",
    },
  },
  {
    slug: "ramon-bilbao-crianza-2021",
    name: "Ramón Bilbao Crianza",
    winery: "Ramón Bilbao",
    vintage: 2021,
    photo: "/wines/ramon-bilbao-crianza-2021.jpg",
    reviewedAt: "2026-12-30",
    rating: 3.6,
    parts: { market: 4, taste: 3.5, originality: 2.5, story: 3.5, table: 3.5 },
    en: {
      title: "Why is there a bicycle on this label?",
      place: "DOCa Rioja · Haro, Spain",
      description:
        "A cyclist, a balloon and one hundred years of a Haro winery: the story behind Ramón Bilbao Crianza 2021.",
      photoAlt: "Bottle of Ramón Bilbao Crianza 2021 with a cyclist on its centenary label",
      story: [
        "This Crianza wears the winery’s centenary label. The cyclist belongs to a set of travel drawings around a big golden 100.",
        "Ramón Bilbao Murga came from Etxebarri. In 1924 he registered the brand in Haro and founded his winery on calle Cuevas. He died in 1929, and the name stayed.",
        "The label sums up the century in one line: “100 años inspirados en la curiosidad”, a hundred years inspired by curiosity.",
      ],
      grapes: "100% Tempranillo",
      aging: "Crianza, 14 months in American oak",
      drink: "Ready to open. Estimated peak around 2030.",
      pairing: "Grilled ribeye steak with herb butter",
      sources: "Bodegas Ramón Bilbao (bodegasramonbilbao.com), Decanter, La Rioja and Cavatale",
    },
    es: {
      title: "¿Por qué hay una bicicleta en esta etiqueta?",
      place: "DOCa Rioja · Haro, España",
      description:
        "Un ciclista, un globo y cien años de una bodega de Haro: la historia de Ramón Bilbao Crianza 2021.",
      photoAlt: "Botella de Ramón Bilbao Crianza 2021 con un ciclista en su etiqueta del centenario",
      story: [
        "Este Crianza lleva la etiqueta del centenario de la bodega. El ciclista es parte de una serie de dibujos de viaje alrededor de un gran 100 dorado.",
        "Ramón Bilbao Murga venía de Etxebarri. En 1924 registró la marca en Haro y fundó su bodega en la calle Cuevas. Murió en 1929, y el nombre se quedó.",
        "La etiqueta resume el siglo en una línea: “100 años inspirados en la curiosidad”.",
      ],
      grapes: "100% Tempranillo",
      aging: "Crianza, 14 meses en roble americano",
      drink: "Listo para abrir. Mejor momento estimado: alrededor de 2030.",
      pairing: "Ribeye a la parrilla con mantequilla de hierbas",
      sources: "Bodegas Ramón Bilbao (bodegasramonbilbao.com), Decanter, La Rioja y Cavatale",
    },
  },
  {
    slug: "san-roman-prima-2020",
    // Remove when Bottle Stories No. 003 is on Instagram (planned for January 2027).
    hidden: true,
    name: "Prima",
    winery: "San Román",
    vintage: 2020,
    photo: "/wines/san-roman-prima-2020.jpg",
    reviewedAt: "2026-12-30",
    rating: 3.5,
    parts: { market: 3.8, taste: 3.5, originality: 2, story: 3.5, table: 4.5 },
    en: {
      title: "Whose cousin is this wine?",
      place: "DO Toro · Pedrosa del Rey, Spain",
      description:
        "In Spanish, prima is a female cousin. The story behind Prima 2020, the younger relative of San Román.",
      photoAlt: "Bottle of Prima 2020 from Toro beside a glass of red wine",
      story: [
        "In Spanish, prima is a female cousin. One wine merchant introduced it that way, as the junior partner of San Román, the García family’s big red from Toro. We haven’t found the winery itself explaining the name.",
        "The first vintage was 2003. The idea came from Eduardo García, son of Mariano García, who made wine at Vega Sicilia for thirty years. Eduardo wanted a fresher, younger Toro.",
        "“I adore the vivid force of the vines in Toro,” he told Wine Spectator in 2010.",
      ],
      grapes: "Tinta de Toro (Tempranillo) with Garnacha",
      aging: "14 months in large oak",
      drink: "Ready to open. Estimated peak around 2030.",
      pairing: "Grilled ribeye, roast lamb or aged sheep’s cheese",
      sources: "Bodega San Román (bodegasanroman.com), Wine Spectator, Verema and Cavatale",
    },
    es: {
      title: "¿De quién es prima este vino?",
      place: "DO Toro · Pedrosa del Rey, España",
      description:
        "La historia de Prima 2020, la pariente joven de San Román, el gran tinto de Toro de la familia García.",
      photoAlt: "Botella de Prima 2020, de Toro, junto a una copa de vino tinto",
      story: [
        "Un comerciante de vinos la presentó como la prima, la socia joven de San Román, el gran tinto de Toro de la familia García. No hemos encontrado que la propia bodega explique el nombre.",
        "La primera cosecha fue la de 2003. La idea fue de Eduardo García, hijo de Mariano García, que hizo vino en Vega Sicilia durante treinta años. Eduardo quería un Toro más fresco y joven.",
        "“Adoro la fuerza viva de las viñas de Toro”, dijo a Wine Spectator en 2010.",
      ],
      grapes: "Tinta de Toro (Tempranillo) con Garnacha",
      aging: "14 meses en roble de gran formato",
      drink: "Listo para abrir. Mejor momento estimado: alrededor de 2030.",
      pairing: "Ribeye a la parrilla, cordero asado o queso curado de oveja",
      sources: "Bodega San Román (bodegasanroman.com), Wine Spectator, Verema y Cavatale",
    },
  },
];

export const WINE_PAGES = ALL_WINE_PAGES.filter((w) => !w.hidden);

export function findWinePage(slug: string): WinePage | null {
  return WINE_PAGES.find((w) => w.slug === slug) ?? null;
}

/** "Ramón Bilbao Crianza 2021", without repeating the winery. */
export function winePageLabel(w: WinePage): string {
  return w.name.includes(w.winery)
    ? `${w.name} ${w.vintage}`
    : `${w.winery} ${w.name} ${w.vintage}`;
}
