import type { KimiResearch } from "@/lib/kimi-research";
import { clientCountryCodeHint } from "@/lib/market-geo";
import { fetchScanLabel, scanFieldsToDraftPatch } from "@/lib/scan-label";
import type { EncounterDraft } from "@/lib/types";

export const TRY_PENDING_KEY = "cavatale.try.pending.v1";
export const TRY_SIGNUP_HREF = "/registro?from=try";

const TRY_HEADERS = {
  "Content-Type": "application/json",
  "x-cavatale-try": "1",
};

export type TryPending = {
  identity: EncounterDraft;
  research: KimiResearch;
};

export function parseTryPending(raw: string | null): TryPending | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<TryPending>;
    const name = parsed.identity?.name?.trim();
    if (!name || !parsed.identity || !parsed.research) return null;
    return { identity: parsed.identity, research: parsed.research };
  } catch {
    return null;
  }
}

export function readTryPending(): TryPending | null {
  if (typeof window === "undefined") return null;
  return parseTryPending(window.localStorage.getItem(TRY_PENDING_KEY));
}

export function writeTryPending(pending: TryPending) {
  window.localStorage.setItem(TRY_PENDING_KEY, JSON.stringify(pending));
}

export function clearTryPending() {
  window.localStorage.removeItem(TRY_PENDING_KEY);
}

export async function tryScanLabel(
  urls: string[],
  locale: string
): Promise<EncounterDraft> {
  const { status, payload } = await fetchScanLabel(urls, undefined, locale, {
    "x-cavatale-try": "1",
  });
  if (status === 429) {
    const err = new Error(payload.error || "quota");
    (err as Error & { status?: number }).status = 429;
    throw err;
  }
  if (!payload.fields?.name?.trim()) {
    throw new Error(payload.error || "scan");
  }
  const patch = scanFieldsToDraftPatch(payload.fields);
  return {
    name: patch.name,
    winery: patch.winery,
    country: patch.country,
    region: patch.region,
    type: patch.type,
    grape: patch.grape,
    aging: patch.aging,
    vintage: patch.vintage,
  };
}

export async function tryResearch(
  identity: EncounterDraft,
  locale: string
): Promise<KimiResearch> {
  const countryCode = clientCountryCodeHint();
  const res = await fetch("/api/research-wine", {
    method: "POST",
    headers: TRY_HEADERS,
    body: JSON.stringify({
      mode: "encounter",
      name: identity.name.trim(),
      winery: identity.winery.trim(),
      country: identity.country.trim(),
      region: identity.region.trim(),
      type: identity.type.trim(),
      grape: identity.grape.trim(),
      aging: identity.aging.trim(),
      vintage: identity.vintage,
      vivino: null,
      kimiVivino: null,
      cavataleRating: null,
      cavataleEvidence: null,
      locale,
      ...(countryCode ? { countryCode } : {}),
    }),
  });
  const payload = (await res.json()) as {
    error?: string;
    research?: KimiResearch;
  };
  if (res.status === 429) {
    const err = new Error(payload.error || "quota");
    (err as Error & { status?: number }).status = 429;
    throw err;
  }
  if (!res.ok || !payload.research) {
    throw new Error(payload.error || "research");
  }
  return payload.research;
}
