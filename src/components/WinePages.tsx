"use client";

import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";
import { BrandMark } from "@/components/BrandMark";
import { CavataleRatingCard } from "@/components/CavataleRatingCard";
import { LanguageSwitcher } from "@/components/LanguageSwitcher";
import { WINE_PAGES, WINE_PHOTO_SIZE, winePageLabel, type WinePage } from "@/data/wine-pages";
import { useLocale } from "@/lib/i18n";
import { track } from "@/lib/telemetry";
import { formatCavataleRating } from "@/lib/wines";

function Shell({ children }: { children: ReactNode }) {
  return (
    <main className="grain relative min-h-screen min-h-[100dvh]">
      <div className="relative z-10 mx-auto max-w-2xl px-5 pb-12 pt-[max(1.5rem,env(safe-area-inset-top))]">
        <header className="mb-6 flex items-center justify-between gap-3">
          <BrandMark size="sm" />
          <LanguageSwitcher compact />
        </header>
        {children}
      </div>
    </main>
  );
}

function WineLinks({ wines }: { wines: readonly WinePage[] }) {
  const { locale } = useLocale();
  return (
    <ul className="mt-4 space-y-3">
      {wines.map((w) => (
        <li key={w.slug}>
          <Link
            href={`/w/${w.slug}`}
            className="flex items-center gap-4 rounded-[10px] border border-[var(--line)] p-3 hover:border-[var(--wine)]"
          >
            <Image
              src={w.photo}
              alt=""
              {...WINE_PHOTO_SIZE}
              sizes="72px"
              className="h-[90px] w-[72px] shrink-0 rounded-[8px] object-cover"
            />
            <span className="min-w-0">
              <span className="display block text-lg leading-snug text-ink">
                {w[locale].title}
              </span>
              <span className="mt-1 block text-sm text-ink-soft">
                {winePageLabel(w)} · {formatCavataleRating(w.rating)}/5
              </span>
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

export function WineIndexView() {
  const { t } = useLocale();
  return (
    <Shell>
      <h1 className="display text-3xl text-ink">{t("winePage.indexTitle")}</h1>
      <p className="mt-3 text-base leading-relaxed text-ink-soft">{t("winePage.indexLead")}</p>
      <WineLinks wines={WINE_PAGES} />
    </Shell>
  );
}

export function WinePageView({ wine }: { wine: WinePage }) {
  const { locale, t } = useLocale();
  const text = wine[locale];
  const facts = [
    ["grapes", text.grapes],
    ["aging", text.aging],
    ["drink", text.drink],
    ["pairing", text.pairing],
  ] as const;
  const reviewed = new Date(`${wine.reviewedAt}T12:00:00Z`).toLocaleDateString(
    locale === "es" ? "es-MX" : "en-US",
    { year: "numeric", month: "long", day: "numeric", timeZone: "UTC" }
  );

  return (
    <Shell>
      <article>
        <p className="text-sm text-ink-soft">{winePageLabel(wine)}</p>
        <h1 className="display mt-1 text-4xl leading-tight text-ink">{text.title}</h1>
        <p className="mt-2 text-sm text-ink-soft">{text.place}</p>

        <Image
          src={wine.photo}
          alt={text.photoAlt}
          {...WINE_PHOTO_SIZE}
          sizes="(max-width: 640px) 100vw, 420px"
          priority
          className="mt-5 h-auto w-full max-w-[420px] rounded-[12px]"
        />

        <section className="mt-6 space-y-4 text-base leading-relaxed text-ink">
          {text.story.map((p) => (
            <p key={p}>{p}</p>
          ))}
        </section>

        <div className="mt-8">
          <CavataleRatingCard rating={wine.rating} parts={wine.parts} />
        </div>

        <dl className="mt-6 divide-y divide-[var(--line)] border-y border-[var(--line)]">
          {facts.map(([key, value]) => (
            <div key={key} className="flex flex-col gap-1 py-3 sm:flex-row sm:gap-4">
              <dt className="shrink-0 text-sm text-ink-soft sm:w-36">{t(`winePage.${key}`)}</dt>
              <dd className="text-base text-ink">{value}</dd>
            </div>
          ))}
        </dl>

        <p className="mt-4 text-sm leading-relaxed text-ink-soft">
          {t("winePage.sources", { sources: text.sources })}{" "}
          {t("winePage.reviewed", { date: reviewed })}
        </p>
      </article>

      <section className="mt-10 rounded-[12px] border border-[var(--line)] p-5">
        <h2 className="display text-2xl text-ink">{t("winePage.ctaTitle")}</h2>
        <p className="mt-2 text-base leading-relaxed text-ink-soft">{t("winePage.ctaBody")}</p>
        <Link
          href="/try"
          className="btn btn-primary mt-4 min-h-[48px] w-full text-base sm:w-auto"
          onClick={() => track("cta_clicked", { cta: "try", position: "public_page" })}
        >
          {t("winePage.ctaButton")}
        </Link>
      </section>

      <nav className="mt-10" aria-label={t("winePage.more")}>
        <h2 className="display text-2xl text-ink">{t("winePage.more")}</h2>
        <WineLinks wines={WINE_PAGES.filter((w) => w.slug !== wine.slug)} />
      </nav>
    </Shell>
  );
}
