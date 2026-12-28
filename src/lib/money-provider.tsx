"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { clientCountryCodeHint } from "@/lib/market-geo";
import { useHydrated, useLocalStorage } from "@/lib/use-browser-state";
import {
  CURRENCY_STORAGE_KEY,
  DEFAULT_DISPLAY_CURRENCY,
  FALLBACK_USD_MXN,
  canConvertCurrency,
  formatMoney,
  parseDisplayCurrency,
  setMoneyRuntime,
  toDisplayAmount,
  toStoredAmount,
  type DisplayCurrency,
} from "@/lib/money";
import { resolvePriceCurrency } from "@/lib/wines";

type MoneyContextValue = {
  display: DisplayCurrency;
  setDisplay: (next: DisplayCurrency) => void;
  usdMxn: number;
  format: (
    amount: number | null | undefined,
    sourceCurrency?: string | null
  ) => string;
  toDisplay: (amount: number, sourceCurrency: string | null | undefined) => number;
  toStored: (amount: number, storedCurrency: string | null | undefined) => number;
  original: (
    amount: number | null | undefined,
    sourceCurrency?: string | null
  ) => string | null;
  priceOf: (wine: {
    price: number | null;
    priceCurrency?: string | null;
  }) => number | null;
};

const MoneyContext = createContext<MoneyContextValue | null>(null);

export function MoneyProvider({ children }: { children: ReactNode }) {
  const hydrated = useHydrated();
  const [stored, setStored] = useLocalStorage(CURRENCY_STORAGE_KEY);
  const chosen = parseDisplayCurrency(stored);
  const [regionCurrency, setRegionCurrency] = useState<DisplayCurrency | null>(
    null
  );
  const hintCurrency: DisplayCurrency | null =
    hydrated && clientCountryCodeHint() === "MX" ? "MXN" : null;
  const display =
    chosen ?? regionCurrency ?? hintCurrency ?? DEFAULT_DISPLAY_CURRENCY;
  const [usdMxn, setUsdMxn] = useState(FALLBACK_USD_MXN);

  const needsRegion = stored !== undefined && !chosen;
  useEffect(() => {
    if (!needsRegion) return;
    let cancelled = false;
    void fetch("/api/region")
      .then((res) => (res.ok ? res.json() : null))
      .then((body: { currency?: string } | null) => {
        if (cancelled) return;
        const next = parseDisplayCurrency(body?.currency);
        if (next) setRegionCurrency(next);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [needsRegion]);

  useEffect(() => {
    let cancelled = false;
    void fetch("/api/fx")
      .then((res) => (res.ok ? res.json() : null))
      .then((body: { usdMxn?: number } | null) => {
        const rate = body?.usdMxn;
        if (!cancelled && typeof rate === "number" && rate > 8 && rate < 40) {
          setUsdMxn(rate);
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    setMoneyRuntime({ display, usdMxn });
  }, [display, usdMxn]);

  const setDisplay = useCallback(
    (next: DisplayCurrency) => setStored(next),
    [setStored]
  );

  const toDisplay = useCallback(
    (amount: number, sourceCurrency: string | null | undefined) =>
      Math.round(toDisplayAmount(amount, sourceCurrency, display, usdMxn)),
    [display, usdMxn]
  );

  const toStored = useCallback(
    (amount: number, storedCurrency: string | null | undefined) =>
      toStoredAmount(amount, storedCurrency, display, usdMxn),
    [display, usdMxn]
  );

  const format = useCallback(
    (amount: number | null | undefined, sourceCurrency?: string | null) => {
      if (amount == null || !Number.isFinite(amount)) return "—";
      if (sourceCurrency === undefined) return formatMoney(amount, display);
      const from = resolvePriceCurrency(sourceCurrency);
      if (from === display || !canConvertCurrency(from)) {
        return formatMoney(amount, from);
      }
      return formatMoney(toDisplay(amount, from), display);
    },
    [display, toDisplay]
  );

  const original = useCallback(
    (amount: number | null | undefined, sourceCurrency?: string | null) => {
      if (amount == null || !Number.isFinite(amount)) return null;
      const from = resolvePriceCurrency(sourceCurrency);
      if (from === display || !canConvertCurrency(from)) return null;
      return formatMoney(amount, from);
    },
    [display]
  );

  const priceOf = useCallback(
    (wine: { price: number | null; priceCurrency?: string | null }) =>
      wine.price == null ? null : toDisplay(wine.price, wine.priceCurrency),
    [toDisplay]
  );

  const value = useMemo(
    () => ({
      display,
      setDisplay,
      usdMxn,
      format,
      toDisplay,
      toStored,
      original,
      priceOf,
    }),
    [display, setDisplay, usdMxn, format, toDisplay, toStored, original, priceOf]
  );

  return <MoneyContext.Provider value={value}>{children}</MoneyContext.Provider>;
}

export function useMoney(): MoneyContextValue {
  const ctx = useContext(MoneyContext);
  if (!ctx) {
    throw new Error("useMoney must be used within MoneyProvider");
  }
  return ctx;
}
