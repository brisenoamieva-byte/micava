import { describe, expect, it } from "vitest";
import { en } from "@/lib/i18n/dictionaries/en";
import { es } from "@/lib/i18n/dictionaries/es";
import { getDictionary, translate, wineTypeLabel } from "@/lib/i18n/translate";
import { DEFAULT_LOCALE, LOCALES, type Dict, type Locale } from "@/lib/i18n/types";

function isPlainObject(value: unknown): value is Record<string, unknown> {
  if (value === null || typeof value !== "object" || Array.isArray(value)) return false;
  const proto = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
}

/** Dotted paths to every leaf (strings, arrays, functions, …); recurses into plain objects. */
function flatten(obj: unknown, prefix = "", out = new Map<string, unknown>()): Map<string, unknown> {
  if (!isPlainObject(obj)) {
    out.set(prefix, obj);
    return out;
  }
  for (const [key, value] of Object.entries(obj)) {
    flatten(value, prefix ? `${prefix}.${key}` : key, out);
  }
  return out;
}

function placeholders(s: string): string[] {
  return [...new Set([...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]!))].sort();
}

const esLeaves = flatten(es);
const enLeaves = flatten(en);

describe("getDictionary", () => {
  it("returns the matching dictionary per locale", () => {
    expect(getDictionary("es")).toBe(es);
    expect(getDictionary("en")).toBe(en);
    expect(translate(getDictionary("es"), "common.cancel")).toBe("Cancelar");
    expect(translate(getDictionary("en"), "common.cancel")).toBe("Cancel");
  });

  it("falls back to the default locale for an unknown locale", () => {
    expect(LOCALES).toEqual(["es", "en"]);
    expect(getDictionary("fr" as Locale)).toBe(getDictionary(DEFAULT_LOCALE));
  });
});

describe("translate", () => {
  it("resolves nested keys", () => {
    expect(translate(es, "stats.openTonightReasonPhrase.peak")).toBe("está en pico");
    expect(translate(en as unknown as Dict, "stats.openTonightReasonPhrase.peak")).toBe("it's at peak");
  });

  it("interpolates string and number params", () => {
    expect(translate(es, "auth.helloName", { name: "Ana" })).toBe("Hola, Ana");
    expect(translate(es, "invite.remaining", { count: 3 })).toBe("3 plazas libres");
    expect(translate(es, "invite.remaining", { count: 0 })).toBe("0 plazas libres");
    expect(
      translate(en as unknown as Dict, "landing.bottlesValue", { bottles: 12, value: "$3,000" })
    ).toBe("12 bottles · $3,000");
  });

  it("leaves unknown placeholders intact and ignores extra params", () => {
    expect(translate(es, "auth.helloName")).toBe("Hola, {name}");
    expect(translate(es, "auth.helloName", {})).toBe("Hola, {name}");
    expect(translate(es, "auth.helloName", { other: "x" })).toBe("Hola, {name}");
    expect(translate(es, "common.cancel", { name: "x" })).toBe("Cancelar");
  });

  it("replaces every occurrence and treats replacement text literally", () => {
    const dict = { t: { twice: "{x} y {x}" } } as unknown as Dict;
    expect(translate(dict, "t.twice", { x: 1 })).toBe("1 y 1");
    expect(translate(es, "auth.helloName", { name: "$& $1 {name}" })).toBe("Hola, $& $1 {name}");
  });

  it("returns the key itself when it cannot resolve to a string", () => {
    expect(translate(es, "common.doesNotExist")).toBe("common.doesNotExist");
    expect(translate(es, "nope.nested.key")).toBe("nope.nested.key");
    expect(translate(es, "common")).toBe("common"); // object, not a string
    expect(translate(es, "common.cancel.deeper")).toBe("common.cancel.deeper");
    expect(translate(es, "toString")).toBe("toString"); // inherited, not a string
    expect(translate(es, "")).toBe("");
  });
});

describe("wineTypeLabel", () => {
  it("localizes known types and passes unknown ones through", () => {
    expect(wineTypeLabel(es, "Tinto")).toBe("Tinto");
    expect(wineTypeLabel(en as unknown as Dict, "Tinto")).toBe("Red");
    expect(wineTypeLabel(en as unknown as Dict, "Espumoso")).toBe("Sparkling");
    expect(wineTypeLabel(en as unknown as Dict, "Naranja")).toBe("Naranja");
  });
});

describe("dictionary parity (es ↔ en)", () => {
  it("has the same dotted key paths in both dictionaries", () => {
    const esKeys = new Set(esLeaves.keys());
    const enKeys = new Set(enLeaves.keys());
    const missingInEn = [...esKeys].filter((k) => !enKeys.has(k)).sort();
    const missingInEs = [...enKeys].filter((k) => !esKeys.has(k)).sort();
    expect(
      { missingInEn, missingInEs },
      `missing in en: ${missingInEn.join(", ") || "none"} | missing in es: ${missingInEs.join(", ") || "none"}`
    ).toEqual({ missingInEn: [], missingInEs: [] });
    expect(esKeys.size).toBeGreaterThan(500);
  });

  it("uses the same leaf kinds and placeholders for each key", () => {
    const mismatches: string[] = [];
    for (const [key, esValue] of esLeaves) {
      if (!enLeaves.has(key)) continue;
      const enValue = enLeaves.get(key);
      const kind = (v: unknown) => (Array.isArray(v) ? "array" : typeof v);
      if (kind(esValue) !== kind(enValue)) {
        mismatches.push(`${key}: ${kind(esValue)} vs ${kind(enValue)}`);
        continue;
      }
      if (typeof esValue === "string" && typeof enValue === "string") {
        const a = placeholders(esValue).join(",");
        const b = placeholders(enValue).join(",");
        if (a !== b) mismatches.push(`${key}: es {${a}} vs en {${b}}`);
      }
    }
    expect(mismatches, mismatches.join("\n")).toEqual([]);
  });

  it("has no empty translations where the other locale has text", () => {
    const empties: string[] = [];
    for (const [key, esValue] of esLeaves) {
      const enValue = enLeaves.get(key);
      if (typeof esValue !== "string" || typeof enValue !== "string") continue;
      if (!esValue.trim() !== !enValue.trim()) empties.push(key);
    }
    expect(empties, empties.join(", ")).toEqual([]);
  });
});
