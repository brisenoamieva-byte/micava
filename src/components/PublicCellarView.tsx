"use client";

import Link from "next/link";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { CountryFlag } from "@/components/CountryFlag";
import { DrinkWindowBadge } from "@/components/DrinkWindowBadge";
import { StorySources } from "@/components/StorySources";
import { wineIdentityKey } from "@/lib/analytics";
import { useLocale, useT, wineTypeLabel } from "@/lib/i18n";
import { parseKimiPairingsBlob } from "@/lib/kimi-research";
import type { NetworkProfile, PublicWine } from "@/lib/network";
import { publicWineToRankable } from "@/lib/network";
import { formatOpenTonightWhy, rankOpenTonight } from "@/lib/open-tonight";
import { PUBLIC_SIGNUP_HREF } from "@/lib/share-wine";
import { track } from "@/lib/telemetry";
import { countryDisplayName, formatCavataleRating, typeAccent } from "@/lib/wines";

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

const NO_COUNTRY = "Sin país";

type Props = {
  profile: NetworkProfile;
  wines: PublicWine[];
  /** Visitor without an account: invite them to try Cavatale. */
  showSignupCta?: boolean;
};

/** Several bottles of one wine are one line with a count. */
type WineRow = { wine: PublicWine; count: number };

function wineSearchHaystack(w: PublicWine): string {
  return [w.name, w.winery, w.grape, w.country, w.region, w.type]
    .join(" ")
    .toLowerCase();
}

function ratingScore(w: PublicWine): number {
  return w.cavatale_rating ?? -1;
}

function sortByName(a: PublicWine, b: PublicWine): number {
  return a.name.localeCompare(b.name, "es", { sensitivity: "base" });
}

function sortByRating(a: PublicWine, b: PublicWine): number {
  return ratingScore(b) - ratingScore(a) || sortByName(a, b);
}

function typeSortKey(type: string): number {
  const i = TYPE_ORDER.findIndex(
    (t) => t.toLowerCase() === type.trim().toLowerCase()
  );
  return i === -1 ? TYPE_ORDER.length : i;
}

function toRows(wines: PublicWine[]): WineRow[] {
  const rows = new Map<string, WineRow>();
  for (const wine of wines) {
    const key = wineIdentityKey(wine);
    const row = rows.get(key);
    if (!row) rows.set(key, { wine, count: 1 });
    else {
      row.count += 1;
      if (ratingScore(wine) > ratingScore(row.wine)) row.wine = wine;
    }
  }
  return [...rows.values()];
}

function groupBy(
  wines: PublicWine[],
  keyOf: (w: PublicWine) => string
): Array<[string, PublicWine[]]> {
  const map = new Map<string, PublicWine[]>();
  for (const w of [...wines].sort(sortByName)) {
    const key = keyOf(w);
    map.set(key, [...(map.get(key) ?? []), w]);
  }
  return [...map.entries()];
}

export function PublicCellarView({ profile, wines, showSignupCta = false }: Props) {
  const t = useT();
  const { dict, locale } = useLocale();
  const [mode, setMode] = useState<BrowseMode>("pais");
  const [query, setQuery] = useState("");

  useEffect(() => {
    track("public_cellar_viewed", { context: "standalone", guest: showSignupCta });
  }, [showSignupCta]);

  const summary = useMemo(() => {
    const rated = toRows(wines).filter((r) => r.wine.cavatale_rating != null);
    return {
      countries: new Set(wines.map((w) => w.country.trim()).filter(Boolean)).size,
      average:
        rated.length === 0
          ? null
          : rated.reduce((s, r) => s + ratingScore(r.wine), 0) / rated.length,
    };
  }, [wines]);

  // Visitors only read stories that say where they come from.
  const stories = useMemo(
    () =>
      toRows(
        wines.filter(
          (w) => w.kimi_summary?.trim() && parseKimiPairingsBlob(w.kimi_pairings).sources
        )
      )
        .map((r) => r.wine)
        .sort(sortByRating)
        .slice(0, 3),
    [wines]
  );

  const openTonight = useMemo(
    () => rankOpenTonight(wines.map(publicWineToRankable), 2),
    [wines]
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return q ? wines.filter((w) => wineSearchHaystack(w).includes(q)) : wines;
  }, [wines, query]);

  const byCountry = useMemo(
    () =>
      groupBy(filtered, (w) => w.country.trim() || NO_COUNTRY).sort((a, b) =>
        a[0].localeCompare(b[0], "es", { sensitivity: "base" })
      ),
    [filtered]
  );

  const byType = useMemo(
    () =>
      groupBy(filtered, (w) => w.type.trim() || "Otro").sort(
        (a, b) =>
          typeSortKey(a[0]) - typeSortKey(b[0]) ||
          a[0].localeCompare(b[0], "es", { sensitivity: "base" })
      ),
    [filtered]
  );

  const featured = useMemo(
    () =>
      toRows(filtered.filter((w) => w.cavatale_rating != null))
        .sort((a, b) => sortByRating(a.wine, b.wine))
        .slice(0, 12),
    [filtered]
  );

  const displayName = profile.display_name?.trim() || t("public.collector");
  const handle = profile.public_handle?.trim();
  const place = [
    profile.city?.trim(),
    profile.country?.trim() ? countryDisplayName(profile.country.trim(), locale) : null,
  ]
    .filter(Boolean)
    .join(", ");
  const [lead, ...moreStories] = stories;

  return (
    <div className="space-y-4">
      <header className="px-1">
        <h1 className="display text-3xl leading-tight text-ink">
          {t("public.cellarOf", { name: displayName })}
        </h1>
        <p className="mt-1 text-sm text-ink-soft">
          {[handle ? `@${handle}` : null, place].filter(Boolean).join(" · ")}
        </p>
        {profile.bio ? <p className="mt-2 text-base text-ink">{profile.bio}</p> : null}
        {wines.length > 0 ? (
          <p className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-sm text-ink-soft">
            <span>
              <strong className="text-ink">{wines.length}</strong> {t("common.bottles")}
            </span>
            {summary.countries > 0 ? (
              <span>
                <strong className="text-ink">{summary.countries}</strong>{" "}
                {t("public.countries")}
              </span>
            ) : null}
            {summary.average != null ? (
              <span>
                {t("public.avgCavatale")}{" "}
                <strong className="text-ink">{formatCavataleRating(summary.average)}</strong>
              </span>
            ) : null}
          </p>
        ) : null}
      </header>

      {lead ? (
        <section className="panel-focus px-4 py-5 sm:px-5">
          <h2 className="micro-label text-[var(--wine)]">{t("public.stories")}</h2>
          <article className="mt-3">
            <h3 className="display text-2xl leading-snug text-ink">
              {lead.kimi_talk_hook?.trim() || lead.name}
            </h3>
            <WineLine wine={lead} withName={Boolean(lead.kimi_talk_hook?.trim())} />
            <p className="mt-3 text-base leading-relaxed text-ink">{lead.kimi_summary}</p>
            <div className="mt-3">
              <StorySources sources={parseKimiPairingsBlob(lead.kimi_pairings).sources} />
            </div>
          </article>
          {moreStories.length > 0 ? (
            <ul className="mt-5 divide-y divide-[var(--line)] border-t border-[var(--line)]">
              {moreStories.map((w) => (
                <li key={w.id} className="py-3 last:pb-0">
                  <h3 className="font-medium text-ink">{w.name}</h3>
                  <WineLine wine={w} />
                  <p className="mt-1.5 text-sm leading-relaxed text-ink-soft line-clamp-3">
                    {w.kimi_talk_hook?.trim() || w.kimi_summary}
                  </p>
                </li>
              ))}
            </ul>
          ) : null}
        </section>
      ) : null}

      {showSignupCta ? (
        <section className="rounded-[12px] border border-[rgba(110,31,44,0.22)] bg-[rgba(110,31,44,0.06)] p-5">
          <h2 className="display text-2xl leading-snug text-ink">{t("public.ctaTitle")}</h2>
          <p className="mt-2 text-base leading-relaxed text-ink-soft">{t("public.ctaBody")}</p>
          <div className="mt-4 flex flex-col gap-2 sm:flex-row">
            <Link
              href="/try"
              className="btn btn-primary min-h-[48px] px-5 text-base"
              onClick={() => track("cta_clicked", { cta: "try", position: "public_cellar" })}
            >
              {t("public.ctaTry")}
            </Link>
            <Link
              href={PUBLIC_SIGNUP_HREF}
              className="btn btn-ghost min-h-[48px] px-5 text-base"
              onClick={() => track("cta_clicked", { cta: "primary", position: "public_cellar" })}
            >
              {t("public.createFree")}
            </Link>
          </div>
        </section>
      ) : null}

      {openTonight.length > 0 ? (
        <section className="panel-quiet px-4 py-4 sm:px-5">
          <h2 className="micro-label text-[var(--wine)]">{t("public.openTonight")}</h2>
          <ul className="mt-3 space-y-3">
            {openTonight.map((pick) => {
              const w = pick.wine;
              const why = formatOpenTonightWhy(pick, t);
              const pairing = w.kimiPairings?.[0];
              return (
                <li key={w.id} className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <h3 className="font-medium text-ink">{w.name}</h3>
                    <DrinkWindowBadge wine={w} />
                  </div>
                  <p className="mt-0.5 text-sm text-ink-soft">
                    {[w.winery, w.vintage].filter(Boolean).join(" · ")}
                  </p>
                  {why ? <p className="mt-1 text-sm text-[var(--wine-deep)]">{why}</p> : null}
                  {pairing ? (
                    <p className="mt-1 text-sm text-ink-soft">
                      {t("stats.openTonightPairing", { dish: pairing })}
                    </p>
                  ) : null}
                </li>
              );
            })}
          </ul>
        </section>
      ) : null}

      {wines.length === 0 ? (
        <p className="panel-quiet p-5 text-base text-ink-soft">{t("public.empty")}</p>
      ) : (
        <section className="panel-quiet space-y-4 p-5">
          <h2 className="display text-2xl text-ink">{t("public.allBottles")}</h2>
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
            role="group"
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
                aria-pressed={mode === id}
                className={[
                  "btn min-h-[44px] px-3 text-sm",
                  mode === id ? "btn-primary" : "btn-ghost",
                ].join(" ")}
                onClick={() => setMode(id)}
              >
                {label}
              </button>
            ))}
          </div>

          {filtered.length === 0 ? (
            <p className="py-6 text-sm text-ink-soft">{t("public.noSearchMatches")}</p>
          ) : mode === "destacados" ? (
            featured.length === 0 ? (
              <p className="py-6 text-sm text-ink-soft">{t("public.noFeatured")}</p>
            ) : (
              <WineRows rows={featured} />
            )
          ) : mode === "tipo" ? (
            <div className="space-y-5">
              {byType.map(([type, list]) => (
                <WineGroup key={type} wines={list} title={wineTypeLabel(dict, type)}>
                  <span
                    className="inline-block h-2 w-2 rounded-full"
                    style={{ background: typeAccent(type) }}
                    aria-hidden
                  />
                </WineGroup>
              ))}
            </div>
          ) : (
            <div className="space-y-5">
              {byCountry.map(([country, list]) => (
                <WineGroup
                  key={country}
                  wines={list}
                  title={
                    country === NO_COUNTRY
                      ? t("public.noCountry")
                      : countryDisplayName(country, locale)
                  }
                >
                  {country !== NO_COUNTRY ? <CountryFlag country={country} size="sm" /> : null}
                </WineGroup>
              ))}
            </div>
          )}
        </section>
      )}

      <p className="px-1 text-sm text-ink-soft">{t("public.pricesHidden")}</p>
    </div>
  );
}

function WineLine({ wine, withName = false }: { wine: PublicWine; withName?: boolean }) {
  return (
    <p className="mt-1 text-sm text-ink-soft">
      {[
        withName ? wine.name : null,
        wine.winery,
        wine.vintage,
        wine.cavatale_rating != null ? `${formatCavataleRating(wine.cavatale_rating)}/5` : null,
      ]
        .filter(Boolean)
        .join(" · ")}
    </p>
  );
}

function WineGroup({
  title,
  wines,
  children,
}: {
  title: string;
  wines: PublicWine[];
  children: ReactNode;
}) {
  return (
    <section>
      <h3 className="mb-2 flex items-center gap-2 text-sm font-medium text-ink">
        {children}
        {title}
        <span className="font-normal text-ink-soft">({wines.length})</span>
      </h3>
      <WineRows rows={toRows(wines)} />
    </section>
  );
}

function WineRows({ rows }: { rows: WineRow[] }) {
  const t = useT();
  const { dict, locale } = useLocale();
  return (
    <ul className="divide-y divide-[var(--line)]">
      {rows.map(({ wine: w, count }) => (
        <li key={w.id} className="flex items-start gap-2.5 py-2.5">
          <CountryFlag country={w.country} size="sm" className="mt-0.5" />
          <div className="min-w-0 flex-1">
            <p className="font-medium text-ink">{w.name}</p>
            <p className="mt-0.5 text-sm text-ink-soft">
              {[
                w.winery,
                w.vintage ?? t("wine.naVintage"),
                w.country.trim() ? countryDisplayName(w.country, locale) : null,
                wineTypeLabel(dict, w.type),
                w.grape,
                count > 1 ? t("public.bottles", { count }) : null,
              ]
                .filter(Boolean)
                .join(" · ")}
            </p>
          </div>
          {w.cavatale_rating != null ? (
            <p className="shrink-0 text-sm font-medium tabular-nums text-ink">
              {formatCavataleRating(w.cavatale_rating)}/5
            </p>
          ) : null}
        </li>
      ))}
    </ul>
  );
}
