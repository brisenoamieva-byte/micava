"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { BrandMark } from "@/components/BrandMark";
import { CurrencySwitcher } from "@/components/CurrencySwitcher";
import { LabelPhotoCapture } from "@/components/LabelPhotoCapture";
import { LanguageSwitcher } from "@/components/LanguageSwitcher";
import { ThinkingIndicator } from "@/components/ThinkingIndicator";
import { StorySources } from "@/components/StorySources";
import { UnsavedBottleFacts } from "@/components/UnsavedBottleFacts";
import {
  DEMO_GRID_COLS,
  DEMO_GRID_ROWS,
  demoCellarWines,
} from "@/data/demo-cellar";
import { useLocale, useT } from "@/lib/i18n";
import { track } from "@/lib/telemetry";
import {
  TRY_SIGNUP_HREF,
  tryResearch,
  tryScanLabel,
  writeTryPending,
} from "@/lib/try-demo";
import type { KimiResearch } from "@/lib/kimi-research";
import type { EncounterDraft, Wine } from "@/lib/types";

function isQuota(err: unknown): boolean {
  return (err as { status?: number } | null)?.status === 429;
}

export function TryExperience() {
  const t = useT();
  const { locale } = useLocale();
  const router = useRouter();
  const [images, setImages] = useState<string[]>([]);
  const [busy, setBusy] = useState<"scan" | "story" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [identity, setIdentity] = useState<EncounterDraft | null>(null);
  const [research, setResearch] = useState<KimiResearch | null>(null);
  const [canRetryStory, setCanRetryStory] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const demo = useMemo(() => demoCellarWines(locale), [locale]);
  const selected = demo.find((wine) => wine.id === selectedId) ?? null;

  useEffect(() => {
    track("try_opened");
  }, []);

  async function onIdentify(urls: string[]) {
    if (busy) return;
    setError(null);
    setResearch(null);
    setIdentity(null);
    setCanRetryStory(false);
    setBusy("scan");
    track("try_scan_started", { images: urls.length });
    try {
      const next = await tryScanLabel(urls, locale);
      track("try_scan_succeeded");
      setIdentity(next);
      await tellStory(next);
    } catch (err) {
      setError(isQuota(err) ? t("try.quota") : t("try.failed"));
    } finally {
      setBusy(null);
    }
  }

  /** Apart from the scan, so a failed story can be tried again as is. */
  async function tellStory(bottle: EncounterDraft) {
    setError(null);
    setCanRetryStory(false);
    setBusy("story");
    try {
      const story = await tryResearch(bottle, locale);
      track("try_story_succeeded");
      setResearch(story);
    } catch (err) {
      setCanRetryStory(!isQuota(err));
      setError(isQuota(err) ? t("try.quota") : t("try.storyFailed"));
    } finally {
      setBusy(null);
    }
  }

  function saveAndSignup() {
    if (!identity || !research) return;
    writeTryPending({ identity, research });
    track("try_cta_signup_clicked", { source: "save" });
    router.push(TRY_SIGNUP_HREF);
  }

  return (
    <main className="grain relative min-h-[100dvh]">
      <div className="relative z-10 mx-auto flex min-h-[100dvh] max-w-3xl flex-col px-5 py-6 sm:px-6">
        <header className="flex items-center justify-between gap-3">
          <BrandMark size="md" />
          <div className="flex items-center gap-2">
            <CurrencySwitcher />
            <LanguageSwitcher compact />
            <Link
              href={TRY_SIGNUP_HREF}
              className="btn btn-primary min-h-[44px] px-3 text-sm"
              onClick={() => track("try_cta_signup_clicked", { source: "header" })}
            >
              {t("try.createCellar")}
            </Link>
          </div>
        </header>

        <h1 className="display mt-8 text-3xl text-ink sm:text-4xl">{t("try.title")}</h1>
        <p className="mt-3 max-w-xl text-base leading-relaxed text-ink-soft">{t("try.lead")}</p>

        <section className="mt-8 rounded-[16px] border border-[var(--line)] bg-[rgba(255,252,247,0.92)] p-4 sm:p-5">
          <h2 className="display text-2xl text-ink">{t("try.scanTitle")}</h2>
          <p className="mt-2 text-sm leading-relaxed text-ink-soft">{t("try.scanLead")}</p>
          <div className="mt-4">
            <LabelPhotoCapture
              images={images}
              onImagesChange={setImages}
              scanning={busy != null}
              onIdentify={(urls) => void onIdentify(urls)}
              identifyLabel={t("try.identify")}
            />
          </div>
          {busy ? (
            <div className="mt-4">
              <ThinkingIndicator
                label={busy === "scan" ? t("ai.readingLabel") : t("ai.researchingStory")}
              />
            </div>
          ) : null}
          {error ? (
            <p className="mt-4 text-sm text-[var(--wine-deep)]" role="alert">
              {error}
            </p>
          ) : null}
          {identity && canRetryStory ? (
            <div className="mt-3">
              <p className="text-sm text-ink">
                {[identity.name, identity.winery].filter(Boolean).join(" · ")}
              </p>
              <button
                type="button"
                className="btn btn-primary mt-3 min-h-[48px] w-full text-base"
                onClick={() => void tellStory(identity)}
              >
                {t("try.retryStory")}
              </button>
            </div>
          ) : null}
          {identity && research ? (
            <article className="mt-5 rounded-[14px] border border-[rgba(110,31,44,0.18)] bg-[rgba(110,31,44,0.04)] p-4">
              <p className="micro-label text-[var(--wine)]">{identity.winery || t("try.yourBottle")}</p>
              <h3 className="display mt-1 text-2xl text-ink">{identity.name}</h3>
              {research.cavataleRating != null ? (
                <p className="mt-1 text-sm text-ink-soft">
                  {t("try.score", { score: research.cavataleRating.toFixed(1) })}
                </p>
              ) : null}
              {research.kimiTalkHook ? (
                <p className="mt-3 text-base leading-relaxed text-ink">{research.kimiTalkHook}</p>
              ) : null}
              {research.kimiSummary && !research.kimiTalkHook ? (
                <p className="mt-3 text-base leading-relaxed text-ink">{research.kimiSummary}</p>
              ) : null}
              {research.kimiCuriosity ? (
                <p className="mt-2 text-sm leading-relaxed text-ink-soft">{research.kimiCuriosity}</p>
              ) : null}
              <div className="mt-3 space-y-3">
                {research.kimiSources?.length ? (
                  <StorySources sources={research.kimiSources} />
                ) : null}
                <UnsavedBottleFacts identity={identity} research={research} />
              </div>
              <button
                type="button"
                className="btn btn-primary mt-4 min-h-[48px] w-full text-base"
                onClick={saveAndSignup}
              >
                {t("try.saveToCellar")}
              </button>
            </article>
          ) : null}
        </section>

        <section className="mt-8 pb-12">
          <h2 className="display text-2xl text-ink">{t("try.demoTitle")}</h2>
          <p className="mt-2 text-sm leading-relaxed text-ink-soft">{t("try.demoLead")}</p>
          <DemoGrid wines={demo} selectedId={selectedId} onSelect={setSelectedId} />
          <ul className="mt-4 space-y-2">
            {demo.map((wine) => (
              <li key={wine.id}>
                <button
                  type="button"
                  className="flex w-full items-center justify-between rounded-[12px] border border-[var(--line)] bg-[rgba(255,252,247,0.9)] px-3 py-3 text-left"
                  onClick={() => setSelectedId(wine.id)}
                >
                  <span>
                    <span className="block text-sm font-medium text-ink">{wine.name}</span>
                    <span className="block text-xs text-ink-soft">
                      {wine.winery} · {wine.slot}
                    </span>
                  </span>
                  <span className="text-sm text-ink">{wine.cavataleRating?.toFixed(1)}</span>
                </button>
              </li>
            ))}
          </ul>
          {selected ? <DemoDetail wine={selected} onClose={() => setSelectedId(null)} /> : null}
        </section>
      </div>
    </main>
  );
}

function DemoGrid({
  wines,
  selectedId,
  onSelect,
}: {
  wines: Wine[];
  selectedId: string | null;
  onSelect: (id: string) => void;
}) {
  const bySlot = new Map(wines.map((wine) => [wine.slot, wine]));
  return (
    <div
      className="mt-4 grid gap-1"
      style={{ gridTemplateColumns: `repeat(${DEMO_GRID_COLS}, minmax(0, 1fr))` }}
    >
      {DEMO_GRID_ROWS.flatMap((row) =>
        Array.from({ length: DEMO_GRID_COLS }, (_, index) => {
          const slot = `${index + 1}${row}`;
          const wine = bySlot.get(slot);
          return (
            <button
              key={slot}
              type="button"
              disabled={!wine}
              onClick={() => wine && onSelect(wine.id)}
              className={`aspect-square rounded-[8px] border text-[10px] ${
                wine
                  ? selectedId === wine.id
                    ? "border-[var(--wine)] bg-[rgba(110,31,44,0.16)] text-ink"
                    : "border-[rgba(110,31,44,0.25)] bg-[rgba(110,31,44,0.08)] text-ink"
                  : "border-[var(--line)] bg-[rgba(255,252,247,0.6)] text-ink-soft"
              }`}
            >
              {wine ? wine.name.slice(0, 8) : slot}
            </button>
          );
        })
      )}
    </div>
  );
}

function DemoDetail({ wine, onClose }: { wine: Wine; onClose: () => void }) {
  const t = useT();
  return (
    <article className="mt-4 rounded-[14px] border border-[var(--line)] bg-[rgba(255,252,247,0.96)] p-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs text-ink-soft">{wine.winery}</p>
          <h3 className="display text-2xl text-ink">{wine.name}</h3>
        </div>
        <button type="button" className="text-sm text-ink-soft" onClick={onClose}>
          {t("common.close")}
        </button>
      </div>
      {wine.cavataleRating != null ? (
        <p className="mt-2 text-sm text-ink-soft">
          {t("try.score", { score: wine.cavataleRating.toFixed(1) })}
        </p>
      ) : null}
      {wine.kimiTalkHook ? <p className="mt-3 text-base text-ink">{wine.kimiTalkHook}</p> : null}
      {wine.kimiSummary ? (
        <p className="mt-2 text-sm leading-relaxed text-ink-soft">{wine.kimiSummary}</p>
      ) : null}
      {wine.kimiCuriosity ? (
        <p className="mt-2 text-sm leading-relaxed text-ink-soft">{wine.kimiCuriosity}</p>
      ) : null}
      {wine.kimiPairings?.length ? (
        <p className="mt-2 text-sm text-ink-soft">
          {t("try.pairing")}: {wine.kimiPairings.join(" · ")}
        </p>
      ) : null}
    </article>
  );
}
