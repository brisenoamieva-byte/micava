"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import { getDictionary, translate } from "./translate";
import type { Dict, Locale } from "./types";
import {
  DEFAULT_LOCALE,
  LOCALE_COOKIE,
  LOCALE_STORAGE_KEY,
  LOCALES,
} from "./types";

type Params = Record<string, string | number>;

type LocaleContextValue = {
  locale: Locale;
  dict: Dict;
  setLocale: (locale: Locale) => void;
  t: (key: string, params?: Params) => string;
};

const LocaleContext = createContext<LocaleContextValue | null>(null);

function isLocale(value: string | null | undefined): value is Locale {
  return value === "es" || value === "en";
}

/** `?lang=en` on a shared link wins over a saved choice, then drops off the URL. */
function consumeLocaleParam(): Locale | null {
  const params = new URLSearchParams(window.location.search);
  const raw = (params.get("lang") ?? params.get("locale") ?? "")
    .trim()
    .toLowerCase();
  let next: Locale | null = null;
  if (raw === "en" || raw.startsWith("en-")) next = "en";
  else if (raw === "es" || raw.startsWith("es-")) next = "es";
  if (!next) return null;
  params.delete("lang");
  params.delete("locale");
  const qs = params.toString();
  const path =
    window.location.pathname + (qs ? `?${qs}` : "") + window.location.hash;
  window.history.replaceState(null, "", path);
  persistLocale(next);
  return next;
}

function readStoredLocale(): Locale {
  if (typeof window === "undefined") return DEFAULT_LOCALE;
  const fromUrl = consumeLocaleParam();
  if (fromUrl) return fromUrl;
  try {
    const fromStorage = localStorage.getItem(LOCALE_STORAGE_KEY);
    if (isLocale(fromStorage)) return fromStorage;
  } catch {
    /* ignore */
  }
  const match = document.cookie
    .split("; ")
    .find((row) => row.startsWith(`${LOCALE_COOKIE}=`));
  const cookieVal = match?.split("=")[1];
  if (isLocale(cookieVal)) return cookieVal;

  const nav = navigator.language?.toLowerCase() ?? "";
  if (nav.startsWith("en")) return "en";
  return DEFAULT_LOCALE;
}

function persistLocale(locale: Locale) {
  try {
    localStorage.setItem(LOCALE_STORAGE_KEY, locale);
  } catch {
    /* ignore */
  }
  const maxAge = 60 * 60 * 24 * 365;
  document.cookie = `${LOCALE_COOKIE}=${locale}; path=/; max-age=${maxAge}; samesite=lax`;
  document.documentElement.lang = locale;
}

const LOCALE_CHANGE = "cavatale:locale";
/** Read once per page load (it consumes `?lang=`), then updated by setLocale. */
let clientLocale: Locale | null = null;

function getClientLocale(): Locale {
  clientLocale ??= readStoredLocale();
  return clientLocale;
}

function subscribeLocale(onChange: () => void) {
  window.addEventListener(LOCALE_CHANGE, onChange);
  return () => window.removeEventListener(LOCALE_CHANGE, onChange);
}

export function LocaleProvider({ children }: { children: ReactNode }) {
  // Server and hydration render the default locale, so markup always matches.
  const locale = useSyncExternalStore(
    subscribeLocale,
    getClientLocale,
    () => DEFAULT_LOCALE
  );

  useEffect(() => {
    document.documentElement.lang = locale;
  }, [locale]);

  const setLocale = useCallback((next: Locale) => {
    if (!LOCALES.includes(next)) return;
    clientLocale = next;
    persistLocale(next);
    window.dispatchEvent(new Event(LOCALE_CHANGE));
  }, []);

  const dict = useMemo(() => getDictionary(locale), [locale]);

  const t = useCallback(
    (key: string, params?: Params) => translate(dict, key, params),
    [dict]
  );

  const value = useMemo(
    () => ({ locale, dict, setLocale, t }),
    [locale, dict, setLocale, t]
  );

  return (
    <LocaleContext.Provider value={value}>{children}</LocaleContext.Provider>
  );
}

export function useLocale() {
  const ctx = useContext(LocaleContext);
  if (!ctx) {
    throw new Error("useLocale must be used within LocaleProvider");
  }
  return ctx;
}

export function useT() {
  return useLocale().t;
}
