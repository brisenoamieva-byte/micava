import type { Locale } from "@/lib/i18n/types";

export function parseLocale(value: unknown): Locale | null {
  return value === "es" || value === "en" ? value : null;
}
