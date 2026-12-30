"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { AiTheaterStatus } from "@/components/AiTheaterStatus";
import { CavataleRatingCard } from "@/components/CavataleRatingCard";
import { LabelPhotoCapture } from "@/components/LabelPhotoCapture";
import { ThinkingIndicator } from "@/components/ThinkingIndicator";
import { StorySources } from "@/components/StorySources";
import { UnsavedBottleFacts } from "@/components/UnsavedBottleFacts";
import {
  assessKimiStoryQuality,
  emptyKimiResearch,
  fillIdentityFromStory,
  type KimiResearch,
} from "@/lib/kimi-research";
import {
  fetchEnrichLabel,
  fetchScanLabel,
  mergeScanPatchIntoDraft,
  scanFieldsToDraftPatch,
} from "@/lib/scan-label";
import type { Encounter, EncounterDraft, WineDraft } from "@/lib/types";
import { useLocale, useT } from "@/lib/i18n";
import { clientCountryCodeHint } from "@/lib/market-geo";
import { shareWineCard } from "@/lib/share-card";
import { buildMesaShareText, shareTextWithImages } from "@/lib/share-wine";
import { track } from "@/lib/telemetry";
import { countryDisplayName, formatCavataleRating } from "@/lib/wines";

type Step = "identify" | "story";

type Props = {
  open: boolean;
  onClose: () => void;
  onSave: (entry: Omit<Encounter, "id" | "at">) => void;
  /** After bitácora save, optionally open Agregar with this identity. */
  onAlsoAddToCava?: (
    draft: WineDraft,
    extras?: {
      labelImageDataUrl?: string | null;
      research?: KimiResearch | null;
    }
  ) => void;
  /** Prefill from another flow (e.g. Agregar → Contar historia sin guardar). */
  prefill?: EncounterDraft | WineDraft | null;
};

const fieldClass =
  "w-full min-h-[44px] rounded-[10px] border border-[var(--line)] bg-[rgba(255,252,247,0.95)] px-3 py-2.5 outline-none focus:border-[rgba(122,36,48,0.45)]";

const emptyIdentity = (): EncounterDraft => ({
  name: "",
  winery: "",
  country: "",
  region: "",
  type: "",
  grape: "",
  aging: "",
  vintage: null,
});

function parseOptionalNumber(value: string): number | null {
  const trimmed = value.trim();
  if (!trimmed) return null;
  const n = Number(trimmed.replace(",", "."));
  return Number.isFinite(n) ? n : null;
}

function toWineDraft(identity: EncounterDraft): WineDraft {
  return {
    name: identity.name,
    winery: identity.winery,
    country: identity.country,
    region: identity.region,
    type: identity.type,
    grape: identity.grape,
    aging: identity.aging,
    vintage: identity.vintage,
    vivino: null,
    price: null,
    purchasePrice: null,
    cellarId: null,
    location: "",
  };
}

function draftToIdentity(
  draft: EncounterDraft | WineDraft | null | undefined
): EncounterDraft {
  if (!draft) return emptyIdentity();
  return {
    name: draft.name ?? "",
    winery: draft.winery ?? "",
    country: draft.country ?? "",
    region: draft.region ?? "",
    type: draft.type ?? "",
    grape: draft.grape ?? "",
    aging: draft.aging ?? "",
    vintage: draft.vintage ?? null,
  };
}

export function EncuentroModal(props: Props) {
  if (!props.open) return null;
  return <EncuentroSheet {...props} />;
}

/** Mounted on open, so every encounter starts from a clean state. */
function EncuentroSheet({
  onClose,
  onSave,
  onAlsoAddToCava,
  prefill = null,
}: Props) {
  const t = useT();
  const { locale } = useLocale();
  const [seeded] = useState(() => draftToIdentity(prefill));
  const hasPrefill = Boolean(seeded.name.trim());
  const [step, setStep] = useState<Step>(hasPrefill ? "story" : "identify");
  const [identity, setIdentity] = useState<EncounterDraft>(seeded);
  const [research, setResearch] = useState<KimiResearch>(emptyKimiResearch);
  const [scanning, setScanning] = useState(false);
  const [enriching, setEnriching] = useState(false);
  const [scanHint, setScanHint] = useState("");
  const [error, setError] = useState("");
  const [kimiLoading, setKimiLoading] = useState(false);
  const [thinHint, setThinHint] = useState(false);
  const [saved, setSaved] = useState(false);
  const [shareHint, setShareHint] = useState<string | null>(null);
  const [imageBusy, setImageBusy] = useState(false);
  const [imageError, setImageError] = useState<string | null>(null);
  const [scanImages, setScanImages] = useState<string[]>([]);
  const scanAbortRef = useRef<AbortController | null>(null);
  const enrichAbortRef = useRef<AbortController | null>(null);
  const researchAbortRef = useRef<AbortController | null>(null);
  /** True only when opened with a named prefill — starts research once. */
  const pendingPrefillStory = useRef(hasPrefill);

  useEffect(() => {
    if (!pendingPrefillStory.current) return;
    if (step !== "story" || !identity.name.trim()) return;
    pendingPrefillStory.current = false;
    void handleResearch(identity);
    // Prefill-only auto-start; scan path calls beginStory itself.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step, identity.name]);

  useEffect(() => {
    return () => {
      scanAbortRef.current?.abort();
      enrichAbortRef.current?.abort();
      researchAbortRef.current?.abort();
    };
  }, []);

  async function handleScanImages(urls: string[]) {
    if (!urls.length || scanning) return;
    setScanning(true);
    setEnriching(false);
    setError("");
    setScanHint("");
    scanAbortRef.current?.abort();
    enrichAbortRef.current?.abort();
    const abort = new AbortController();
    scanAbortRef.current = abort;
    const timeoutId = window.setTimeout(() => abort.abort(), 45_000);
    track("scan_started", { source: "encounter", images: urls.length });

    try {
      const { status, payload } = await fetchScanLabel(
        urls,
        abort.signal,
        locale
      );

      if ((status === 200 || status === 422) && payload.fields) {
        if (status === 200) {
          track("scan_succeeded", {
            source: "encounter",
            confidence: payload.fields.confidence ?? null,
          });
        } else {
          track("scan_failed", { source: "encounter", reason: "low_confidence" });
        }
        const patch = scanFieldsToDraftPatch(payload.fields);
        const merged = mergeScanPatchIntoDraft(
          toWineDraft(identity),
          patch,
          payload.fields.confidence
        );
        const nextIdentity: EncounterDraft = {
          name: merged.name,
          winery: merged.winery,
          country: merged.country,
          region: merged.region,
          type: merged.type,
          grape: merged.grape,
          aging: merged.aging,
          vintage: merged.vintage,
        };
        setIdentity(nextIdentity);
        setScanHint(
          status === 422
            ? t("scan.lowConfidenceReview")
            : payload.fields.confidence === "high"
              ? payload.needsEnrich
                ? t("scan.highConfidenceEnrich")
                : t("scan.storyReadyAfterScan")
              : t("scan.reviewBeforeStory")
        );
        if (status === 422) {
          setError(
            payload.error || t("scan.couldNotIdentify")
          );
        }

        if (status === 200 && payload.needsEnrich && payload.fields.name) {
          const enrichAbort = new AbortController();
          enrichAbortRef.current = enrichAbort;
          setEnriching(true);
          const enrichTimeout = window.setTimeout(
            () => enrichAbort.abort(),
            50_000
          );
          const baseFields = payload.fields;
          void (async () => {
            let ready = nextIdentity;
            try {
              const enriched = await fetchEnrichLabel(
                baseFields,
                payload.enrichHint,
                enrichAbort.signal,
                clientCountryCodeHint()
              );
              if (!enriched || enrichAbort.signal.aborted) return;
              const enrichPatch = scanFieldsToDraftPatch(enriched);
              const next = mergeScanPatchIntoDraft(
                toWineDraft(nextIdentity),
                enrichPatch,
                baseFields.confidence
              );
              ready = {
                name: next.name,
                winery: next.winery,
                country: next.country,
                region: next.region,
                type: next.type,
                grape: next.grape,
                aging: next.aging,
                vintage: next.vintage,
              };
              setIdentity(ready);
              setScanHint(t("scan.storyReadyAfterScan"));
            } catch {
              /* keep vision identity; still offer story */
            } finally {
              window.clearTimeout(enrichTimeout);
              if (enrichAbortRef.current === enrichAbort) {
                enrichAbortRef.current = null;
              }
              setEnriching(false);
              if (!enrichAbort.signal.aborted && ready.name.trim()) {
                beginStory(ready);
              }
            }
          })();
        } else if (status === 200 && nextIdentity.name.trim()) {
          beginStory(nextIdentity);
        }
        return;
      }

      if (status !== 200 || !payload.fields) {
        throw new Error(payload.error || t("scan.failed"));
      }
    } catch (e) {
      if (e instanceof DOMException && e.name === "AbortError") {
        track("scan_failed", { source: "encounter", reason: "aborted" });
        setError(t("scan.scanAborted"));
      } else if (e instanceof TypeError) {
        track("scan_failed", { source: "encounter", reason: "offline" });
        setError(t("scan.scanNoConnection"));
      } else {
        track("scan_failed", { source: "encounter", reason: "error" });
        setError(e instanceof Error ? e.message : t("scan.scanError"));
      }
    } finally {
      window.clearTimeout(timeoutId);
      if (scanAbortRef.current === abort) scanAbortRef.current = null;
      setScanning(false);
    }
  }

  function beginStory(from?: EncounterDraft) {
    const id = from ?? identity;
    if (!id.name.trim()) {
      setError(t("wine.nameRequired"));
      return;
    }
    if (from) setIdentity(from);
    setError("");
    setThinHint(false);
    setResearch(emptyKimiResearch);
    setStep("story");
    // Start research immediately — no second "Contar historia" click.
    void handleResearch(id);
  }

  function goToStory(e?: FormEvent) {
    e?.preventDefault();
    beginStory();
  }

  async function handleResearch(from?: EncounterDraft) {
    const id = from ?? identity;
    if (kimiLoading || !id.name.trim()) return;
    researchAbortRef.current?.abort();
    const abort = new AbortController();
    researchAbortRef.current = abort;
    const timeoutId = window.setTimeout(() => abort.abort(), 110_000);

    setKimiLoading(true);
    setError("");
    setThinHint(false);
    try {
      const countryCode = clientCountryCodeHint();
      const res = await fetch("/api/research-wine", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: "encounter",
          name: id.name.trim(),
          winery: id.winery.trim(),
          country: id.country.trim(),
          region: id.region.trim(),
          type: id.type.trim(),
          grape: id.grape.trim(),
          aging: id.aging.trim(),
          vintage: id.vintage,
          vivino: research.kimiVivino,
          kimiVivino: research.kimiVivino,
          cavataleRating: research.cavataleRating,
          cavataleEvidence: research.cavataleEvidence,
          locale,
          ...(countryCode ? { countryCode } : {}),
        }),
        signal: abort.signal,
      });
      const raw = await res.text();
      let payload: {
        error?: string;
        research?: KimiResearch;
        thinStory?: boolean;
      } = {};
      try {
        payload = JSON.parse(raw) as typeof payload;
      } catch {
        throw new Error(t("scan.unexpectedFormat"));
      }
      if (!res.ok || !payload.research) {
        if (res.status === 429) {
          throw new Error(t("scan.tooManyRequests"));
        }
        throw new Error(payload.error || t("scan.couldNotTellStory"));
      }
      setResearch(payload.research);
      setIdentity((prev) => fillIdentityFromStory(prev, payload.research));
      const quality = assessKimiStoryQuality(payload.research);
      const thin = Boolean(payload.thinStory) || quality.thin;
      setThinHint(thin && Boolean(payload.research.kimiSources?.length));
      track("story_generated", { source: "encounter", thin });
    } catch (e) {
      if (e instanceof DOMException && e.name === "AbortError") {
        setError(t("scan.researchAborted"));
      } else if (e instanceof TypeError) {
        setError(t("scan.researchNoConnection"));
      } else {
        setError(e instanceof Error ? e.message : t("scan.researchError"));
      }
    } finally {
      window.clearTimeout(timeoutId);
      if (researchAbortRef.current === abort) researchAbortRef.current = null;
      setKimiLoading(false);
    }
  }

  const hasStory = Boolean(
    research.kimiSummary || research.kimiCuriosity || research.kimiTalkHook
  );

  async function handleShareWhatsapp() {
    track("share_clicked", { kind: "mesa", source: "encounter" });
    const text = buildMesaShareText(
      {
        name: identity.name.trim(),
        winery: identity.winery.trim(),
        vintage: identity.vintage,
        cavataleRating: research.cavataleRating,
        kimiTalkHook: research.kimiTalkHook,
        kimiCuriosity: research.kimiCuriosity,
        kimiPairings: research.kimiPairings,
        slot: null,
      },
      locale
    );
    const result = await shareTextWithImages({
      text,
      title: identity.name.trim(),
      images: scanImages,
    });
    if (result === "copied" || result === "text-only") {
      setShareHint(
        result === "text-only"
          ? t("scan.sharePhotoMissing")
          : t("common.copied")
      );
      window.setTimeout(() => setShareHint(null), 2500);
    }
  }

  async function handleShareCard() {
    if (imageBusy || !identity.name.trim()) return;
    setImageBusy(true);
    setImageError(null);
    track("share_clicked", { kind: "card", source: "encounter" });
    const text = buildMesaShareText(
      {
        name: identity.name.trim(),
        winery: identity.winery.trim(),
        vintage: identity.vintage,
        cavataleRating: research.cavataleRating,
        kimiTalkHook: research.kimiTalkHook,
        kimiCuriosity: research.kimiCuriosity,
        kimiPairings: research.kimiPairings,
        slot: null,
      },
      locale
    );
    const result = await shareWineCard(
      {
        name: identity.name.trim(),
        winery: identity.winery.trim(),
        vintage: identity.vintage,
        hook: research.kimiTalkHook ?? "",
        curiosity: research.kimiCuriosity ?? "",
        pairing: research.kimiPairings?.[0] ?? "",
        rating: research.cavataleRating,
        locale: locale === "es" ? "es" : "en",
        format: "feed",
      },
      { text, title: identity.name.trim() }
    );
    if (result === "failed") {
      setImageError(t("wine.shareImageFailed"));
    } else if (result !== "cancelled") {
      track("share_card_created", { source: "encounter", outcome: result });
      if (result === "downloaded") {
        setShareHint(t("wine.shareImageDownloaded"));
        window.setTimeout(() => setShareHint(null), 2500);
      }
    }
    setImageBusy(false);
  }

  function handleSave(alsoAdd: boolean) {
    if (saved) return;
    if (!hasStory) {
      setError(t("scan.tellStoryFirst"));
      return;
    }
    onSave({
      wineId: null,
      name: identity.name.trim(),
      winery: identity.winery.trim(),
      country: identity.country.trim(),
      region: identity.region.trim(),
      type: identity.type.trim(),
      grape: identity.grape.trim(),
      aging: identity.aging.trim(),
      vintage: identity.vintage,
      cavataleRating: research.cavataleRating,
      cavataleParts: research.cavataleParts,
      cavataleEvidence: research.cavataleEvidence,
      kimiSummary: research.kimiSummary,
      kimiCuriosity: research.kimiCuriosity,
      kimiTalkHook: research.kimiTalkHook,
      kimiPairings: research.kimiPairings,
      kimiPairingNote: research.kimiPairingNote,
      kimiSources: research.kimiSources ?? null,
      kimiCheckedAt: research.kimiCheckedAt,
      kimiConfidence: research.kimiConfidence,
      place: null,
      note: null,
    });
    setSaved(true);
    if (alsoAdd && onAlsoAddToCava) {
      onAlsoAddToCava(
        {
          ...toWineDraft(identity),
          price: research.kimiPrice,
          vivino: research.kimiVivino,
        },
        {
          labelImageDataUrl: scanImages[0] ?? null,
          research,
        }
      );
    } else {
      onClose();
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-[rgba(20,18,16,0.45)] p-0 sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="encuentro-title"
      onClick={onClose}
    >
      <div
        className="panel max-h-[92dvh] w-full max-w-lg overflow-y-auto rounded-t-[18px] p-4 sm:rounded-[14px] sm:p-5"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-start justify-between gap-3">
          <div>
            <p className="micro-label text-[var(--wine)]">
              {t("cava.scanBottle")}
            </p>
            <h2 id="encuentro-title" className="display mt-1 text-2xl text-ink">
              {step === "identify"
                ? t("scan.whatBottle")
                : t("scan.theStory")}
            </h2>
            <p className="mt-1 text-sm text-ink-soft">
              {step === "identify"
                ? t("scan.identifySubtitle")
                : t("scan.storySubtitle")}
            </p>
          </div>
          <button
            type="button"
            className="btn btn-ghost min-h-[40px] px-3 text-sm"
            onClick={onClose}
          >
            {t("common.close")}
          </button>
        </div>

        {error ? (
          <p className="mb-3 text-sm text-[var(--wine)]" role="alert">
            {error}
          </p>
        ) : null}

        {step === "identify" ? (
          <form className="space-y-3" onSubmit={goToStory}>
            <LabelPhotoCapture
              images={scanImages}
              onImagesChange={setScanImages}
              scanning={scanning}
              onIdentify={(urls) => void handleScanImages(urls)}
            />
            {scanHint ? (
              <p className="text-xs text-ink-soft">
                {enriching && !scanHint.includes(t("scan.confirmingShort").slice(0, 8))
                  ? `${scanHint} · ${t("scan.confirmingShort")}`
                  : scanHint}
              </p>
            ) : enriching ? (
              <p className="text-xs text-ink-soft">{t("scan.confirmingMarket")}</p>
            ) : null}

            <p className="text-center text-xs text-ink-soft">{t("scan.orWriteName")}</p>

            <label className="block">
              <span className="micro-label mb-1 block text-ink-soft">
                {t("wine.name")} *
              </span>
              <input
                className={fieldClass}
                value={identity.name}
                onChange={(e) =>
                  setIdentity((prev) => ({ ...prev, name: e.target.value }))
                }
                placeholder={t("scan.namePlaceholder")}
                required
                autoComplete="off"
              />
            </label>
            <label className="block">
              <span className="micro-label mb-1 block text-ink-soft">
                {t("wine.winery")}
              </span>
              <input
                className={fieldClass}
                value={identity.winery}
                onChange={(e) =>
                  setIdentity((prev) => ({ ...prev, winery: e.target.value }))
                }
                placeholder={t("common.optional")}
                autoComplete="off"
              />
            </label>
            <div className="grid grid-cols-2 gap-2">
              <label className="block">
                <span className="micro-label mb-1 block text-ink-soft">
                  {t("wine.country")}
                </span>
                <input
                  className={fieldClass}
                  value={identity.country}
                  placeholder={t("common.optional")}
                  onChange={(e) =>
                    setIdentity((prev) => ({
                      ...prev,
                      country: e.target.value,
                    }))
                  }
                />
              </label>
              <label className="block">
                <span className="micro-label mb-1 block text-ink-soft">
                  {t("wine.year")}
                </span>
                <input
                  className={fieldClass}
                  inputMode="numeric"
                  value={identity.vintage ?? ""}
                  onChange={(e) =>
                    setIdentity((prev) => ({
                      ...prev,
                      vintage: parseOptionalNumber(e.target.value),
                    }))
                  }
                  placeholder="—"
                />
              </label>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <label className="block">
                <span className="micro-label mb-1 block text-ink-soft">
                  {t("wine.type")}
                </span>
                <input
                  className={fieldClass}
                  value={identity.type}
                  placeholder={t("common.optional")}
                  onChange={(e) =>
                    setIdentity((prev) => ({ ...prev, type: e.target.value }))
                  }
                />
              </label>
              <label className="block">
                <span className="micro-label mb-1 block text-ink-soft">
                  {t("wine.region")}
                </span>
                <input
                  className={fieldClass}
                  value={identity.region}
                  onChange={(e) =>
                    setIdentity((prev) => ({ ...prev, region: e.target.value }))
                  }
                />
              </label>
            </div>
            <label className="block">
              <span className="micro-label mb-1 block text-ink-soft">
                {t("wine.grape")}
              </span>
              <input
                className={fieldClass}
                value={identity.grape}
                onChange={(e) =>
                  setIdentity((prev) => ({ ...prev, grape: e.target.value }))
                }
                placeholder={t("common.optional")}
              />
            </label>

            <button
              type="submit"
              className="btn btn-primary min-h-[48px] w-full text-base disabled:opacity-60"
              disabled={kimiLoading}
            >
              {t("wine.tellStory")}
            </button>
          </form>
        ) : null}

        {step === "story" ? (
          <div className="space-y-4">
            <div className="sticky top-0 z-10 -mx-4 border-b border-[var(--line)] bg-[var(--surface)] px-4 py-2.5 sm:static sm:mx-0 sm:rounded-[10px] sm:border sm:border-[var(--line)] sm:bg-[rgba(255,252,247,0.55)] sm:px-3">
              <div className="flex items-start justify-between gap-3">
                <p className="font-medium text-ink">{identity.name}</p>
                {research.cavataleRating != null ? (
                  <p className="display shrink-0 text-2xl leading-none tabular-nums text-ink">
                    {formatCavataleRating(research.cavataleRating)}
                    <span className="ml-1.5 align-middle font-sans text-[11px] font-normal uppercase tracking-[0.14em] text-ink-soft">
                      {t("wine.rating")}
                    </span>
                  </p>
                ) : null}
              </div>
              <p className="text-xs text-ink-soft">
                {[
                  identity.winery,
                  identity.vintage,
                  countryDisplayName(identity.country, locale),
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </p>
              <button
                type="button"
                className="mt-1 text-xs text-ink-soft underline-offset-2 hover:underline"
                onClick={() => setStep("identify")}
              >
                {t("scan.fixIdentity")}
              </button>
            </div>

            <div className={hasStory ? "discovery-stage" : undefined}>
              {!hasStory && !kimiLoading ? (
                <div>
                  <h3 className="display text-[1.65rem] leading-tight text-ink">
                    {t("wine.whatStory")}
                  </h3>
                  <button
                    type="button"
                    className="btn btn-primary mt-4 min-h-[48px] w-full text-base disabled:opacity-60"
                    disabled={kimiLoading}
                    onClick={() => void handleResearch()}
                  >
                    {t("wine.tellWineStory")}
                  </button>
                </div>
              ) : null}

              <AiTheaterStatus active={kimiLoading} className="mt-2" />

              {hasStory ? (
                <div className="mt-2 space-y-4">
                  <p className="micro-label text-[var(--wine)]">
                    {t("scan.thisBottle")}
                  </p>
                  {research.kimiTalkHook ? (
                    <div className="tale-hook">
                      <p className="tale-hook-label micro-label">
                        {t("wine.talkHook")}
                      </p>
                      <p className="display mt-2 text-[1.45rem] leading-snug sm:text-[1.6rem]">
                        {research.kimiTalkHook}
                      </p>
                    </div>
                  ) : null}
                  {research.kimiSummary ? (
                    <div>
                      <p className="micro-label text-ink-soft">
                        {t("wine.story")}
                      </p>
                      <p className="mt-1.5 text-base leading-relaxed text-ink">
                        {research.kimiSummary}
                      </p>
                    </div>
                  ) : null}
                  {research.kimiCuriosity ? (
                    <p className="text-base leading-relaxed text-ink-soft">
                      {research.kimiCuriosity}
                    </p>
                  ) : null}
                  <StorySources sources={research.kimiSources} story={research.kimiSummary} />
                  <UnsavedBottleFacts identity={identity} research={research} />
                  {research.cavataleRating != null ? (
                    <CavataleRatingCard
                      rating={research.cavataleRating}
                      parts={research.cavataleParts}
                      evidence={research.cavataleEvidence}
                    />
                  ) : null}
                  {thinHint ? (
                    <p className="text-sm text-ink-soft">
                      {t("scan.thinStoryHint")}
                    </p>
                  ) : null}

                  <button
                    type="button"
                    className="btn btn-primary min-h-[52px] w-full text-base"
                    onClick={() => void handleShareWhatsapp()}
                  >
                    {shareHint ?? t("scan.shareWhatsappFirst")}
                  </button>
                  <button
                    type="button"
                    className="btn btn-ghost min-h-[48px] w-full text-base disabled:opacity-60"
                    disabled={imageBusy}
                    onClick={() => void handleShareCard()}
                  >
                    {imageBusy ? t("wine.shareImagePreparing") : t("wine.shareImage")}
                  </button>
                  {imageError ? (
                    <p className="text-sm text-[var(--wine)]" role="alert">
                      {imageError}
                    </p>
                  ) : null}
                  <button
                    type="button"
                    className="btn btn-ghost min-h-[48px] w-full text-base disabled:opacity-60"
                    disabled={saved}
                    onClick={() => handleSave(false)}
                  >
                    {t("scan.saveToBitacora")}
                  </button>
                  {onAlsoAddToCava ? (
                    <button
                      type="button"
                      className="btn btn-ghost min-h-[48px] w-full text-base disabled:opacity-60"
                      disabled={saved}
                      onClick={() => handleSave(true)}
                    >
                      {t("scan.saveAndAdd")}
                    </button>
                  ) : null}

                  <button
                    type="button"
                    className="min-h-[44px] text-sm text-ink-soft underline-offset-2 hover:text-ink hover:underline disabled:opacity-60"
                    disabled={kimiLoading}
                    onClick={() => void handleResearch()}
                  >
                    {kimiLoading ? (
                      <ThinkingIndicator
                        tone="wine"
                        size="sm"
                        label={t("wine.telling")}
                      />
                    ) : (
                      t("wine.retellQuiet")
                    )}
                  </button>
                </div>
              ) : null}
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}
