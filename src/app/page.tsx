"use client";

import { useEffect, useMemo } from "react";
import Link from "next/link";
import { BrandMark } from "@/components/BrandMark";
import { BrandWordmark } from "@/components/BrandWordmark";
import { LandingProductPreview } from "@/components/LandingProductPreview";
import { CurrencySwitcher } from "@/components/CurrencySwitcher";
import { LanguageSwitcher } from "@/components/LanguageSwitcher";
import { useAuth } from "@/lib/auth-store";
import { useCellar } from "@/lib/cellar-store";
import { useT } from "@/lib/i18n";
import { useMoney } from "@/lib/money-provider";
import { track } from "@/lib/telemetry";
import { cellarStats } from "@/lib/wines";

const CONTACT_EMAIL = "brisenoamieva@gmail.com";
const INSTAGRAM_URL = "https://www.instagram.com/cavatale_com/";

export default function HomePage() {
  const t = useT();
  const { user, ready } = useAuth();
  const { wines } = useCellar();
  const { format, priceOf } = useMoney();
  const stats = cellarStats(wines);
  const cellarValue = useMemo(
    () => wines.reduce((sum, wine) => sum + (priceOf(wine) ?? 0), 0),
    [wines, priceOf]
  );
  const loggedIn = Boolean(user);

  useEffect(() => {
    track("landing_view");
  }, []);

  const steps = [
    {
      n: "01",
      title: t("landing.step1Title"),
      body: t("landing.step1Body"),
      scene: "scan" as const,
    },
    {
      n: "02",
      title: t("landing.step2Title"),
      body: t("landing.step2Body"),
      scene: "story" as const,
    },
    {
      n: "03",
      title: t("landing.step3Title"),
      body: t("landing.step3Body"),
      scene: "map" as const,
    },
  ];

  return (
    <main className="grain relative min-h-screen min-h-[100dvh]">
      <div className="relative z-10 mx-auto flex min-h-[100dvh] max-w-6xl flex-col px-5 pb-10 pt-[max(2rem,env(safe-area-inset-top))] sm:px-6 md:px-10">
        <header className="fade-up flex min-w-0 items-center justify-between gap-3">
          <BrandMark size="md" className="min-w-0" />
          <div className="flex shrink-0 items-center gap-2">
            <CurrencySwitcher />
            <div className="max-sm:hidden">
              <LanguageSwitcher compact />
            </div>
            {ready && loggedIn ? (
              <Link href="/cava" className="btn btn-ghost min-h-[44px] px-4 text-sm">
                {t("landing.myCellar")}
              </Link>
            ) : (
              <>
                <Link
                  href="/login"
                  className="btn btn-ghost min-h-[44px] px-4 text-sm"
                  onClick={() => track("cta_clicked", { cta: "signin", position: "header" })}
                >
                  {t("landing.enter")}
                </Link>
                <div className="max-sm:hidden">
                  <Link
                    href="/registro"
                    className="btn btn-primary min-h-[44px] px-4 text-sm"
                    onClick={() => track("cta_clicked", { cta: "invite", position: "header" })}
                  >
                    {t("landing.createCellar")}
                  </Link>
                </div>
              </>
            )}
          </div>
        </header>

        <section className="relative flex flex-1 flex-col justify-center py-10 sm:py-14 md:py-16">
          <div className="grid items-center gap-10 md:grid-cols-[minmax(0,1.05fr)_minmax(0,0.95fr)] md:gap-8 lg:gap-12">
            <div className="relative max-w-xl">
              <h1 className="fade-up display max-w-lg text-4xl leading-tight text-ink sm:text-5xl">
                {t("landing.heroTitle")}
              </h1>
              <p className="fade-up-delay mt-5 max-w-lg text-base leading-relaxed text-ink-soft sm:mt-6 sm:text-lg md:text-[1.25rem] md:leading-snug">
                {t("landing.hero")}
              </p>

              <div className="fade-up-delay-2 mt-8 flex flex-col items-start gap-3 sm:mt-10 sm:flex-row sm:flex-wrap sm:items-center sm:gap-4">
                <Link
                  href={loggedIn ? "/cava" : "/registro"}
                  className="btn btn-primary min-h-[48px] w-full text-base sm:w-auto"
                  onClick={() =>
                    track("cta_clicked", { cta: "primary", position: "hero", loggedIn })
                  }
                >
                  {loggedIn ? t("landing.openMyCellar") : t("landing.startFree")}
                </Link>
                {!loggedIn ? (
                  <Link
                    href="/login"
                    className="text-sm text-[#4f4a43] underline-offset-2 hover:underline"
                    onClick={() => track("cta_clicked", { cta: "signin", position: "hero" })}
                  >
                    {t("landing.haveAccount")}
                  </Link>
                ) : (
                  <p className="text-sm text-[#4f4a43]">
                    {t("landing.bottlesValue", {
                      bottles: stats.bottles,
                      value: format(cellarValue),
                    })}
                  </p>
                )}
              </div>
              <p className="fade-up-delay-2 mt-4 max-w-md text-xs leading-relaxed text-ink-soft sm:text-[13px]">
                {t("landing.clarityNote")}
              </p>
            </div>

            <div className="fade-up-delay landing-hero-stage relative flex justify-center md:justify-end">
              <div
                className="pointer-events-none absolute inset-y-[-8%] right-[-6%] hidden w-[70%] md:block"
                aria-hidden
              >
                <div className="hero-silhouette h-full w-full opacity-70" />
              </div>
              <LandingProductPreview
                scene="story"
                size="hero"
                className="landing-phone-float relative z-10"
              />
            </div>
          </div>
        </section>
      </div>

      <section
        id="como"
        className="relative z-10 border-t border-[var(--line)] bg-[rgba(250,249,245,0.45)]"
      >
        <div className="mx-auto max-w-6xl px-5 py-16 sm:px-6 sm:py-20 md:px-10">
          <p className="text-[11px] uppercase tracking-[0.18em] text-ink-soft">
            {t("landing.howTitle")}
          </p>
          <h2 className="display mt-2 max-w-lg text-3xl text-ink sm:text-4xl">
            {t("landing.howHeadline")}
          </h2>
          <p className="mt-3 max-w-lg text-sm leading-relaxed text-ink-soft sm:text-base">
            {t("landing.howLead")}
          </p>

          <ol className="mt-12 grid grid-cols-1 gap-12 sm:mt-14 sm:grid-cols-3 sm:grid-rows-[auto_auto_auto_auto] sm:gap-x-8 sm:gap-y-5">
            {steps.map((step) => (
              <li
                key={step.n}
                className="min-w-0 sm:row-span-4 sm:grid sm:grid-rows-subgrid"
              >
                <p className="display text-4xl leading-none text-[var(--wine)] sm:text-5xl">
                  {step.n}
                </p>
                <h3 className="mt-4 text-lg font-medium text-ink sm:mt-0">
                  {step.title}
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-ink-soft sm:mt-0">
                  {step.body}
                </p>
                <div className="mt-5 w-full self-start sm:mt-0">
                  <LandingProductPreview scene={step.scene} size="step" />
                </div>
              </li>
            ))}
          </ol>

          <div className="mt-14 flex flex-col items-start gap-3 sm:flex-row sm:items-center sm:gap-5">
            <Link
              href={loggedIn ? "/cava" : "/registro"}
              className="btn btn-primary min-h-[48px] w-full text-base sm:w-auto"
              onClick={() =>
                track("cta_clicked", { cta: "primary", position: "how", loggedIn })
              }
            >
              {loggedIn ? t("landing.openMyCellar") : t("landing.startFree")}
            </Link>
            <p className="max-w-md text-sm leading-relaxed text-ink-soft">
              {t("landing.clarityNote")}
            </p>
          </div>
        </div>
      </section>

      <footer className="relative z-10 border-t border-[var(--line)] px-5 py-8 pb-[max(2rem,env(safe-area-inset-bottom))] sm:px-6 md:px-10">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 text-sm text-ink-soft">
          <BrandWordmark size="sm" />
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
            <div className="sm:hidden">
              <LanguageSwitcher compact />
            </div>
            <div className="sm:hidden">
              <CurrencySwitcher />
            </div>
            <Link href="/w" className="underline-offset-2 hover:text-ink hover:underline">
              {t("landing.footerStories")}
            </Link>
            <a
              href={INSTAGRAM_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="underline-offset-2 hover:text-ink hover:underline"
            >
              {t("landing.footerInstagram")}
            </a>
            <a
              href={`mailto:${CONTACT_EMAIL}`}
              className="underline-offset-2 hover:text-ink hover:underline"
            >
              {t("landing.footerContact")}
            </a>
            <Link
              href="/privacidad"
              className="underline-offset-2 hover:text-ink hover:underline"
            >
              {t("landing.footerPrivacy")}
            </Link>
            <Link
              href="/terminos"
              className="underline-offset-2 hover:text-ink hover:underline"
            >
              {t("landing.footerTerms")}
            </Link>
            <p>cavatale.com</p>
          </div>
        </div>
      </footer>
    </main>
  );
}
