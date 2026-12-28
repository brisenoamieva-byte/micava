"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { CountryFlag } from "@/components/CountryFlag";
import { ThinkingIndicator } from "@/components/ThinkingIndicator";
import { DrinkWindowBadge } from "@/components/DrinkWindowBadge";
import type { NetworkProfile, PublicWine } from "@/lib/network";
import { placeLabel, publicWineToRankable } from "@/lib/network";
import {
  formatOpenTonightWhy,
  rankOpenTonight,
} from "@/lib/open-tonight";
import {
  countryDisplayName,
  formatCavataleRating,
  typeAccent,
} from "@/lib/wines";
import { useLocale, useT, wineTypeLabel } from "@/lib/i18n";
import { PUBLIC_SIGNUP_HREF } from "@/lib/share-wine";
import { track } from "@/lib/telemetry";

type BrowseMode = "pais" | "tipo" | "destacados";

const TYPE_ORDER = [
  "Tinto",
  "Blanco",
  "Rosado",
  "Espumoso",
  "Ron",
  "Whisky",
  "Tequila",
  "Mezcal",
  "Gin",
  "Cognac",
  "Otro destilado",
];

type Props = {
  profile: NetworkProfile;
  wines: PublicWine[];
  loading?: boolean;
  /** Directory back action. Omit on standalone /u/[handle]. */
  onBack?: () => void;
  backHref?: string;
  backLabel?: string;
  /** Guest growth CTA — “Crear mi cava”. */
  showSignupCta?: boolean;
};

function wineSearchHaystack(w: PublicWine): string {
  return [w.name, w.winery, w.grape, w.country, w.region, w.type]
    .join(" ")
    .toLowerCase();
}

function ratingScore(w: PublicWine): number {
  if (w.cavatale_rating != null) return w.cavatale_rating;
  return -1;
}

function sortByName(a: PublicWine, b: PublicWine): number {
  return a.name.localeCompare(b.name, "es", { sensitivity: "base" });
}

function typeSortKey(type: string): number {
  const i = TYPE_ORDER.findIndex(
    (t) => t.toLowerCase() === type.trim().toLowerCase()
  );
  return i === -1 ? TYPE_ORDER.length : i;
}

export function PublicCellarView({
  profile,
  wines,
  loading,
  onBack,
  backHref = "/",
  backLabel = "← Cavatale",
  showSignupCta = false,
}: Props) {
  const t = useT();
  const { dict, locale } = useLocale();
  const [mode, setMode] = useState<BrowseMode>("pais");
  const [query, setQuery] = useState("");

  const viewContext = onBack ? "directory" : "standalone";
  useEffect(() => {
    track("public_cellar_viewed", { context: viewContext, guest: showSignupCta });
  }, [viewContext, showSignupCta]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return wines;
    return wines.filter((w) => wineSearchHaystack(w).includes(q));
  }, [wines, query]);

  const summary = useMemo(() => {
    const countries = new Set(
      filtered.map((w) => w.country.trim()).filter(Boolean)
    );
    const rated = filtered.filter((w) => w.cavatale_rating != null);
    const avgCavatale =
      rated.length === 0
        ? null
        : rated.reduce((s, w) => s + (w.cavatale_rating ?? 0), 0) /
          rated.length;
    const typeCounts = new Map<string, number>();
    for (const w of filtered) {
      const t = w.type.trim() || "Otro";
      typeCounts.set(t, (typeCounts.get(t) ?? 0) + 1);
    }
    const topTypes = [...typeCounts.entries()]
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], "es"))
      .slice(0, 3)
      .map(([typeKey, n]) => `${wineTypeLabel(dict, typeKey)} (${n})`);
    return {
      bottles: filtered.length,
      countries: countries.size,
      avgCavatale,
      topTypes,
    };
  }, [filtered, dict]);

  const byCountry = useMemo(() => {
    const map = new Map<string, PublicWine[]>();
    for (const w of filtered) {
      const key = w.country.trim() || "Sin país";
      const list = map.get(key) ?? [];
      list.push(w);
      map.set(key, list);
    }
    for (const list of map.values()) list.sort(sortByName);
    return [...map.entries()].sort((a, b) =>
      a[0].localeCompare(b[0], "es", { sensitivity: "base" })
    );
  }, [filtered]);

  const byType = useMemo(() => {
    const map = new Map<string, PublicWine[]>();
    for (const w of filtered) {
      const key = w.type.trim() || "Otro";
      const list = map.get(key) ?? [];
      list.push(w);
      map.set(key, list);
    }
    for (const list of map.values()) list.sort(sortByName);
    return [...map.entries()].sort((a, b) => {
      const d = typeSortKey(a[0]) - typeSortKey(b[0]);
      if (d !== 0) return d;
      return a[0].localeCompare(b[0], "es", { sensitivity: "base" });
    });
  }, [filtered]);

  const destacados = useMemo(() => {
    return [...filtered]
      .filter((w) => ratingScore(w) >= 0)
      .sort((a, b) => ratingScore(b) - ratingScore(a) || sortByName(a, b))
      .slice(0, 12);
  }, [filtered]);

  const openTonight = useMemo(() => {
    const rankable = wines.map(publicWineToRankable);
    return rankOpenTonight(rankable, 2);
  }, [wines]);

  const storyWines = useMemo(() => {
    const openIds = new Set(openTonight.map((p) => p.wine.id));
    return wines
      .filter(
        (w) =>
          Boolean(w.kimi_summary?.trim() || w.kimi_talk_hook?.trim()) &&
          !openIds.has(w.id)
      )
      .sort((a, b) => ratingScore(b) - ratingScore(a) || sortByName(a, b))
      .slice(0, 2);
  }, [wines, openTonight]);

  const displayName = profile.display_name?.trim() || t("public.collector");
  const handle = profile.public_handle?.trim();

  return (
    <div className="space-y-4">
      <div className="panel space-y-3 p-5">
        {onBack ? (
          <button
            type="button"
            className="text-sm text-[var(--wine)] underline-offset-2 hover:underline"
            onClick={onBack}
          >
            {t("public.back")}
          </button>
        ) : (
          <Link
            href={backHref}
            className="inline-block text-sm text-[var(--wine)] underline-offset-2 hover:underline"
          >
            {backLabel}
          </Link>
        )}
        <div>
          <h3 className="display text-2xl text-ink">{displayName}</h3>
          {handle ? (
            <p className="mt-0.5 text-sm font-medium text-[var(--wine)]">
              @{handle}
            </p>
          ) : null}
          <p className="mt-0.5 text-sm text-ink-soft">{placeLabel(profile)}</p>
          {profile.bio ? (
            <p className="mt-2 text-sm text-ink-soft">{profile.bio}</p>
          ) : null}
        </div>

        {showSignupCta ? (
          <div className="rounded-[12px] border border-[rgba(110,31,44,0.22)] bg-[rgba(110,31,44,0.06)] px-4 py-3">
            <p className="text-sm font-medium text-ink">
              {t("public.likeCellar")}
            </p>
            <p className="mt-1 text-xs text-ink-soft">
              {t("public.signupHint")}
            </p>
            <Link
              href={PUBLIC_SIGNUP_HREF}
              className="btn btn-primary mt-3 inline-flex min-h-[44px] items-center px-4 text-sm"
            >
              {t("public.createMyCellar")}
            </Link>
          </div>
        ) : null}

        {loading ? (
          <div className="space-y-3 py-2">
            <ThinkingIndicator label={t("public.loadingCellar")} size="sm" />
            <div className="h-24 animate-pulse rounded-[12px] bg-[rgba(110,31,44,0.05)]" />
          </div>
        ) : (
          <div className="flex flex-wrap gap-x-4 gap-y-1 border-t border-[var(--line)] pt-3 text-xs text-ink-soft">
            <span>
              <strong className="text-ink">{summary.bottles}</strong>{" "}
              {t("common.bottles")}
            </span>
            <span>
              <strong className="text-ink">{summary.countries}</strong>{" "}
              {t("public.countries")}
            </span>
            <span>
              {t("public.avgCavatale")}{" "}
              <strong className="text-ink">
                {formatCavataleRating(summary.avgCavatale)}
              </strong>
            </span>
            {summary.topTypes.length > 0 ? (
              <span className="w-full sm:w-auto">
                {t("public.typesLabel")} {summary.topTypes.join(" · ")}
              </span>
            ) : null}
          </div>
        )}
      </div>

      {!loading && (openTonight.length > 0 || storyWines.length > 0) ? (
        <div className="space-y-3">
          {openTonight.length > 0 ? (
            <section className="panel-focus relative overflow-hidden px-4 py-4 sm:px-5">
              <div
                aria-hidden
                className="pointer-events-none absolute inset-y-0 left-0 w-1 bg-[var(--wine)]"
              />
              <p className="relative micro-label text-[var(--wine)]">
                {t("public.openTonight")}
              </p>
              <ul className="relative mt-3 space-y-3">
                {openTonight.map((pick) => {
                  const w = pick.wine;
                  const why = formatOpenTonightWhy(pick, t);
                  const pairing = w.kimiPairings?.[0];
                  return (
                    <li key={w.id} className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <p className="font-medium text-ink">{w.name}</p>
                        <DrinkWindowBadge wine={w} />
                      </div>
                      <p className="mt-0.5 text-xs text-ink-soft">
                        {[
                          w.winery,
                          w.vintage ?? null,
                          w.cavataleRating != null
                            ? formatCavataleRating(w.cavataleRating)
                            : null,
                        ]
                          .filter(Boolean)
                          .join(" · ")}
                      </p>
                      {why ? (
                        <p className="mt-1 text-sm text-[var(--wine-deep)]">
                          {why}
                        </p>
                      ) : null}
                      {pairing ? (
                        <p className="mt-1 text-xs text-ink-soft">
                          {t("stats.openTonightPairing", { dish: pairing })}
                        </p>
                      ) : w.kimiTalkHook ? (
                        <p className="mt-1 text-xs text-ink-soft line-clamp-2">
                          {w.kimiTalkHook}
                        </p>
                      ) : null}
                    </li>
                  );
                })}
              </ul>
            </section>
          ) : null}

          {storyWines.length > 0 ? (
            <section className="panel-quiet px-4 py-4 sm:px-5">
              <p className="micro-label text-ink-soft">{t("public.stories")}</p>
              <ul className="mt-3 space-y-3">
                {storyWines.map((w) => (
                  <li key={w.id}>
                    <p className="font-medium text-ink">{w.name}</p>
                    <p className="mt-0.5 text-xs text-ink-soft">
                      {[w.winery, w.vintage].filter(Boolean).join(" · ")}
                    </p>
                    {w.kimi_talk_hook ? (
                      <p className="mt-1.5 text-sm leading-snug text-ink">
                        {w.kimi_talk_hook}
                      </p>
                    ) : null}
                    {w.kimi_summary ? (
                      <p className="mt-1 text-sm leading-relaxed text-ink-soft line-clamp-3">
                        {w.kimi_summary}
                      </p>
                    ) : null}
                    {w.kimi_curiosity ? (
                      <p className="mt-1 text-xs italic text-ink-soft line-clamp-2">
                        {w.kimi_curiosity}
                      </p>
                    ) : null}
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
        </div>
      ) : null}

      {!loading ? (
        <div className="panel-quiet space-y-4 p-5">
          <label className="block text-sm text-ink-soft">
            {t("public.searchInCellar")}
            <input
              className="mt-1 w-full min-h-[44px] rounded-[10px] border border-[var(--line)] bg-[rgba(255,252,247,0.9)] px-3 py-2 text-ink"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t("public.searchPlaceholder")}
            />
          </label>

          <div
            className="flex flex-wrap gap-2"
            role="tablist"
            aria-label={t("public.browseBy")}
          >
            {(
              [
                ["pais", t("public.byCountry")],
                ["tipo", t("public.byType")],
                ["destacados", t("public.featured")],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={mode === id}
                className={[
                  "btn min-h-[40px] px-3 text-sm",
                  mode === id ? "btn-primary" : "btn-ghost",
                ].join(" ")}
                onClick={() => setMode(id)}
              >
                {label}
              </button>
            ))}
          </div>

          {filtered.length === 0 ? (
            <p className="py-6 text-sm text-ink-soft">
              {wines.length === 0
                ? t("public.empty")
                : t("public.noSearchMatches")}
            </p>
          ) : mode === "destacados" ? (
            destacados.length === 0 ? (
              <p className="py-6 text-sm text-ink-soft">
                {t("public.noFeatured")}
              </p>
            ) : (
              <WineGroupList wines={destacados} />
            )
          ) : mode === "tipo" ? (
            <div className="space-y-5">
              {byType.map(([type, list]) => (
                <section key={type}>
                  <h4 className="mb-2 flex items-center gap-2 text-sm font-medium text-ink">
                    <span
                      className="inline-block h-2 w-2 rounded-full"
                      style={{ background: typeAccent(type) }}
                      aria-hidden
                    />
                    {wineTypeLabel(dict, type)}
                    <span className="font-normal text-ink-soft">
                      ({list.length})
                    </span>
                  </h4>
                  <WineGroupList wines={list} />
                </section>
              ))}
            </div>
          ) : (
            <div className="space-y-5">
              {byCountry.map(([country, list]) => (
                <section key={country}>
                  <h4 className="mb-2 flex items-center gap-2 text-sm font-medium text-ink">
                    {country !== "Sin país" ? (
                      <CountryFlag country={country} size="sm" />
                    ) : null}
                    {country === "Sin país"
                      ? t("public.noCountry")
                      : countryDisplayName(country, locale)}
                    <span className="font-normal text-ink-soft">
                      ({list.length})
                    </span>
                  </h4>
                  <WineGroupList wines={list} />
                </section>
              ))}
            </div>
          )}
        </div>
      ) : null}

      <p className="px-1 text-xs text-ink-soft">{t("public.pricesHidden")}</p>

      {showSignupCta ? (
        <div className="sticky bottom-[max(0.75rem,env(safe-area-inset-bottom))] z-10 rounded-[14px] border border-[var(--line)] bg-[rgba(255,252,247,0.96)] p-4 shadow-sm backdrop-blur-sm">
          <p className="text-sm font-medium text-ink">
            {t("public.sharedPreview")}
          </p>
          <p className="mt-1 text-xs text-ink-soft">
            {t("public.sharedPreviewHint")}
          </p>
          <Link
            href={PUBLIC_SIGNUP_HREF}
            className="btn btn-primary mt-3 flex min-h-[44px] w-full items-center justify-center text-sm"
          >
            {t("public.createFree")}
          </Link>
        </div>
      ) : null}
    </div>
  );
}

function WineGroupList({ wines }: { wines: PublicWine[] }) {
  const t = useT();
  const { dict, locale } = useLocale();
  return (
    <ul className="divide-y divide-[var(--line)]">
      {wines.map((w) => (
        <li key={w.id} className="flex items-start gap-2.5 py-2.5">
          <CountryFlag country={w.country} size="sm" className="mt-0.5" />
          <div className="min-w-0 flex-1">
            <p className="flex items-center gap-1.5 font-medium text-ink">
              <span
                className="inline-block h-1.5 w-1.5 shrink-0 rounded-full"
                style={{ background: typeAccent(w.type) }}
                title={wineTypeLabel(dict, w.type)}
              />
              <span className="truncate">{w.name}</span>
            </p>
            <p className="mt-0.5 text-xs text-ink-soft">
              {[
                w.winery,
                w.vintage ?? t("wine.naVintage"),
                countryDisplayName(w.country, locale),
                wineTypeLabel(dict, w.type),
                w.grape,
              ]
                .filter(Boolean)
                .join(" · ")}
            </p>
          </div>
          <div className="shrink-0 text-right text-xs text-ink-soft">
            {w.cavatale_rating != null ? (
              <p className="font-medium text-ink">
                {t("wine.rating")} {formatCavataleRating(w.cavatale_rating)}
              </p>
            ) : (
              <p>—</p>
            )}
          </div>
        </li>
      ))}
    </ul>
  );
}
