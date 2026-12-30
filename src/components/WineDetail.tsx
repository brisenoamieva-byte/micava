"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import type { Wine } from "@/lib/types";
import { CountryFlag } from "@/components/CountryFlag";
import { parseGrapes } from "@/lib/grapes";
import {
  isThinKimiStory,
  normalizeUserCorrectionNote,
  type KimiResearch,
} from "@/lib/kimi-research";
import { resolveLabelImageUrl } from "@/lib/label-image";
import { resolvePairingsForWine } from "@/lib/pairings";
import { formatCheckedAt } from "@/lib/rating-verify";
import { formatCavataleRating, resolvePriceCurrency, typeAccent } from "@/lib/wines";
import { useMoney } from "@/lib/money-provider";
import { DrinkWindowBadge } from "@/components/DrinkWindowBadge";
import { StorySources } from "@/components/StorySources";
import { computeDrinkWindow, drinkStatus } from "@/lib/drink-window";
import { shareWineCard } from "@/lib/share-card";
import {
  buildMesaShareText,
  buildWineShareText,
  shareTextWithImages,
} from "@/lib/share-wine";
import { track } from "@/lib/telemetry";
import { useLocale, useT, wineTypeLabel } from "@/lib/i18n";
import { clientCountryCodeHint } from "@/lib/market-geo";
import { AiTheaterStatus } from "@/components/AiTheaterStatus";
import { CavataleRatingCard } from "@/components/CavataleRatingCard";
import { ThinkingIndicator } from "@/components/ThinkingIndicator";
import { readLocal, writeLocal } from "@/lib/use-browser-state";

const STORY_INVITE_KEY = "micava.storyWow.invite";

type Props = {
  wine: Wine | null;
  onBack?: () => void;
  backLabel?: string;
  /** When true, skip internal back link (parent sticky bar handles it). */
  embeddedInSheet?: boolean;
  onEdit?: (wine: Wine) => void;
  onRemove?: (wine: Wine) => void;
  onOpened?: (wine: Wine) => void;
  onSaveKimiResearch?: (wine: Wine, research: KimiResearch) => number | void;
  /** Persist owner dispute note (feedback only, not truth). */
  onSaveKimiUserNote?: (wine: Wine, note: string | null) => number | void;
  onApplyKimiResearch?: (
    wine: Wine,
    fields: { vivino?: boolean; price?: boolean }
  ) => number | void;
  /** Persist price-only verify result (no story/rating refresh). */
  onSaveVerifiedPrice?: (
    wine: Wine,
    result: {
      amount: number;
      currency: string;
      source?: "local" | "international" | "research" | null;
      confidence?: "confirmed" | "likely" | "uncertain" | null;
      notes?: string | null;
    }
  ) => number | void;
  onMove?: (wine: Wine) => void;
  /** Jump to map and pulse this bottle’s slot. */
  onLocate?: (wine: Wine) => void;
  /** Furniture name, so the slot reads “Bar · 4A”. */
  placeName?: string | null;
  /** After story wow — invite a friend to Cavatale. */
  onInviteFriend?: () => void;
};

export function WineDetail(props: Props) {
  return <WineDetailView key={props.wine?.id ?? ""} {...props} />;
}

/** Keyed by wine, so switching bottles starts from a clean detail. */
function WineDetailView({
  wine,
  onBack,
  backLabel = "",
  embeddedInSheet = false,
  onEdit,
  onRemove,
  onOpened,
  onSaveKimiResearch,
  onSaveKimiUserNote,
  onApplyKimiResearch,
  onSaveVerifiedPrice,
  onMove,
  onLocate,
  onInviteFriend,
  placeName = null,
}: Props) {
  const t = useT();
  const { dict, locale } = useLocale();
  const uiLocale = locale === "es" ? "es" : "en";
  const confidenceText = (value: string | null | undefined) =>
    value === "confirmed"
      ? t("wine.confidenceConfirmed")
      : value === "likely"
        ? t("wine.confidenceLikely")
        : value === "uncertain"
          ? t("wine.confidenceUncertain")
          : null;
  const checkedAt = (iso: string | null) =>
    formatCheckedAt(iso, uiLocale, t("wine.checkedNever"));
  const { format, original } = useMoney();
  const [shareHint, setShareHint] = useState<string | null>(null);
  const [imageBusy, setImageBusy] = useState(false);
  const [imageError, setImageError] = useState<string | null>(null);
  const [kimiLoading, setKimiLoading] = useState(false);
  const [kimiError, setKimiError] = useState("");
  const [researchJustDone, setResearchJustDone] = useState(false);
  const [thinStoryHint, setThinStoryHint] = useState(false);
  const [applyHint, setApplyHint] = useState<string | null>(null);
  const [priceVerifyLoading, setPriceVerifyLoading] = useState(false);
  const [priceVerifyError, setPriceVerifyError] = useState("");
  const [resolvedLabel, setResolvedLabel] = useState<{
    path: string;
    url: string | null;
  } | null>(null);
  const labelPath = wine?.labelImageUrl ?? null;
  const labelSrc =
    labelPath && resolvedLabel?.path === labelPath ? resolvedLabel.url : null;
  const [correctionOpen, setCorrectionOpen] = useState(false);
  const [correctionDraft, setCorrectionDraft] = useState(
    wine?.kimiUserNote ?? ""
  );
  const [correctionError, setCorrectionError] = useState("");
  const [showMore, setShowMore] = useState(false);
  const [showInviteNudge, setShowInviteNudge] = useState(false);
  const researchAbortRef = useRef<AbortController | null>(null);
  const priceVerifyAbortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    return () => {
      researchAbortRef.current?.abort();
      priceVerifyAbortRef.current?.abort();
    };
  }, []);

  useEffect(() => {
    if (!labelPath) return;
    let cancelled = false;
    void resolveLabelImageUrl(labelPath).then((url) => {
      if (!cancelled) setResolvedLabel({ path: labelPath, url });
    });
    return () => {
      cancelled = true;
    };
  }, [labelPath]);

  const resolvedBackLabel = backLabel || t("common.back");

  if (!wine) {
    return (
      <div>
        {onBack && !embeddedInSheet ? (
          <button
            type="button"
            className="mobile-only mb-3 inline-flex min-h-[44px] items-center rounded-[10px] px-1 text-sm font-medium text-ink-soft underline-offset-2 hover:text-ink hover:underline"
            onClick={onBack}
          >
            ← {resolvedBackLabel}
          </button>
        ) : null}
        <div className="flex h-full min-h-[200px] items-center justify-center px-4 text-center text-sm text-ink-soft sm:min-h-[280px]">
          {t("wine.selectFromMap")}
        </div>
      </div>
    );
  }

  const classified = parseGrapes(wine.grape);
  const pairing = resolvePairingsForWine(wine, clientCountryCodeHint());

  const facts: { label: string; value: ReactNode }[] = [
    {
      label: t("wine.country"),
      value: <CountryFlag country={wine.country} size="sm" showLabel />,
    },
    { label: t("wine.region"), value: wine.region || "—" },
    { label: t("wine.type"), value: wine.type ? wineTypeLabel(dict, wine.type) : "—" },
    { label: t("wine.winery"), value: wine.winery || "—" },
    {
      label: t("wine.grape"),
      value: wine.grape
        ? classified.length > 0
          ? classified.join(" · ")
          : wine.grape
        : "—",
    },
    { label: t("wine.year"), value: wine.vintage ? String(wine.vintage) : "—" },
    { label: t("wine.aging"), value: wine.aging || "—" },
    {
      label: t("wine.purchasePrice"),
      value:
        wine.purchasePrice != null
          ? format(wine.purchasePrice, "MXN")
          : "—",
    },
    {
      label: t("wine.location"),
      value:
        wine.slot === "abajo"
          ? t("wine.belowOut")
          : wine.slot
            ? t("wine.slotLabel", { slot: wine.slot })
            : t("wine.noLocation"),
    },
  ];

  function applyKimiToFicha(fields: { price?: boolean }) {
    if (!wine || !onApplyKimiResearch) return;

    const parts: string[] = [];
    if (fields.price && wine.kimiPrice != null) {
      const fmt = format(wine.kimiPrice, wine.kimiPriceCurrency);
      parts.push(
        wine.price === wine.kimiPrice &&
          resolvePriceCurrency(wine.priceCurrency) ===
            resolvePriceCurrency(wine.kimiPriceCurrency)
          ? t("wine.priceAlreadyWas", { price: fmt })
          : t("wine.priceUpdatedTo", { price: fmt })
      );
    }
    if (!parts.length) {
      setApplyHint(t("wine.nothingToApply"));
      return;
    }

    const applied = onApplyKimiResearch(wine, fields);
    const n = typeof applied === "number" ? applied : 1;
    const head =
      n > 1
        ? t("wine.savedOnCardMany", { count: n })
        : t("wine.savedOnCard");
    setApplyHint(`${head} · ${parts.join(" · ")}`);
    window.setTimeout(() => setApplyHint(null), 5000);
  }

  async function handleVerifyPrice() {
    if (!wine || !onSaveVerifiedPrice || priceVerifyLoading || kimiLoading) {
      return;
    }
    priceVerifyAbortRef.current?.abort();
    const abort = new AbortController();
    priceVerifyAbortRef.current = abort;
    const timeoutId = window.setTimeout(() => abort.abort(), 55_000);
    const countryCode = clientCountryCodeHint();

    setPriceVerifyLoading(true);
    setPriceVerifyError("");
    try {
      const res = await fetch("/api/verify-wine-price", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: wine.name,
          winery: wine.winery,
          country: wine.country,
          region: wine.region,
          type: wine.type,
          grape: wine.grape,
          aging: wine.aging,
          vintage: wine.vintage,
          ...(countryCode ? { countryCode } : {}),
        }),
        signal: abort.signal,
      });
      const raw = await res.text();
      let payload: {
        error?: string;
        amount?: number | null;
        currency?: string | null;
        source?: string | null;
        confidence?: string | null;
        notes?: string | null;
      } = {};
      try {
        payload = JSON.parse(raw) as typeof payload;
      } catch {
        throw new Error(t("wine.priceVerifyFailed"));
      }
      if (!res.ok || payload.amount == null || !payload.currency) {
        if (res.status === 429) {
          throw new Error(t("scan.tooManyRequests"));
        }
        throw new Error(payload.error || t("wine.priceVerifyFailed"));
      }
      const currency = payload.currency.toUpperCase();
      const source =
        payload.source === "international" || payload.source === "local"
          ? payload.source
          : null;
      const confidence =
        payload.confidence === "confirmed" ||
        payload.confidence === "likely" ||
        payload.confidence === "uncertain"
          ? payload.confidence
          : payload.confidence === "high"
            ? "confirmed"
            : payload.confidence === "medium"
              ? "likely"
              : payload.confidence === "low"
                ? "uncertain"
                : null;
      onSaveVerifiedPrice(wine, {
        amount: Math.round(payload.amount),
        currency,
        source,
        confidence,
        notes: payload.notes ?? null,
      });
      const sourceLabel =
        source === "international"
          ? t("wine.priceSourceIntl")
          : source === "local"
            ? t("wine.priceSourceLocal")
            : null;
      setApplyHint(
        [
          format(payload.amount, currency),
          sourceLabel,
          confidence ? confidenceText(confidence) : null,
        ]
          .filter(Boolean)
          .join(" · ")
      );
      window.setTimeout(() => setApplyHint(null), 5000);
    } catch (e) {
      if (e instanceof DOMException && e.name === "AbortError") {
        setPriceVerifyError(
          t("scan.researchAborted")
        );
      } else if (e instanceof TypeError) {
        setPriceVerifyError(t("scan.researchNoConnection"));
      } else {
        const msg =
          e instanceof Error ? e.message : t("wine.priceVerifyFailed");
        setPriceVerifyError(
          msg === "Failed to fetch" ? t("wine.priceVerifyFailed") : msg
        );
      }
    } finally {
      window.clearTimeout(timeoutId);
      if (priceVerifyAbortRef.current === abort) {
        priceVerifyAbortRef.current = null;
      }
      setPriceVerifyLoading(false);
    }
  }

  async function handleShare(kind: "full" | "mesa" = "full") {
    if (!wine) return;
    track("share_clicked", { kind, source: "cellar" });
    const text =
      kind === "mesa"
        ? buildMesaShareText(wine, locale)
        : buildWineShareText(wine, undefined, locale);
    const result = await shareTextWithImages({
      text,
      title: wine.name,
      images: labelSrc ? [labelSrc] : [],
    });
    if (result === "copied" || result === "text-only") {
      setShareHint(
        result === "text-only" ? t("scan.sharePhotoMissing") : t("common.copied")
      );
      window.setTimeout(() => setShareHint(null), 2500);
    }
  }

  async function handleShareCard() {
    if (!wine || imageBusy) return;
    setImageBusy(true);
    setImageError(null);
    track("share_clicked", { kind: "card", source: "cellar" });
    const text = buildMesaShareText(wine, locale);
    const result = await shareWineCard(
      {
        name: wine.name,
        winery: wine.winery,
        vintage: wine.vintage,
        hook: wine.kimiTalkHook ?? "",
        curiosity: wine.kimiCuriosity ?? "",
        pairing: wine.kimiPairings?.[0] ?? "",
        rating: wine.cavataleRating,
        locale: locale === "es" ? "es" : "en",
        format: "feed",
      },
      { text, title: wine.name }
    );
    if (result === "failed") {
      setImageError(t("wine.shareImageFailed"));
    } else if (result !== "cancelled") {
      track("share_card_created", { source: "cellar", outcome: result });
      if (result === "downloaded") {
        setShareHint(t("wine.shareImageDownloaded"));
        window.setTimeout(() => setShareHint(null), 2500);
      }
    }
    setImageBusy(false);
  }

  async function handleKimiResearch(opts?: { userCorrection?: string }) {
    if (!wine || !onSaveKimiResearch || kimiLoading) return;
    researchAbortRef.current?.abort();
    const abort = new AbortController();
    researchAbortRef.current = abort;
    const timeoutId = window.setTimeout(() => abort.abort(), 110_000);

    const correctionFromSubmit = opts?.userCorrection?.trim()
      ? opts.userCorrection.trim()
      : null;
    // Re-research may reuse last dispute note as contested claim (never truth).
    const storedNote = wine.kimiUserNote?.trim() || null;
    const userCorrection = correctionFromSubmit || storedNote || undefined;
    const countryCode = clientCountryCodeHint();

    setKimiLoading(true);
    setKimiError("");
    setResearchJustDone(false);
    setThinStoryHint(false);
    try {
      const res = await fetch("/api/research-wine", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: wine.name,
          winery: wine.winery,
          country: wine.country,
          region: wine.region,
          type: wine.type,
          grape: wine.grape,
          aging: wine.aging,
          vintage: wine.vintage,
          vivino: wine.vivino,
          kimiVivino: wine.kimiVivino,
          cavataleRating: wine.cavataleRating,
          cavataleEvidence: wine.cavataleEvidence,
          price: wine.price,
          ...(userCorrection ? { userCorrection } : {}),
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
        payload = JSON.parse(raw) as {
          error?: string;
          research?: KimiResearch;
          thinStory?: boolean;
        };
      } catch {
        throw new Error(
          res.status === 504 || res.status === 408
            ? t("scan.researchAborted")
            : res.ok
              ? t("scan.unexpectedFormat")
              : t("scan.couldNotTellStory")
        );
      }
      if (!res.ok || !payload.research) {
        if (res.status === 429) {
          throw new Error(t("scan.tooManyRequests"));
        }
        const rawErr = payload.error || t("scan.couldNotTellStory");
        const busy =
          res.status === 503 ||
          /high demand|try again later|overloaded|resource.?exhausted|saturad/i.test(
            rawErr
          );
        throw new Error(busy ? t("scan.researchBusy") : rawErr);
      }
      const research = payload.research;
      const prevRating = wine.cavataleRating;
      const applied = onSaveKimiResearch(wine, research);
      if (correctionFromSubmit && onSaveKimiUserNote) {
        onSaveKimiUserNote(wine, correctionFromSubmit);
      }
      const n = typeof applied === "number" ? applied : 1;
      setResearchJustDone(true);
      if (onInviteFriend && readLocal(STORY_INVITE_KEY) !== "1") {
        setShowInviteNudge(true);
        writeLocal(STORY_INVITE_KEY, "1");
      }
      const thin =
        payload.thinStory === true || isThinKimiStory(research);
      setThinStoryHint(thin && Boolean(research.kimiSources?.length));
      track("story_generated", {
        source: "cellar",
        thin,
        correction: Boolean(correctionFromSubmit),
      });
      let hint =
        n > 1
          ? t("wine.storyApplied", { count: n })
          : t("wine.storyReady");
      const nextRating = research.cavataleRating;
      if (
        prevRating != null &&
        nextRating != null &&
        Math.round(prevRating * 10) !== Math.round(nextRating * 10)
      ) {
        hint = `${hint} · ${t("wine.ratingUpdated", {
          from: formatCavataleRating(prevRating),
          to: formatCavataleRating(nextRating),
        })}`;
      }
      setShareHint(hint);
      window.setTimeout(() => setShareHint(null), 3500);
      if (correctionFromSubmit) {
        setCorrectionOpen(false);
        setCorrectionError("");
      }
    } catch (e) {
      if (e instanceof DOMException && e.name === "AbortError") {
        setKimiError(t("scan.researchAborted"));
      } else if (e instanceof TypeError) {
        setKimiError(t("scan.researchNoConnection"));
      } else {
        const msg =
          e instanceof Error ? e.message : t("scan.researchError");
        setKimiError(
          msg === "Failed to fetch"
            ? t("scan.researchNoConnection")
            : /high demand|try again later|overloaded|resource.?exhausted/i.test(
                  msg
                )
              ? t("scan.researchBusy")
              : msg
        );
      }
    } finally {
      window.clearTimeout(timeoutId);
      if (researchAbortRef.current === abort) researchAbortRef.current = null;
      setKimiLoading(false);
    }
  }

  function handleSubmitCorrection() {
    const checked = normalizeUserCorrectionNote(correctionDraft);
    if (!checked.ok) {
      setCorrectionError(checked.error);
      return;
    }
    setCorrectionError("");
    void handleKimiResearch({ userCorrection: checked.note });
  }

  const priceNeedsApply =
    wine.kimiPrice != null &&
    (wine.price !== wine.kimiPrice ||
      resolvePriceCurrency(wine.priceCurrency) !==
        resolvePriceCurrency(wine.kimiPriceCurrency));
  const hasRefEstimates = wine.kimiPrice != null;
  const refsAllMatch = hasRefEstimates && !priceNeedsApply;
  const hasKimi =
    wine.kimiCheckedAt != null ||
    wine.cavataleRating != null ||
    wine.kimiPrice != null ||
    Boolean(wine.kimiSummary) ||
    Boolean(wine.kimiCuriosity) ||
    Boolean(wine.kimiTalkHook);
  const showPriceReference = hasKimi;
  const hasDiscoveryStory =
    Boolean(wine.kimiSummary) ||
    Boolean(wine.kimiCuriosity) ||
    Boolean(wine.kimiTalkHook);

  return (
    <div className="min-w-0 overflow-hidden">
      {onBack && !embeddedInSheet ? (
        <button
          type="button"
          className="mobile-only mb-3 inline-flex min-h-[44px] items-center rounded-[10px] px-1 text-sm font-medium text-ink-soft underline-offset-2 hover:text-ink hover:underline"
          onClick={onBack}
        >
          ← {resolvedBackLabel}
        </button>
      ) : null}

      {labelSrc ? (
        <div
          className={[
            "wine-label-hero",
            embeddedInSheet ? "wine-label-hero--sheet" : "wine-label-hero--card",
            "wine-label-hero--contain",
          ].join(" ")}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={labelSrc} alt={t("wine.labelAlt", { name: wine.name })} />
        </div>
      ) : (
        <div
          className={[
            "wine-type-accent",
            embeddedInSheet ? "wine-type-accent--sheet" : "wine-type-accent--card",
          ].join(" ")}
          style={{ background: typeAccent(wine.type) }}
          aria-hidden
        />
      )}

      <div
        className={[
          "flex items-start justify-between gap-3",
          labelSrc ? "" : embeddedInSheet ? "mt-1" : "mt-0.5",
        ]
          .filter(Boolean)
          .join(" ")}
      >
        <div className="min-w-0">
          <p className="micro-label text-ink-soft">
            {labelSrc
              ? t("wine.detail")
              : [wineTypeLabel(dict, wine.type), wine.region || wine.country]
                  .filter(Boolean)
                  .join(" · ")}
          </p>
          <h2 className="display mt-1.5 text-[1.85rem] leading-tight text-ink sm:text-3xl">
            {wine.name}
          </h2>
          <p className="mt-1 text-sm text-ink-soft">
            {wine.winery || t("wine.noWinery")} · {wine.vintage ?? t("wine.naVintage")}
          </p>
          <p className="mt-1.5 text-lg font-bold leading-none tracking-tight text-[var(--wine-deep)]">
            {!wine.slot || wine.slot === "abajo"
              ? wine.slot === "abajo"
                ? t("wine.belowOut")
                : t("wine.noLocation")
              : placeName
                ? `${placeName} · ${wine.slot}`
                : wine.slot}
          </p>
        </div>
        <CountryFlag country={wine.country} size="lg" />
      </div>

      {onOpened || onRemove || onMove ? (
        <div className="mt-4 grid grid-cols-2 gap-2">
          {onOpened ? (
            <button
              type="button"
              className="btn btn-primary col-span-2 min-h-[52px] text-base"
              onClick={() => onOpened(wine)}
            >
              {t("wine.opened")}
            </button>
          ) : null}
          {onRemove ? (
            <button
              type="button"
              className={[
                "btn btn-ghost min-h-[48px] border border-[var(--line)] text-base",
                onMove ? "" : "col-span-2",
              ].join(" ")}
              onClick={() => onRemove(wine)}
            >
              {t("wine.remove")}
            </button>
          ) : null}
          {onMove ? (
            <button
              type="button"
              className={[
                "btn btn-ghost min-h-[48px] border border-[var(--line)] text-base",
                onRemove ? "" : "col-span-2",
              ].join(" ")}
              onClick={() => onMove(wine)}
            >
              {t("wine.move")}
            </button>
          ) : null}
        </div>
      ) : null}

      <div className="mt-4 flex flex-wrap items-baseline gap-x-3 gap-y-1.5 sm:mt-5">
        <span className="inline-flex items-center gap-1.5 text-xs text-ink-soft">
          <span
            className="inline-block h-2 w-2 rounded-full"
            style={{ background: typeAccent(wine.type) }}
          />
          {wineTypeLabel(dict, wine.type)}
        </span>
        {wine.cavataleRating != null ? (
          <span className="display text-2xl leading-none text-ink sm:text-[1.75rem] tabular-nums">
            {formatCavataleRating(wine.cavataleRating)}
            {!(onSaveKimiResearch && hasKimi) ? (
              <span className="ml-1.5 align-middle font-sans text-[11px] font-normal uppercase tracking-[0.14em] text-ink-soft">
                {t("wine.rating")}
              </span>
            ) : null}
          </span>
        ) : null}
        {wine.price != null ? (
          <span className="text-xs text-ink-soft">
            {format(wine.price, wine.priceCurrency)}
            {original(wine.price, wine.priceCurrency) ? (
              <span> · {original(wine.price, wine.priceCurrency)}</span>
            ) : null}
          </span>
        ) : null}
        <DrinkWindowBadge wine={wine} size="md" />
      </div>
      {(() => {
        const win = computeDrinkWindow(wine);
        const status = drinkStatus(wine);
        const hint =
          status !== "unknown" ? t(`drinkWindow.hint.${status}`) : "";
        if (wine.vintage == null) {
          return (
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <p className="text-xs text-ink-soft">
                {t("wine.vintageMissingDetail")}
              </p>
              {onEdit ? (
                <button
                  type="button"
                  className="text-xs font-medium text-[var(--wine)] underline-offset-2 hover:underline"
                  onClick={() => onEdit(wine)}
                >
                  {t("wine.addVintage")}
                </button>
              ) : null}
            </div>
          );
        }
        if (!win && !hint) return null;
        return (
          <p className="mt-1.5 text-xs text-ink-soft">
            {win
              ? t("drinkWindow.range", {
                  from: win.drinkFrom,
                  peak: win.drinkPeak,
                  by: win.drinkBy,
                })
              : null}
            {win && hint ? " · " : null}
            {hint || null}
          </p>
        );
      })()}

      {onMove && (!wine.slot || wine.slot === "abajo") ? (
        <div className="mt-4 rounded-[12px] border border-[rgba(110,31,44,0.22)] bg-[rgba(110,31,44,0.06)] p-3.5 text-sm text-ink">
          <p className="font-medium">{t("wine.needsPlaceBannerTitle")}</p>
          <p className="mt-1 text-ink-soft">{t("wine.needsPlaceBannerBody")}</p>
          <button
            type="button"
            className="btn btn-primary mt-3 min-h-[40px] w-full px-3 text-sm sm:w-auto"
            onClick={() => onMove(wine)}
          >
            {t("wine.needsPlaceCta")}
          </button>
        </div>
      ) : null}

      {onSaveKimiResearch ? (
        <div
          className="mt-5 sm:mt-6"
          aria-busy={kimiLoading || undefined}
        >
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="min-w-0">
              {hasDiscoveryStory ? (
                <>
                  <p className="micro-label text-[var(--wine)]">{t("wine.story")}</p>
                  <p className="mt-1 text-xs text-ink-soft">
                    {t("wine.lastQuery", {
                      date: checkedAt(wine.kimiCheckedAt),
                    })}
                    {wine.kimiConfidence
                      ? ` · ${confidenceText(wine.kimiConfidence)}`
                      : ""}
                  </p>
                </>
              ) : (
                <h3 className="display text-[1.65rem] leading-tight text-ink sm:text-2xl">
                  {t("wine.whatStory")}
                </h3>
              )}
            </div>
          </div>

          {kimiError ? (
            <div className="mt-2 space-y-2" role="alert">
              <p className="text-sm text-[var(--wine)]">{kimiError}</p>
              <button
                type="button"
                className="btn btn-primary min-h-[44px] w-full px-3 text-sm disabled:opacity-60 sm:w-auto"
                disabled={kimiLoading}
                onClick={() => void handleKimiResearch()}
              >
                {t("common.retry")}
              </button>
            </div>
          ) : null}

          <AiTheaterStatus active={kimiLoading} className="mt-2" />

          {researchJustDone && !kimiLoading && !kimiError ? (
            <p className="mt-2 text-sm text-[var(--wine-deep)]" role="status">
              {t("wine.storyReady")}
            </p>
          ) : null}

          {!hasDiscoveryStory && !kimiLoading ? (
            <div className="mt-3">
              <button
                type="button"
                className="btn btn-primary mt-1 min-h-[48px] w-full text-base disabled:opacity-60"
                disabled={kimiLoading}
                onClick={() => void handleKimiResearch()}
              >
                {t("wine.tellWineStory")}
              </button>
            </div>
          ) : null}

          {hasDiscoveryStory && kimiLoading ? (
            <div className="mt-3">
              <ThinkingIndicator tone="wine" size="sm" label={t("wine.telling")} />
            </div>
          ) : null}

          {hasDiscoveryStory ? (
            <div className="mt-4 space-y-4">
              <div className="rounded-[14px] border border-[rgba(110,31,44,0.2)] bg-[rgba(110,31,44,0.05)] px-3 py-3 sm:px-4 sm:py-4">
                <p className="micro-label text-[var(--wine)]">
                  {t("wine.mesaLabel")}
                </p>
                {wine.kimiTalkHook ? (
                  <p className="display mt-2 text-[1.45rem] leading-snug text-ink sm:text-[1.6rem]">
                    {wine.kimiTalkHook}
                  </p>
                ) : null}
                {wine.kimiPairings?.[0] ? (
                  <p className="mt-2 text-base text-ink">
                    <span className="text-ink-soft">{t("wine.suggestedPairing")}: </span>
                    {wine.kimiPairings[0]}
                  </p>
                ) : null}
                {wine.kimiCuriosity ? (
                  <p className="mt-2 text-base leading-relaxed text-ink-soft">
                    {wine.kimiCuriosity}
                  </p>
                ) : null}
                <button
                  type="button"
                  className="btn btn-primary mt-4 min-h-[52px] w-full px-3 text-base"
                  onClick={() => void handleShare("mesa")}
                >
                  {shareHint ?? t("wine.shareMesa")}
                </button>
                <button
                  type="button"
                  className="btn btn-ghost mt-2 min-h-[48px] w-full px-3 text-base disabled:opacity-60"
                  disabled={imageBusy}
                  onClick={() => void handleShareCard()}
                >
                  {imageBusy ? t("wine.shareImagePreparing") : t("wine.shareImage")}
                </button>
                {imageError ? (
                  <p className="mt-2 text-sm text-[var(--wine)]" role="alert">
                    {imageError}
                  </p>
                ) : null}
              </div>
              {wine.kimiSummary ? (
                <div className="reveal-in-delay">
                  <p className="micro-label text-ink-soft">
                    {t("wine.story")}
                  </p>
                  <p className="mt-1.5 text-base leading-relaxed text-ink">
                    {wine.kimiSummary}
                  </p>
                </div>
              ) : null}
              <StorySources sources={wine.kimiSources} story={wine.kimiSummary} />
              {!kimiLoading ? (
                <button
                  type="button"
                  className="min-h-[44px] text-sm text-ink-soft underline-offset-2 hover:text-ink hover:underline disabled:opacity-60"
                  disabled={kimiLoading}
                  onClick={() => void handleKimiResearch()}
                >
                  {t("wine.retellQuiet")}
                </button>
              ) : null}
              {thinStoryHint && researchJustDone && !kimiLoading ? (
                <p className="text-sm leading-relaxed text-ink-soft">
                  {t("scan.thinStoryHint")}
                </p>
              ) : null}
              {showInviteNudge && onInviteFriend ? (
                <div className="rounded-[12px] border border-[var(--line)] bg-[rgba(255,252,247,0.75)] px-3 py-3">
                  <p className="text-sm font-medium text-ink">
                    {t("cava.inviteAfterStoryTitle")}
                  </p>
                  <p className="mt-1 text-sm leading-relaxed text-ink-soft">
                    {t("cava.inviteAfterStoryBody")}
                  </p>
                  <button
                    type="button"
                    className="btn btn-ghost mt-3 min-h-[44px] w-full text-sm sm:w-auto"
                    onClick={() => {
                      setShowInviteNudge(false);
                      onInviteFriend();
                    }}
                  >
                    {t("cava.inviteAfterStoryCta")}
                  </button>
                </div>
              ) : null}

            </div>
          ) : null}
        </div>
      ) : null}

      <div className="mt-5 border-t border-[var(--line)] pt-4">
        <button
          type="button"
          className="flex min-h-[48px] w-full items-center justify-between gap-2 rounded-[10px] px-1 text-left text-base font-medium text-ink"
          aria-expanded={showMore}
          onClick={() => setShowMore((v) => !v)}
        >
          <span>{showMore ? t("wine.seeLessBottle") : t("wine.seeMoreBottle")}</span>
          <span className="text-ink-soft" aria-hidden>
            {showMore ? "−" : "+"}
          </span>
        </button>

        {showMore ? (
          <div className="mt-4 space-y-5">
            {onSaveKimiResearch && hasDiscoveryStory && !kimiLoading ? (
              <div>
                {!correctionOpen ? (
                  <button
                    type="button"
                    className="min-h-[44px] text-sm text-ink-soft underline-offset-2 hover:text-ink hover:underline"
                    disabled={kimiLoading}
                    onClick={() => {
                      setCorrectionOpen(true);
                      setCorrectionError("");
                      if (!correctionDraft && wine.kimiUserNote) {
                        setCorrectionDraft(wine.kimiUserNote);
                      }
                    }}
                  >
                    {t("wine.somethingWrong")}
                  </button>
                ) : (
                  <div className="space-y-2">
                    <p className="micro-label text-ink-soft">
                      {t("wine.reportError")}
                    </p>
                    <p className="text-sm leading-relaxed text-ink-soft">
                      {t("wine.correctionHelp")}
                    </p>
                    <label className="sr-only" htmlFor="kimi-correction-note">
                      {t("wine.correctionAria")}
                    </label>
                    <textarea
                      id="kimi-correction-note"
                      rows={3}
                      maxLength={500}
                      value={correctionDraft}
                      disabled={kimiLoading}
                      placeholder={t("wine.correctionPlaceholder")}
                      className="w-full resize-y rounded-[10px] border border-[rgba(110,31,44,0.22)] bg-[rgba(255,252,247,0.8)] px-3 py-2 text-base leading-relaxed text-ink placeholder:text-ink-soft/70 focus:border-[rgba(110,31,44,0.45)] focus:outline-none"
                      onChange={(e) => {
                        setCorrectionDraft(e.target.value);
                        if (correctionError) setCorrectionError("");
                      }}
                    />
                    {correctionError ? (
                      <p className="text-sm text-[var(--wine)]" role="alert">
                        {correctionError}
                      </p>
                    ) : null}
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        className="btn btn-ghost min-h-[44px] px-3 text-sm disabled:opacity-60"
                        disabled={kimiLoading}
                        onClick={() => handleSubmitCorrection()}
                      >
                        {t("wine.requestReview")}
                      </button>
                      <button
                        type="button"
                        className="min-h-[44px] text-sm text-ink-soft underline-offset-2 hover:underline"
                        disabled={kimiLoading}
                        onClick={() => {
                          setCorrectionOpen(false);
                          setCorrectionError("");
                        }}
                      >
                        {t("common.cancel")}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            ) : null}

            {hasKimi && wine.cavataleRating != null ? (
              <CavataleRatingCard
                rating={wine.cavataleRating}
                parts={wine.cavataleParts}
                evidence={wine.cavataleEvidence}
              />
            ) : null}

            {showPriceReference ? (
            <div className="space-y-3">
              <p className="micro-label text-ink-soft">
                {t("wine.priceReference")}
              </p>
              {refsAllMatch ? (
                <p className="text-sm text-ink-soft">
                  {t("wine.priceMatchesFicha")}
                  {wine.kimiPrice != null
                    ? ` · ${format(wine.kimiPrice, wine.kimiPriceCurrency)}`
                    : ""}
                  .
                </p>
              ) : wine.kimiPrice != null ? (
                <>
                  {priceNeedsApply ? (
                    <>
                      <p className="micro-label text-ink-soft">
                        {t("wine.estimatedPrice")}
                      </p>
                      <p className="mt-1 text-sm text-ink">
                        {format(wine.kimiPrice, wine.kimiPriceCurrency)}
                        <span className="text-ink-soft">
                          {wine.price == null
                            ? t("wine.noPriceOnFicha")
                            : t("wine.yourPrice", {
                                price: format(
                                  wine.price,
                                  wine.priceCurrency
                                ),
                              })}
                        </span>
                      </p>
                    </>
                  ) : (
                    <p className="text-sm text-ink-soft">
                      {t("wine.priceOnFicha", {
                        price: format(wine.price, wine.priceCurrency),
                      })}
                    </p>
                  )}
                  {onApplyKimiResearch && priceNeedsApply ? (
                    <button
                      type="button"
                      className="btn btn-ghost min-h-[44px] w-full text-sm"
                      onClick={() => applyKimiToFicha({ price: true })}
                    >
                      {t("wine.applyPriceToFicha")}
                    </button>
                  ) : null}
                </>
              ) : (
                <p className="text-sm text-ink-soft">
                  {wine.price != null
                    ? format(wine.price, wine.priceCurrency)
                    : "—"}
                </p>
              )}
              {wine.kimiPrice != null &&
              (wine.kimiPriceSource ||
                wine.kimiPriceConfidence ||
                wine.kimiPriceCheckedAt ||
                wine.kimiPriceNotes) ? (
                <p className="text-xs text-ink-soft">
                  {[
                    wine.kimiPriceSource === "international"
                      ? t("wine.priceSourceIntl")
                      : wine.kimiPriceSource === "local"
                        ? t("wine.priceSourceLocal")
                        : wine.kimiPriceSource === "research"
                          ? t("wine.priceSourceResearch")
                          : null,
                    wine.kimiPriceConfidence
                      ? confidenceText(wine.kimiPriceConfidence)
                      : null,
                    wine.kimiPriceCheckedAt
                      ? formatCheckedAt(wine.kimiPriceCheckedAt, uiLocale)
                      : null,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                  {wine.kimiPriceNotes ? (
                    <span className="mt-0.5 block">{wine.kimiPriceNotes}</span>
                  ) : null}
                </p>
              ) : null}
              {onSaveVerifiedPrice ? (
                <button
                  type="button"
                  className="btn btn-ghost min-h-[44px] w-full text-sm"
                  disabled={priceVerifyLoading || kimiLoading}
                  onClick={() => void handleVerifyPrice()}
                >
                  {priceVerifyLoading
                    ? t("wine.verifyingPrice")
                    : t("wine.verifyPrice")}
                </button>
              ) : null}
              {priceVerifyError ? (
                <p className="text-sm text-[var(--wine-deep)]" role="alert">
                  {priceVerifyError}
                </p>
              ) : null}
              {applyHint ? (
                <p className="text-sm text-[var(--wine-deep)]" role="status">
                  {applyHint}
                </p>
              ) : null}
            </div>
            ) : null}

            <dl className="space-y-3 border-t border-[var(--line)] pt-4">
              {facts.map((f) => (
                <div
                  key={f.label}
                  className="grid grid-cols-[100px_1fr] gap-2 text-base sm:grid-cols-[120px_1fr] sm:gap-3"
                >
                  <dt className="text-ink-soft">{f.label}</dt>
                  <dd className="break-words text-ink">{f.value}</dd>
                </div>
              ))}
            </dl>

            <div className="border-t border-[var(--line)] pt-4">
              <p className="micro-label text-ink-soft">
                {t("wine.suggestedPairing")}
              </p>
              <p className="mt-1 text-sm text-ink-soft">
                {pairing.source === "ia"
                  ? `IA · ${pairing.note}`
                  : pairing.note}
              </p>
              <p className="mt-3 text-base leading-relaxed text-ink">
                {pairing.dishes.join(" · ")}
              </p>
            </div>

            {(onEdit || onRemove || onMove || onLocate) && (
              <div className="grid grid-cols-1 gap-2 border-t border-[var(--line)] pt-4 sm:grid-cols-2">
                {onLocate && wine.slot && wine.slot !== "abajo" ? (
                  <button
                    type="button"
                    className="btn btn-ghost min-h-[48px] min-w-0 w-full px-3"
                    onClick={() => onLocate(wine)}
                  >
                    {t("cava.takeToMap")}
                  </button>
                ) : null}
                {onMove ? (
                  <button
                    type="button"
                    className="btn btn-ghost min-h-[48px] min-w-0 w-full px-3"
                    onClick={() => onMove(wine)}
                  >
                    {!wine.slot || wine.slot === "abajo"
                      ? t("wine.needsPlaceCta")
                      : t("wine.moveFurniture")}
                  </button>
                ) : null}
                <button
                  type="button"
                  className="btn btn-ghost min-h-[48px] min-w-0 w-full px-3"
                  onClick={() => void handleShare("full")}
                >
                  {shareHint ?? t("common.share")}
                </button>
                <button
                  type="button"
                  className="btn btn-ghost min-h-[48px] min-w-0 w-full px-3 disabled:opacity-60"
                  disabled={imageBusy}
                  onClick={() => void handleShareCard()}
                >
                  {imageBusy ? t("wine.shareImagePreparing") : t("wine.shareImage")}
                </button>
                {onEdit ? (
                  <button
                    type="button"
                    className="btn btn-ghost min-h-[48px] min-w-0 w-full px-3"
                    onClick={() => onEdit(wine)}
                  >
                    {t("common.edit")}
                  </button>
                ) : null}
              </div>
            )}
          </div>
        ) : null}
      </div>
    </div>
  );
}
