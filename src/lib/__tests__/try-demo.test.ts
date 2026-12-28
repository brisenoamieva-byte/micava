import { describe, expect, it } from "vitest";
import { demoCellarWines } from "@/data/demo-cellar";
import { tryDailyCap, tryIpHash } from "@/lib/api-guard";
import { parseTryPending } from "@/lib/try-demo";

describe("try demo", () => {
  it("hashes an IP to 16 hex chars and changes with the salt", () => {
    const a = tryIpHash("203.0.113.8", "salt-a");
    const b = tryIpHash("203.0.113.8", "salt-b");
    expect(a).toMatch(/^[0-9a-f]{16}$/);
    expect(a).not.toBe(b);
    expect(tryIpHash("203.0.113.8", "salt-a")).toBe(a);
  });

  it("falls back to a daily cap of 300", () => {
    expect(tryDailyCap(undefined)).toBe(300);
    expect(tryDailyCap("12")).toBe(12);
    expect(tryDailyCap("0")).toBe(300);
    expect(tryDailyCap("nope")).toBe(300);
  });

  it("keeps four demo bottles on a 6×6 grid in both languages", () => {
    const es = demoCellarWines("es");
    const en = demoCellarWines("en");
    expect(es).toHaveLength(4);
    expect(new Set(es.map((wine) => wine.type))).toEqual(
      new Set(["Tinto", "Blanco", "Espumoso", "Mezcal"])
    );
    expect(es.every((wine) => wine.slot && wine.kimiTalkHook)).toBe(true);
    expect(en[0]?.kimiSummary).not.toBe(es[0]?.kimiSummary);
  });

  it("reads a pending scan and rejects incomplete storage", () => {
    expect(parseTryPending(null)).toBeNull();
    expect(parseTryPending("{")).toBeNull();
    expect(parseTryPending(JSON.stringify({ identity: { name: "" } }))).toBeNull();
    const pending = parseTryPending(
      JSON.stringify({
        identity: {
          name: "Nebbia",
          winery: "Casa Demo",
          country: "México",
          region: "",
          type: "Tinto",
          grape: "",
          aging: "",
          vintage: 2021,
        },
        research: { kimiSummary: "hola" },
      })
    );
    expect(pending?.identity.name).toBe("Nebbia");
  });
});
