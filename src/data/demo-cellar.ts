import type { Locale } from "@/lib/i18n/types";
import type { Wine } from "@/lib/types";

type DemoCopy = {
  summary: string;
  curiosity: string;
  hook: string;
  pairings: string[];
};

type DemoBottle = {
  id: string;
  slot: string;
  col: number;
  row: string;
  country: string;
  region: string;
  type: Wine["type"];
  winery: string;
  name: string;
  aging: string;
  grape: string;
  vintage: number | null;
  cavataleRating: number;
  cavataleParts: NonNullable<Wine["cavataleParts"]>;
  es: DemoCopy;
  en: DemoCopy;
};

const BOTTLES: DemoBottle[] = [
  {
    id: "demo-tinto",
    slot: "2B",
    col: 2,
    row: "B",
    country: "México",
    region: "Valle de Guadalupe",
    type: "Tinto",
    winery: "Casa Demo",
    name: "Nebbia",
    aging: "12 meses en barrica",
    grape: "Nebbiolo",
    vintage: 2021,
    cavataleRating: 4.2,
    cavataleParts: { taste: 4, story: 4, table: 4.5, originality: 4 },
    es: {
      summary: "Un nebbiolo de valle costero: cereza seca, rosa y un tanino que pide comida.",
      curiosity: "En el valle se cosecha antes que en Piamonte porque la madurez llega con el calor, no con la altura.",
      hook: "¿Un nebbiolo mexicano puede hablar de niebla sin copiar a Barolo?",
      pairings: ["Cordero al romero", "Risotto de hongos"],
    },
    en: {
      summary: "A coastal-valley Nebbiolo: dried cherry, rose, and a tannin that wants food.",
      curiosity: "The valley harvests earlier than Piedmont because ripeness arrives with heat, not altitude.",
      hook: "Can a Mexican Nebbiolo talk about fog without copying Barolo?",
      pairings: ["Rosemary lamb", "Mushroom risotto"],
    },
  },
  {
    id: "demo-blanco",
    slot: "4C",
    col: 4,
    row: "C",
    country: "España",
    region: "Rías Baixas",
    type: "Blanco",
    winery: "Pazo Norte",
    name: "Marisma",
    aging: "Sobre lías",
    grape: "Albariño",
    vintage: 2023,
    cavataleRating: 4,
    cavataleParts: { taste: 4, story: 3.5, table: 4.5, originality: 3.5 },
    es: {
      summary: "Albariño salino, con lima y un final que limpia el paladar.",
      curiosity: "Las cepas se levantan en pérgola para que el aire del Atlántico seque la humedad.",
      hook: "¿Qué pides primero: el marisco o la historia de la pérgola?",
      pairings: ["Ostras", "Pulpo a la gallega"],
    },
    en: {
      summary: "Saline Albariño, lime, and a finish that clears the palate.",
      curiosity: "The vines are trained on pergolas so Atlantic air can dry the humidity.",
      hook: "What do you order first: the seafood, or the pergola story?",
      pairings: ["Oysters", "Galician octopus"],
    },
  },
  {
    id: "demo-espumoso",
    slot: "1E",
    col: 1,
    row: "E",
    country: "Francia",
    region: "Champagne",
    type: "Espumoso",
    winery: "Maison Demo",
    name: "Brut Lumière",
    aging: "36 meses en rima",
    grape: "Chardonnay",
    vintage: null,
    cavataleRating: 4.4,
    cavataleParts: { taste: 4.5, story: 4, table: 4.5, originality: 4 },
    es: {
      summary: "Un brut de Chardonnay: manzana verde, brioche y burbuja fina.",
      curiosity: "Sin añada, la casa mezcla años para que el brut sepa igual cada temporada.",
      hook: "Si no tiene año en la etiqueta, ¿qué estás celebrando exactamente?",
      pairings: ["Papas fritas", "Queso comté"],
    },
    en: {
      summary: "A Chardonnay brut: green apple, brioche, and a fine bead.",
      curiosity: "With no vintage, the house blends years so the brut tastes the same each season.",
      hook: "If the label has no year, what exactly are you celebrating?",
      pairings: ["Potato chips", "Comté"],
    },
  },
  {
    id: "demo-destilado",
    slot: "6A",
    col: 6,
    row: "A",
    country: "México",
    region: "Oaxaca",
    type: "Mezcal",
    winery: "Palenque Demo",
    name: "Espadín de olla",
    aging: "Joven",
    grape: "Agave espadín",
    vintage: null,
    cavataleRating: 4.1,
    cavataleParts: { taste: 4, story: 4.5, table: 3.5, originality: 4.5 },
    es: {
      summary: "Mezcal de espadín cocido en olla: humo suave, cítrico y un final herbal.",
      curiosity: "El maestro mezcla el mosto a mano; el lote cambia con la lluvia de ese año.",
      hook: "¿El humo es el sabor, o solo la firma del palenque?",
      pairings: ["Chapulines", "Naranja con sal de gusano"],
    },
    en: {
      summary: "Pot-cooked espadín mezcal: soft smoke, citrus, and an herbal finish.",
      curiosity: "The maker stirs the mash by hand; the batch shifts with that year's rain.",
      hook: "Is the smoke the flavor, or just the palenque's signature?",
      pairings: ["Chapulines", "Orange with worm salt"],
    },
  },
];

export const DEMO_GRID_COLS = 6;
export const DEMO_GRID_ROWS = ["A", "B", "C", "D", "E", "F"] as const;

export function demoCellarWines(locale: Locale): Wine[] {
  const en = locale === "en";
  return BOTTLES.map((bottle) => {
    const copy = en ? bottle.en : bottle.es;
    return {
      id: bottle.id,
      cellarId: "demo",
      slot: bottle.slot,
      col: bottle.col,
      row: bottle.row,
      country: bottle.country,
      region: bottle.region,
      type: bottle.type,
      winery: bottle.winery,
      name: bottle.name,
      aging: bottle.aging,
      grape: bottle.grape,
      vintage: bottle.vintage,
      vivino: null,
      cavataleRating: bottle.cavataleRating,
      cavataleParts: bottle.cavataleParts,
      cavataleEvidence: null,
      price: null,
      priceCurrency: null,
      purchasePrice: null,
      externalRating: null,
      ratingSource: null,
      lastCheckedAt: null,
      matchConfidence: null,
      labelImageUrl: null,
      kimiVivino: null,
      kimiPrice: null,
      kimiPriceCurrency: null,
      kimiPriceSource: null,
      kimiPriceConfidence: null,
      kimiPriceNotes: null,
      kimiPriceCheckedAt: null,
      kimiSummary: copy.summary,
      kimiCuriosity: copy.curiosity,
      kimiTalkHook: copy.hook,
      kimiPairings: copy.pairings,
      kimiPairingNote: null,
      kimiCheckedAt: null,
      kimiConfidence: null,
      kimiUserNote: null,
    };
  });
}
