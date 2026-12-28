import { afterEach, describe, expect, it } from "vitest";
import {
  DEFAULT_DISPLAY_CURRENCY,
  FALLBACK_USD_MXN,
  canConvertCurrency,
  displayCurrencyForCountry,
  formatAsDisplay,
  formatMoney,
  getMoneyRuntime,
  parseDisplayCurrency,
  setMoneyRuntime,
  toDisplayAmount,
  toStoredAmount,
} from "@/lib/money";
import { resolvePriceCurrency } from "@/lib/wines";

describe("resolvePriceCurrency", () => {
  it("normalizes valid ISO 4217 codes", () => {
    expect(resolvePriceCurrency("USD")).toBe("USD");
    expect(resolvePriceCurrency(" usd ")).toBe("USD");
    expect(resolvePriceCurrency("eur")).toBe("EUR");
  });

  it("falls back to MXN for missing or malformed codes", () => {
    expect(resolvePriceCurrency(null)).toBe("MXN");
    expect(resolvePriceCurrency(undefined)).toBe("MXN");
    expect(resolvePriceCurrency("")).toBe("MXN");
    expect(resolvePriceCurrency("US")).toBe("MXN");
    expect(resolvePriceCurrency("US$")).toBe("MXN");
    expect(resolvePriceCurrency("DOLLARS")).toBe("MXN");
    expect(resolvePriceCurrency("123")).toBe("MXN");
  });
});

describe("parseDisplayCurrency", () => {
  it("accepts only USD and MXN, case/space-insensitive", () => {
    expect(parseDisplayCurrency("USD")).toBe("USD");
    expect(parseDisplayCurrency(" mxn ")).toBe("MXN");
    expect(parseDisplayCurrency("EUR")).toBeNull();
    expect(parseDisplayCurrency("")).toBeNull();
    expect(parseDisplayCurrency(null)).toBeNull();
    expect(parseDisplayCurrency(undefined)).toBeNull();
  });
});

describe("displayCurrencyForCountry", () => {
  it("shows pesos only in Mexico", () => {
    expect(displayCurrencyForCountry("MX")).toBe("MXN");
    expect(displayCurrencyForCountry(" mx ")).toBe("MXN");
    expect(displayCurrencyForCountry("US")).toBe("USD");
    expect(displayCurrencyForCountry("ES")).toBe("USD");
    expect(displayCurrencyForCountry(null)).toBe("USD");
  });
});

describe("canConvertCurrency", () => {
  it("knows MXN, USD, listed currencies and null (MXN)", () => {
    expect(canConvertCurrency("MXN")).toBe(true);
    expect(canConvertCurrency("USD")).toBe(true);
    expect(canConvertCurrency("eur")).toBe(true);
    expect(canConvertCurrency(null)).toBe(true);
    expect(canConvertCurrency("XYZ")).toBe(false);
    expect(canConvertCurrency("CHF")).toBe(false);
  });
});

describe("toDisplayAmount", () => {
  it("converts between MXN and USD with the given rate", () => {
    expect(toDisplayAmount(900, "MXN", "USD", 18)).toBe(50);
    expect(toDisplayAmount(50, "USD", "MXN", 18)).toBe(900);
    expect(toDisplayAmount(1000, "MXN", "USD", 20)).toBe(50);
  });

  it("treats a missing source currency as MXN", () => {
    expect(toDisplayAmount(900, null, "USD", 18)).toBe(50);
    expect(toDisplayAmount(900, undefined, "MXN", 18)).toBe(900);
  });

  it("returns the amount untouched (no rounding) when currencies match", () => {
    expect(toDisplayAmount(12.34, "USD", "USD", 18)).toBe(12.34);
    expect(toDisplayAmount(12.34, "mxn", "MXN", 18)).toBe(12.34);
  });

  it("goes through pesos for other known currencies", () => {
    expect(toDisplayAmount(10, "EUR", "MXN", 18)).toBe(185);
    expect(toDisplayAmount(36, "EUR", "USD", 18.5)).toBeCloseTo(36);
  });

  it("returns the original amount for unknown currencies", () => {
    expect(toDisplayAmount(100, "XYZ", "USD", 18)).toBe(100);
  });

  it("uses the fallback rate when the live rate is out of range", () => {
    expect(FALLBACK_USD_MXN).toBe(18);
    expect(toDisplayAmount(900, "MXN", "USD", 5)).toBe(50);
    expect(toDisplayAmount(900, "MXN", "USD", 50)).toBe(50);
    expect(toDisplayAmount(900, "MXN", "USD", Number.NaN)).toBe(50);
  });
});

describe("toStoredAmount", () => {
  it("converts a typed display amount back into the stored currency, rounded", () => {
    expect(toStoredAmount(50, "MXN", "USD", 20)).toBe(1000);
    expect(toStoredAmount(1000, "USD", "MXN", 20)).toBe(50);
    expect(toStoredAmount(33, "USD", "MXN", 20)).toBe(2);
  });

  it("rounds when currencies match or the rate is unknown", () => {
    expect(toStoredAmount(49.6, "USD", "USD", 18)).toBe(50);
    expect(toStoredAmount(49.4, null, "MXN", 18)).toBe(49);
    expect(toStoredAmount(49.6, "XYZ", "USD", 18)).toBe(50);
  });

  it("round-trips stored -> display -> stored for whole amounts", () => {
    for (const rate of [17.25, 18, 20.4]) {
      for (const stored of [0, 1, 99, 450, 925, 12_345]) {
        const shown = toDisplayAmount(stored, "MXN", "USD", rate);
        expect(toStoredAmount(shown, "MXN", "USD", rate)).toBe(stored);
      }
      for (const stored of [0, 7, 49, 120]) {
        const shown = toDisplayAmount(stored, "USD", "MXN", rate);
        expect(toStoredAmount(shown, "USD", "MXN", rate)).toBe(stored);
      }
    }
  });
});

describe("formatMoney", () => {
  it("formats whole units in the currency's locale", () => {
    expect(formatMoney(50, "USD")).toBe("$50");
    expect(formatMoney(1234.6, "USD")).toBe("$1,235");
    expect(formatMoney(1500, "MXN")).toBe("$1,500");
    expect(formatMoney(1500, null)).toBe(formatMoney(1500, "MXN"));
  });

  it("returns a dash for missing or non-finite values", () => {
    expect(formatMoney(null, "USD")).toBe("—");
    expect(formatMoney(undefined, "USD")).toBe("—");
    expect(formatMoney(Number.NaN, "USD")).toBe("—");
    expect(formatMoney(Number.POSITIVE_INFINITY, "MXN")).toBe("—");
  });
});

describe("formatAsDisplay", () => {
  afterEach(() => {
    setMoneyRuntime({ display: DEFAULT_DISPLAY_CURRENCY, usdMxn: FALLBACK_USD_MXN });
  });

  it("starts with USD at the fallback rate", () => {
    expect(getMoneyRuntime()).toEqual({ display: "USD", usdMxn: 18 });
  });

  it("converts into the runtime display currency", () => {
    setMoneyRuntime({ display: "USD", usdMxn: 18 });
    expect(formatAsDisplay(900, "MXN")).toBe(formatMoney(50, "USD"));
    expect(formatAsDisplay(900, null)).toBe(formatMoney(50, "USD"));

    setMoneyRuntime({ display: "MXN", usdMxn: 20 });
    expect(formatAsDisplay(50, "USD")).toBe(formatMoney(1000, "MXN"));
  });

  it("treats an omitted source as already in the display currency", () => {
    setMoneyRuntime({ display: "MXN", usdMxn: 20 });
    expect(formatAsDisplay(50)).toBe(formatMoney(50, "MXN"));
  });

  it("keeps unconvertible currencies as-is and dashes missing amounts", () => {
    setMoneyRuntime({ display: "USD", usdMxn: 18 });
    expect(formatAsDisplay(100, "XYZ")).toBe(formatMoney(100, "XYZ"));
    expect(formatAsDisplay(null, "MXN")).toBe("—");
    expect(formatAsDisplay(Number.NaN)).toBe("—");
  });
});
