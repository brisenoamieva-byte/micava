import { resolvePriceCurrency } from "@/lib/wines";

export type DisplayCurrency = "USD" | "MXN";

export const DEFAULT_DISPLAY_CURRENCY: DisplayCurrency = "USD";
export const CURRENCY_STORAGE_KEY = "cavatale.currency";

/** Pesos per dollar when the live rate is unavailable. */
export const FALLBACK_USD_MXN = 18;

/**
 * Rough pesos per 1 unit of that currency.
 * USD is not listed: the live (or fallback) dollar rate is used instead.
 */
const MXN_PER_UNIT: Record<string, number> = {
  EUR: 18.5,
  GBP: 22,
  CAD: 12.5,
  AUD: 11,
  NZD: 10,
  JPY: 0.11,
  ARS: 0.017,
  CLP: 0.018,
  COP: 0.0042,
  BRL: 3.1,
};

type MoneyRuntime = { display: DisplayCurrency; usdMxn: number };

let runtime: MoneyRuntime = {
  display: DEFAULT_DISPLAY_CURRENCY,
  usdMxn: FALLBACK_USD_MXN,
};

export function setMoneyRuntime(next: MoneyRuntime) {
  runtime = next;
}

export function getMoneyRuntime(): MoneyRuntime {
  return runtime;
}

export function parseDisplayCurrency(raw: string | null | undefined): DisplayCurrency | null {
  const code = raw?.trim().toUpperCase();
  if (code === "USD" || code === "MXN") return code;
  return null;
}

/** Mexico shows pesos. Everywhere else the cellar reads in dollars. */
export function displayCurrencyForCountry(
  countryCode: string | null | undefined
): DisplayCurrency {
  return countryCode?.trim().toUpperCase() === "MX" ? "MXN" : "USD";
}

function usdMxnRate(usdMxn: number): number {
  return Number.isFinite(usdMxn) && usdMxn > 8 && usdMxn < 40
    ? usdMxn
    : FALLBACK_USD_MXN;
}

/** Pesos in one unit of `currency`, or null when we should not guess. */
function pesosPerUnit(currency: string, usdMxn: number): number | null {
  if (currency === "MXN") return 1;
  if (currency === "USD") return usdMxnRate(usdMxn);
  const known = MXN_PER_UNIT[currency];
  return known != null && known > 0 ? known : null;
}

export function canConvertCurrency(currency: string | null | undefined): boolean {
  const code = resolvePriceCurrency(currency);
  return pesosPerUnit(code, FALLBACK_USD_MXN) != null;
}

/** Whole units of `to`, or the original amount when the rate is unknown. */
export function toDisplayAmount(
  amount: number,
  sourceCurrency: string | null | undefined,
  display: DisplayCurrency,
  usdMxn: number
): number {
  const from = resolvePriceCurrency(sourceCurrency);
  if (from === display) return amount;
  const perFrom = pesosPerUnit(from, usdMxn);
  const perTo = pesosPerUnit(display, usdMxn);
  if (perFrom == null || perTo == null || perTo === 0) return amount;
  return (amount * perFrom) / perTo;
}

/** Typed display amount back into the currency stored on the bottle. */
export function toStoredAmount(
  displayAmount: number,
  storedCurrency: string | null | undefined,
  display: DisplayCurrency,
  usdMxn: number
): number {
  const stored = resolvePriceCurrency(storedCurrency);
  if (stored === display) return Math.round(displayAmount);
  const perStored = pesosPerUnit(stored, usdMxn);
  const perDisplay = pesosPerUnit(display, usdMxn);
  if (perStored == null || perDisplay == null || perStored === 0) {
    return Math.round(displayAmount);
  }
  return Math.round((displayAmount * perDisplay) / perStored);
}

export function formatMoney(
  value: number | null | undefined,
  currency: string | null | undefined
): string {
  if (value == null || !Number.isFinite(value)) return "—";
  const code = resolvePriceCurrency(currency);
  const locale = code === "USD" ? "en-US" : "es-MX";
  try {
    return new Intl.NumberFormat(locale, {
      style: "currency",
      currency: code,
      maximumFractionDigits: 0,
    }).format(Math.round(value));
  } catch {
    return `${Math.round(value)} ${code}`;
  }
}

/**
 * Show `amount` in the active display currency.
 * Omit `sourceCurrency` when `amount` is already in that currency (a total).
 */
export function formatAsDisplay(
  amount: number | null | undefined,
  sourceCurrency?: string | null
): string {
  const { display, usdMxn } = runtime;
  if (amount == null || !Number.isFinite(amount)) return "—";
  if (sourceCurrency === undefined) return formatMoney(amount, display);
  const from = resolvePriceCurrency(sourceCurrency);
  if (from === display || !canConvertCurrency(from)) return formatMoney(amount, from);
  return formatMoney(
    toDisplayAmount(amount, from, display, usdMxn),
    display
  );
}
