"use client";

import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import type { CavataleRatingParts } from "@/lib/cavatale-rating";
import type { Wine, WineDraft } from "@/lib/types";
import {
  countryDisplayName,
  countryFlagEmoji,
  formatCavataleRating,
  getEmptySlots,
  getWineBySlot,
  parseLocation,
} from "@/lib/wines";
import {
  BOTTLE_TYPES,
  SPIRIT_TYPES,
  WINE_TYPES,
  isSpiritType,
} from "@/lib/bottle-types";
import { wineToDraft } from "@/lib/cellar-store";
import {
  fetchEnrichLabel,
  fetchScanLabel,
  mergeScanPatchIntoDraft,
  missingScanFieldKeys,
  scanFieldsToDraftPatch,
  type ScanLabelEnrichHint,
  type ScanLabelFields,
} from "@/lib/scan-label";
import { CavataleRatingCard } from "@/components/CavataleRatingCard";
import { LabelPhotoCapture } from "@/components/LabelPhotoCapture";
import { useLocale, useT, wineTypeLabel } from "@/lib/i18n";
import { useMoney } from "@/lib/money-provider";
import { clientCountryCodeHint, resolveMarketGeo } from "@/lib/market-geo";

type Props = {
  open: boolean;
  wines: Wine[];
  cellars: { id: string; name: string; cols: number; rows: string[] }[];
  activeCellarId: string | null;
  initialSlot?: string;
  /** When adding: start on chooser (default) or blank form. */
  initialStep?: "pick" | "form";
  /** Prefill identity (e.g. from Escanear botella → también sumar a cava). */
  prefillDraft?: WineDraft | null;
  /** Label already scanned in the story step. */
  prefillLabelImage?: string | null;
  /** Score from the story step — shown while placing the bottle. */
  prefillRating?: number | null;
  prefillParts?: CavataleRatingParts | null;
  editing?: Wine | null;
  onClose: () => void;
  onSubmit: (
    draft: WineDraft,
    extras?: { labelImageDataUrl?: string }
  ) => void | boolean | Promise<void | boolean>;
  /** Ask for the story without saving the bottle to a map slot. */
  onRequestStory?: (draft: WineDraft) => void;
};

const fieldClass =
  "w-full min-h-[44px] rounded-[10px] border border-[var(--line)] bg-[rgba(255,252,247,0.95)] px-3 py-2.5 outline-none focus:border-[rgba(122,36,48,0.45)]";

const emptyDraft = (slot = "", cellarId: string | null = null): WineDraft => ({
  name: "",
  winery: "",
  country: "",
  region: "",
  type: "",
  grape: "",
  aging: "",
  vintage: null,
  vivino: null,
  price: null,
  purchasePrice: null,
  cellarId,
  location: slot,
});

function wineKey(w: Pick<Wine, "name" | "winery" | "vintage">): string {
  return [w.name, w.winery, w.vintage ?? ""]
    .map((s) => String(s).trim().toLowerCase())
    .join("|");
}

function parseOptionalNumber(value: string): number | null {
  const trimmed = value.trim();
  if (!trimmed) return null;
  const n = Number(trimmed.replace(",", "."));
  return Number.isFinite(n) ? n : null;
}

/** Unique wines already in the cellar (one row per name/winery/vintage). */
function buildCatalog(wines: Wine[]): Wine[] {
  const map = new Map<string, Wine>();
  for (const w of wines) {
    const key = wineKey(w);
    const prev = map.get(key);
    if (!prev) {
      map.set(key, w);
      continue;
    }
    // Prefer the one with more complete data
    const score = (x: Wine) =>
      (x.cavataleRating != null ? 2 : 0) +
      (x.price != null ? 1 : 0) +
      (x.grape ? 1 : 0);
    if (score(w) > score(prev)) map.set(key, w);
  }
  return [...map.values()].sort((a, b) =>
    a.name.localeCompare(b.name, "es") ||
    a.winery.localeCompare(b.winery, "es") ||
    (b.vintage ?? 0) - (a.vintage ?? 0)
  );
}

export function WineFormModal({
  open,
  wines,
  cellars,
  activeCellarId,
  initialSlot = "",
  initialStep = "pick",
  prefillDraft = null,
  prefillLabelImage = null,
  prefillRating = null,
  prefillParts = null,
  editing = null,
  onClose,
  onSubmit,
  onRequestStory,
}: Props) {
  const t = useT();
  const { dict, locale } = useLocale();
  const { format, display, toDisplay, toStored } = useMoney();
  const scanCurrency = resolveMarketGeo({
    countryCode: clientCountryCodeHint(),
  }).currency;
  const [draft, setDraft] = useState<WineDraft>(
    emptyDraft(initialSlot, activeCellarId)
  );
  const [error, setError] = useState("");
  /** When adding: pick from catalog first, or go straight to form. */
  const [step, setStep] = useState<"pick" | "form">("pick");
  const [catalogQuery, setCatalogQuery] = useState("");
  const [fromExisting, setFromExisting] = useState(false);
  const [showCard, setShowCard] = useState(false);
  /** User chose to save before market enrich finishes. */
  const [skipPriceWait, setSkipPriceWait] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [saving, setSaving] = useState(false);
  const [enriching, setEnriching] = useState(false);
  const [scanHint, setScanHint] = useState("");
  const [labelImageDataUrl, setLabelImageDataUrl] = useState<string | null>(
    null
  );
  const [scanImages, setScanImages] = useState<string[]>([]);
  const [lastScanImages, setLastScanImages] = useState<string[]>([]);
  const scanAbortRef = useRef<AbortController | null>(null);
  const enrichAbortRef = useRef<AbortController | null>(null);
  const pendingPriceRef = useRef<ScanLabelFields | null>(null);

  const catalog = useMemo(() => buildCatalog(wines), [wines]);

  const filteredCatalog = useMemo(() => {
    const q = catalogQuery.trim().toLowerCase();
    if (!q) return catalog;
    return catalog.filter((w) => {
      const blob = [w.name, w.winery, w.country, w.region, w.grape, w.vintage]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      return blob.includes(q);
    });
  }, [catalog, catalogQuery]);

  const targetCellarId =
    draft.location === "abajo" || !draft.location
      ? null
      : draft.cellarId ?? activeCellarId;
  const targetCellar =
    cellars.find((c) => c.id === targetCellarId) ?? cellars[0] ?? null;

  const emptySlots = useMemo(() => {
    if (!targetCellar) return [];
    const free = getEmptySlots(
      wines,
      targetCellar.cols,
      targetCellar.rows,
      targetCellar.id
    );
    if (
      editing?.slot &&
      editing.slot !== "abajo" &&
      editing.cellarId === targetCellar.id &&
      !free.includes(editing.slot)
    ) {
      return [editing.slot, ...free];
    }
    return free;
  }, [wines, editing, targetCellar]);

  useEffect(() => {
    if (!open) return;
    setError("");
    setCatalogQuery("");
    setFromExisting(false);
    setShowCard(false);
    setSkipPriceWait(false);
    setScanning(false);
    setEnriching(false);
    setScanHint("");
    setLabelImageDataUrl(null);
    setScanImages([]);
    setLastScanImages([]);
    scanAbortRef.current?.abort();
    scanAbortRef.current = null;
    enrichAbortRef.current?.abort();
    enrichAbortRef.current = null;
    if (editing) {
      setStep("form");
      setDraft(wineToDraft(editing));
    } else if (prefillDraft) {
      setStep("form");
      setFromExisting(true);
      setLabelImageDataUrl(prefillLabelImage ?? null);
      setDraft({
        ...prefillDraft,
        cellarId: prefillDraft.cellarId ?? activeCellarId,
        location: prefillDraft.location || initialSlot || "",
      });
    } else {
      setDraft(emptyDraft(initialSlot, activeCellarId));
      // Always offer scan vs manual (and catalog when it exists).
      setStep(initialStep === "form" ? "form" : "pick");
    }
  }, [open, editing, prefillDraft, prefillLabelImage, initialSlot, initialStep, activeCellarId]);

  useEffect(() => {
    return () => {
      scanAbortRef.current?.abort();
      enrichAbortRef.current?.abort();
    };
  }, []);

  async function lookupShelfPrice(
    fields: ScanLabelFields,
    hint?: ScanLabelEnrichHint
  ) {
    if (!fields.name.trim()) {
      pendingPriceRef.current = fields;
      return;
    }
    pendingPriceRef.current = null;
    enrichAbortRef.current?.abort();
    const enrichAbort = new AbortController();
    enrichAbortRef.current = enrichAbort;
    setEnriching(true);
    setSkipPriceWait(false);
    const enrichTimeout = window.setTimeout(() => enrichAbort.abort(), 35_000);
    try {
      const enriched = await fetchEnrichLabel(
        fields,
        hint,
        enrichAbort.signal,
        clientCountryCodeHint()
      );
      if (enrichAbort.signal.aborted) return;
      if (!enriched) {
        pendingPriceRef.current = fields;
        setScanHint((prev) =>
          prev.includes(t("scan.priceNotFound"))
            ? prev
            : [prev, t("scan.priceNotFound")].filter(Boolean).join(" · ")
        );
        return;
      }
      let found: number | null = null;
      setDraft((prev) => {
        const tookPrice = prev.price == null && enriched.price != null;
        found = tookPrice ? enriched.price : prev.price;
        return {
          ...mergeScanPatchIntoDraft(
            prev,
            scanFieldsToDraftPatch(enriched),
            fields.confidence
          ),
          priceCurrency: tookPrice ? scanCurrency : prev.priceCurrency,
        };
      });
      if (found == null) {
        pendingPriceRef.current = { ...fields, ...enriched, name: fields.name };
        setScanHint((prev) =>
          prev.includes(t("scan.priceNotFound"))
            ? prev
            : [prev, t("scan.priceNotFound")].filter(Boolean).join(" · ")
        );
      }
    } catch {
      if (!enrichAbort.signal.aborted) pendingPriceRef.current = fields;
    } finally {
      window.clearTimeout(enrichTimeout);
      if (enrichAbortRef.current === enrichAbort) enrichAbortRef.current = null;
      setEnriching(false);
    }
  }

  useEffect(() => {
    if (!open) return;
    const name = draft.name.trim();
    const base = pendingPriceRef.current;
    if (!base || !name || draft.price != null) return;
    const timer = window.setTimeout(() => {
      const fields = pendingPriceRef.current;
      if (!fields || !draft.name.trim() || draft.price != null) return;
      pendingPriceRef.current = null;
      void lookupShelfPrice(
        {
          ...fields,
          name: draft.name.trim(),
          winery: draft.winery.trim() || fields.winery,
          country: draft.country.trim() || fields.country,
          region: draft.region.trim() || fields.region,
          type: draft.type.trim() || fields.type,
          grape: draft.grape.trim() || fields.grape,
          aging: draft.aging.trim() || fields.aging,
          vintage: draft.vintage ?? fields.vintage,
        },
        undefined
      );
    }, 800);
    return () => window.clearTimeout(timer);
  }, [open, draft.name, draft.winery, draft.vintage, draft.price]);

  if (!open) return null;

  function patch<K extends keyof WineDraft>(key: K, value: WineDraft[K]) {
    setDraft((prev) => ({ ...prev, [key]: value }));
  }

  function applyExisting(wine: Wine) {
    const next: WineDraft = {
      ...wineToDraft(wine),
      cellarId: activeCellarId,
      location: initialSlot || "",
    };
    // Always open the form so a fat-finger on the catalog (often "1000 Stories"
    // near the top alphabetically) cannot silently place the wrong bottle.
    setDraft(next);
    setFromExisting(true);
    setStep("form");
    setError("");
  }

  function startBlank() {
    setDraft(emptyDraft(initialSlot, activeCellarId));
    setFromExisting(false);
    setStep("form");
    setError("");
    setScanHint("");
    setLabelImageDataUrl(null);
    setScanImages([]);
  }

  async function handleScanImages(urls: string[]) {
    if (!urls.length || scanning) return;
    setLastScanImages(urls);
    setScanning(true);
    setEnriching(false);
    setError("");
    setScanHint("");
    scanAbortRef.current?.abort();
    enrichAbortRef.current?.abort();
    const abort = new AbortController();
    scanAbortRef.current = abort;
    const timeoutId = window.setTimeout(() => abort.abort(), 45_000);

    function applyFieldsHint(
      fields: ScanLabelFields,
      proposedPrice: number | null,
      suffix?: string
    ) {
      const conf =
        fields.confidence === "high"
          ? t("scan.confHigh")
          : fields.confidence === "medium"
            ? t("scan.confMedium")
            : t("scan.confLow");
      const missing = missingScanFieldKeys(fields).map((k) =>
        t(`scan.field.${k}`)
      );
      setScanHint(
        [
          fields.vintage == null && !isSpiritType(fields.type)
            ? t("scan.vintageMissingAfterScan")
            : null,
          conf,
          proposedPrice != null
            ? t("scan.proposedPrice", { price: format(proposedPrice, scanCurrency) })
            : null,
          missing.length
            ? t("scan.missingFields", { fields: missing.join(", ") })
            : t("scan.cardComplete"),
          fields.notes || null,
          suffix || null,
        ]
          .filter(Boolean)
          .join(" · ")
      );
    }

    try {
      const { status, payload } = await fetchScanLabel(
        urls,
        abort.signal,
        locale
      );
      const primaryLabel = urls[0] ?? null;

      if (status === 422 && payload.fields) {
        const patch = scanFieldsToDraftPatch(payload.fields);
        setDraft((prev) => {
          const merged = mergeScanPatchIntoDraft(
            prev,
            {
              ...patch,
              name: patch.name || prev.name,
              winery: patch.winery || prev.winery,
            },
            payload.fields.confidence
          );
          return {
            ...merged,
            cellarId: prev.cellarId ?? activeCellarId,
            location: prev.location || initialSlot || "",
          };
        });
        setLabelImageDataUrl(primaryLabel);
        setFromExisting(false);
        setStep("form");
        setError(payload.error || t("scan.couldNotIdentify"));
        setScanHint(
          payload.fields.notes
            ? t("scan.lowConfidenceNotes", { notes: payload.fields.notes })
            : t("scan.lowConfidenceFix")
        );
        await lookupShelfPrice(payload.fields, payload.enrichHint);
        return;
      }

      if (status !== 200 || !payload.fields?.name) {
        const msg = payload.error || t("scan.failed");
        if (status === 429) {
          throw new Error(t("scan.tooManyRequests"));
        }
        if (status >= 500) {
          throw new Error(t("scan.serverScanError"));
        }
        throw new Error(msg);
      }

      const fields = payload.fields;
      const patch = scanFieldsToDraftPatch(fields);
      let proposedPrice: number | null = null;
      setDraft((prev) => {
        const merged = mergeScanPatchIntoDraft(prev, patch, fields.confidence);
        proposedPrice =
          prev.price == null && patch.price != null ? patch.price : null;
        return {
          ...merged,
          priceCurrency:
            prev.price == null && patch.price != null
              ? scanCurrency
              : prev.priceCurrency,
          cellarId: prev.cellarId ?? activeCellarId,
          location: prev.location || initialSlot || "",
        };
      });
      setLabelImageDataUrl(primaryLabel);
      setFromExisting(false);
      setSkipPriceWait(false);
      setStep("form");
      // Identity is ready — stop the camera spinner; price enrich is separate.
      setScanning(false);
      window.clearTimeout(timeoutId);
      if (scanAbortRef.current === abort) scanAbortRef.current = null;

      // Prefer a market price before the user saves: enrich whenever vision
      // left price/vivino incomplete (or the API flagged needsEnrich).
      const shouldEnrich =
        payload.needsEnrich || fields.price == null || fields.vivino == null;
      applyFieldsHint(
        fields,
        proposedPrice,
        shouldEnrich ? t("wine.priceLookingUp") : undefined
      );

      if (shouldEnrich) {
        await lookupShelfPrice(fields, payload.enrichHint);
      }
      return;
    } catch (e) {
      if (e instanceof DOMException && e.name === "AbortError") {
        setError(t("scan.scanAborted"));
      } else if (e instanceof TypeError) {
        setError(t("scan.scanNoConnection"));
      } else {
        setError(e instanceof Error ? e.message : t("scan.scanError"));
      }
    } finally {
      window.clearTimeout(timeoutId);
      if (scanAbortRef.current === abort) scanAbortRef.current = null;
      setScanning(false);
    }
  }

  function retryLastScan() {
    if (lastScanImages.length && !scanning) {
      void handleScanImages(lastScanImages);
    }
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (saving) return;
    if (!draft.name.trim()) {
      setError(t("wine.nameRequired"));
      return;
    }
    if (!draft.country.trim()) {
      setError(t("wine.countryRequired"));
      return;
    }

    const loc = parseLocation(draft.location);
    if (loc.slot && loc.slot !== "abajo") {
      const cellarId = draft.cellarId ?? activeCellarId;
      const taken = getWineBySlot(wines, loc.slot, cellarId);
      if (taken && taken.id !== editing?.id) {
        setError(t("wine.slotTaken", { slot: loc.slot, name: taken.name }));
        return;
      }
    }

    setSaving(true);
    setError("");
    try {
      const result = await onSubmit(
        {
          ...draft,
          cellarId:
            loc.slot === "abajo" || !loc.slot
              ? null
              : draft.cellarId ?? activeCellarId,
          location: loc.slot ?? "",
        },
        labelImageDataUrl ? { labelImageDataUrl } : undefined
      );
      if (result === false) {
        setError(t("cava.cloudSaveFailedShort"));
        return;
      }
      onClose();
    } finally {
      setSaving(false);
    }
  }

  const showingPick = !editing && step === "pick";
  const placingKnown = Boolean(prefillDraft) && !editing;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-[rgba(20,18,16,0.45)] p-0 sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="wine-form-title"
      onClick={onClose}
    >
      <div
        className="panel max-h-[92dvh] w-full max-w-lg overflow-y-auto rounded-t-[18px] p-4 sm:rounded-[14px] sm:p-5"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-start justify-between gap-3">
          <div>
            <h2 id="wine-form-title" className="display text-2xl text-ink">
              {editing
                ? t("wine.editWine")
                : showingPick
                  ? initialSlot
                    ? t("wine.pickSlotTitle", { slot: initialSlot })
                    : catalog.length === 0
                      ? t("wine.firstBottle")
                      : t("wine.whichBottle")
                  : fromExisting
                    ? prefillDraft
                      ? t("wine.addToCellarTitle")
                      : t("wine.anotherBottle")
                    : t("wine.newWine")}
            </h2>
            {placingKnown && prefillRating != null ? (
              <div className="mt-3">
                <CavataleRatingCard
                  rating={prefillRating}
                  parts={prefillParts}
                />
              </div>
            ) : null}
            <p className="mt-1 text-sm text-ink-soft">
              {editing
                ? t("wine.editSubtitle")
                : showingPick
                  ? initialSlot
                    ? t("wine.pickSlotHint", { slot: initialSlot })
                    : catalog.length === 0
                      ? t("wine.firstBottleHint")
                      : t("wine.pickOrNew")
                  : fromExisting
                    ? prefillDraft
                      ? t("wine.placeNowHint")
                      : t("wine.copiedDataHint")
                    : t("wine.completeNewWine")}
            </p>
            {!editing ? (
              <ol className="mt-3 flex flex-wrap items-center gap-1.5 text-[11px] uppercase tracking-[0.12em] text-ink-soft">
                {(
                  [
                    {
                      key: "photo",
                      label: t("wine.addStepPhoto"),
                      active: showingPick || Boolean(labelImageDataUrl),
                      done: Boolean(draft.name && !showingPick),
                    },
                    {
                      key: "price",
                      label: t("wine.addStepPrice"),
                      active: !showingPick && (enriching || draft.price != null),
                      done: draft.price != null,
                    },
                    {
                      key: "slot",
                      label: t("wine.addStepSlot"),
                      active: !showingPick && Boolean(draft.location),
                      done: Boolean(draft.location),
                    },
                  ] as const
                ).map((s, i) => (
                  <li key={s.key} className="inline-flex items-center gap-1.5">
                    {i > 0 ? <span aria-hidden>·</span> : null}
                    <span
                      className={
                        s.done
                          ? "font-medium text-[var(--wine)]"
                          : s.active
                            ? "font-medium text-ink"
                            : undefined
                      }
                    >
                      {s.label}
                    </span>
                  </li>
                ))}
              </ol>
            ) : null}
          </div>
          <button
            type="button"
            className="btn btn-ghost min-h-[40px] px-3 text-sm"
            onClick={onClose}
          >
            {t("common.close")}
          </button>
        </div>

        {showingPick ? (
          <div className="space-y-3">
            {(() => {
              // Always scan first — catalog is secondary (copies of bottles you already have).
              const catalogBlock =
                catalog.length > 0 ? (
                  <div className="border-t border-[var(--line)] pt-3">
                    <label className="block">
                      <span className="mb-1 block text-[11px] uppercase tracking-[0.14em] text-ink-soft">
                        {initialSlot
                          ? t("wine.slotFromCellar")
                          : t("wine.searchInCellar")}
                      </span>
                      <input
                        className={fieldClass}
                        value={catalogQuery}
                        onChange={(e) => setCatalogQuery(e.target.value)}
                        placeholder={t("filters.searchShortPlaceholder")}
                        enterKeyHint="search"
                      />
                    </label>

                    <p className="mt-2 text-[11px] uppercase tracking-[0.14em] text-ink-soft">
                      {t("wine.alreadyInCellar", {
                        count: filteredCatalog.length,
                      })}
                      {initialSlot
                        ? t("wine.goesToSlot", { slot: initialSlot })
                        : ""}
                    </p>

                    <ul className="mt-1.5 max-h-[min(28dvh,12rem)] space-y-1.5 overflow-y-auto overscroll-contain pr-0.5">
                      {filteredCatalog.length === 0 ? (
                        <li className="rounded-[10px] border border-dashed border-[var(--line)] px-3 py-4 text-sm text-ink-soft">
                          {t("wine.noCatalogMatches")}
                        </li>
                      ) : (
                        filteredCatalog.map((w) => {
                          const copies = wines.filter(
                            (x) => wineKey(x) === wineKey(w)
                          ).length;
                          return (
                            <li key={wineKey(w)}>
                              <button
                                type="button"
                                onClick={() => applyExisting(w)}
                                className="flex w-full items-start gap-2 rounded-[10px] border border-[var(--line)] bg-[rgba(255,252,247,0.55)] px-3 py-2.5 text-left transition hover:border-[rgba(110,31,44,0.35)] hover:bg-[rgba(110,31,44,0.06)]"
                              >
                                <span
                                  className="mt-0.5 text-base leading-none"
                                  aria-hidden
                                >
                                  {countryFlagEmoji[w.country] ?? "·"}
                                </span>
                                <span className="min-w-0 flex-1">
                                  <span className="block truncate font-medium text-ink">
                                    {w.name}
                                  </span>
                                  <span className="block truncate text-xs text-ink-soft">
                                    {[
                                      w.winery,
                                      w.vintage,
                                      w.cavataleRating != null
                                        ? formatCavataleRating(w.cavataleRating)
                                        : null,
                                    ]
                                      .filter(Boolean)
                                      .join(" · ")}
                                  </span>
                                </span>
                                <span className="shrink-0 text-xs text-ink-soft">
                                  {copies > 1
                                    ? t("wine.bottlesShort", { count: copies })
                                    : t("wine.bottlesShort", { count: 1 })}
                                </span>
                              </button>
                            </li>
                          );
                        })
                      )}
                    </ul>
                  </div>
                ) : null;

              const scanBlock = (
                <LabelPhotoCapture
                  images={scanImages}
                  onImagesChange={setScanImages}
                  scanning={scanning}
                  onIdentify={(urls) => void handleScanImages(urls)}
                  identifyLabel={t("scan.identifyPhotos")}
                  footer={
                    <button
                      type="button"
                      className="btn btn-ghost flex min-h-[48px] w-full items-center justify-center border border-[var(--line)]"
                      disabled={scanning}
                      onClick={startBlank}
                    >
                      {t("wine.writeByHand")}
                    </button>
                  }
                />
              );

              return (
                <>
                  {scanBlock}
                  {catalogBlock}
                </>
              );
            })()}
            {error ? (
              <div className="space-y-2">
                <p className="text-sm text-[var(--wine)]" role="alert">
                  {error}
                </p>
                {lastScanImages.length > 0 ? (
                  <button
                    type="button"
                    className="btn btn-ghost min-h-[40px] w-full border border-[var(--line)] text-sm disabled:opacity-60"
                    disabled={scanning}
                    onClick={() => retryLastScan()}
                  >
                    {t("wine.retryScan")}
                  </button>
                ) : null}
              </div>
            ) : null}
          </div>
        ) : (
          <form onSubmit={handleSubmit}>
            {placingKnown ? (
              <div className="mb-4 space-y-3">
                <div className="flex items-center gap-3">
                  {labelImageDataUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={labelImageDataUrl}
                      alt={t("wine.scannedLabelAlt")}
                      className="h-20 w-16 rounded-[14px] object-cover"
                    />
                  ) : null}
                  <div className="min-w-0">
                    <p className="text-lg font-bold leading-tight text-ink">
                      {draft.name}
                    </p>
                    <p className="mt-0.5 text-sm text-ink-soft">
                      {[draft.winery, draft.vintage].filter(Boolean).join(" · ")}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  className="min-h-[44px] text-base font-semibold text-ink underline-offset-2 hover:underline"
                  onClick={() => setShowCard((v) => !v)}
                >
                  {showCard ? t("wine.hideCard") : t("wine.correctCard")}
                </button>
              </div>
            ) : !editing ? (
              <button
                type="button"
                className="mb-3 text-sm text-ink-soft underline-offset-2 hover:text-ink hover:underline"
                onClick={() => {
                  setStep("pick");
                  setCatalogQuery("");
                  setScanHint("");
                }}
              >
                {catalog.length === 0
                  ? t("wine.scanOrWrite")
                  : t("wine.chooseFromCellar")}
              </button>
            ) : null}

            {placingKnown ? null : (
            <div className="mb-3 flex flex-col gap-2">
              <LabelPhotoCapture
                images={scanImages}
                onImagesChange={setScanImages}
                scanning={scanning}
                onIdentify={(urls) => void handleScanImages(urls)}
                busyTone="wine"
              />
              {scanHint ? (
                <p className="text-xs text-ink-soft">
                  {enriching && !scanHint.includes(t("scan.enriching").slice(0, 8))
                    ? `${scanHint} · ${t("scan.enriching")}`
                    : scanHint}
                </p>
              ) : enriching ? (
                <p className="text-xs text-ink-soft">{t("scan.enriching")}</p>
              ) : null}
              {!editing && onRequestStory && draft.name.trim() ? (
                <button
                  type="button"
                  className="btn btn-primary min-h-[44px] w-full text-sm disabled:opacity-60"
                  disabled={scanning || enriching}
                  onClick={() => onRequestStory(draft)}
                >
                  {t("scan.tellStoryNow")}
                </button>
              ) : null}
              {error && lastScanImages.length > 0 ? (
                <button
                  type="button"
                  className="text-xs text-ink-soft underline-offset-2 hover:text-ink hover:underline disabled:opacity-60"
                  disabled={scanning}
                  onClick={() => retryLastScan()}
                >
                  {t("wine.retryScan")}
                </button>
              ) : null}
              {labelImageDataUrl ? (
                <div className="flex items-center gap-3">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={labelImageDataUrl}
                    alt={t("wine.scannedLabelAlt")}
                    className="h-16 w-12 rounded-[8px] object-cover"
                  />
                  <p className="text-xs text-ink-soft">
                    {t("wine.labelWillSave")}
                  </p>
                </div>
              ) : null}
            </div>
            )}

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className={placingKnown && !showCard ? "hidden" : "contents"}>
              <label className="sm:col-span-2">
                <span className="mb-1 block text-[11px] uppercase tracking-[0.14em] text-ink-soft">
                  {t("wine.name")} *
                </span>
                <input
                  className={fieldClass}
                  value={draft.name}
                  onChange={(e) => patch("name", e.target.value)}
                  placeholder={t("wine.namePlaceholder")}
                  required
                  autoFocus={!fromExisting}
                  autoComplete="off"
                  autoCorrect="off"
                  spellCheck={false}
                />
              </label>

              <label>
                <span className="mb-1 block text-[11px] uppercase tracking-[0.14em] text-ink-soft">
                  {t("wine.winery")}
                </span>
                <input
                  className={fieldClass}
                  value={draft.winery}
                  onChange={(e) => patch("winery", e.target.value)}
                  autoComplete="off"
                  autoCorrect="off"
                  spellCheck={false}
                />
              </label>

              <label>
                <span className="mb-1 block text-[11px] uppercase tracking-[0.14em] text-ink-soft">
                  {t("wine.type")}
                </span>
                <select
                  className={fieldClass}
                  value={draft.type}
                  onChange={(e) => patch("type", e.target.value)}
                >
                  <option value="">{t("wine.choose")}</option>
                  <optgroup label={t("wine.typeGroupWine")}>
                    {WINE_TYPES.map((typeValue) => (
                      <option key={typeValue} value={typeValue}>
                        {wineTypeLabel(dict, typeValue)}
                      </option>
                    ))}
                  </optgroup>
                  <optgroup label={t("wine.typeGroupSpirit")}>
                    {SPIRIT_TYPES.map((typeValue) => (
                      <option key={typeValue} value={typeValue}>
                        {wineTypeLabel(dict, typeValue)}
                      </option>
                    ))}
                  </optgroup>
                  {draft.type &&
                  !(BOTTLE_TYPES as readonly string[]).includes(draft.type) ? (
                    <option value={draft.type}>{draft.type}</option>
                  ) : null}
                </select>
              </label>

              <label>
                <span
                  className={[
                    "mb-1 block text-[11px] uppercase tracking-[0.14em]",
                    draft.vintage == null && !isSpiritType(draft.type)
                      ? "text-[var(--wine)]"
                      : "text-ink-soft",
                  ].join(" ")}
                >
                  {t("wine.year")}
                  {draft.vintage == null && !isSpiritType(draft.type) ? (
                    <span className="ml-1 normal-case tracking-normal">
                      · {t("wine.vintageRecommended")}
                    </span>
                  ) : null}
                </span>
                <input
                  className={[
                    fieldClass,
                    draft.vintage == null && !isSpiritType(draft.type)
                      ? "border-[rgba(110,31,44,0.45)] bg-[rgba(110,31,44,0.04)]"
                      : "",
                  ]
                    .filter(Boolean)
                    .join(" ")}
                  inputMode="numeric"
                  value={draft.vintage ?? ""}
                  onChange={(e) =>
                    patch("vintage", parseOptionalNumber(e.target.value))
                  }
                  placeholder="2021"
                  autoFocus={Boolean(
                    scanHint &&
                      draft.vintage == null &&
                      !isSpiritType(draft.type)
                  )}
                />
                {draft.vintage == null ? (
                  <span
                    className={[
                      "mt-1 block text-xs",
                      isSpiritType(draft.type)
                        ? "text-ink-soft"
                        : "text-[var(--wine-deep)]",
                    ].join(" ")}
                  >
                    {isSpiritType(draft.type)
                      ? t("wine.vintageHintSpirit")
                      : t("wine.vintageHint")}
                  </span>
                ) : null}
              </label>
              </div>

              <label>
                <span className="mb-1 block text-[11px] uppercase tracking-[0.14em] text-ink-soft">
                  {t("wine.priceMxn")} · {display}
                  {enriching && !skipPriceWait ? (
                    <span className="ml-1 normal-case tracking-normal text-[var(--wine)]">
                      · {t("wine.priceLookingUp")}
                    </span>
                  ) : null}
                </span>
                <input
                  className={fieldClass}
                  inputMode="numeric"
                  value={
                    draft.price == null
                      ? ""
                      : toDisplay(
                          draft.price,
                          draft.priceCurrency ?? display
                        )
                  }
                  onChange={(e) => {
                    const n = parseOptionalNumber(e.target.value);
                    setDraft((prev) => {
                      if (n == null) return { ...prev, price: null };
                      const code = prev.priceCurrency ?? display;
                      return {
                        ...prev,
                        price: toStored(n, code),
                        priceCurrency: code,
                      };
                    });
                  }}
                  placeholder={
                    enriching && !skipPriceWait
                      ? t("wine.priceLookingUp")
                      : t("wine.pricePlaceholder")
                  }
                />
              </label>

              <label className={placingKnown && !showCard ? "hidden" : undefined}>
                <span className="mb-1 block text-[11px] uppercase tracking-[0.14em] text-ink-soft">
                  {t("wine.purchasePrice")} · {display}
                </span>
                <input
                  className={fieldClass}
                  inputMode="numeric"
                  value={
                    draft.purchasePrice == null
                      ? ""
                      : toDisplay(draft.purchasePrice, "MXN")
                  }
                  onChange={(e) => {
                    const n = parseOptionalNumber(e.target.value);
                    patch(
                      "purchasePrice",
                      n == null ? null : toStored(n, "MXN")
                    );
                  }}
                  placeholder={t("wine.purchasePricePlaceholder")}
                />
                <span className="mt-1 block text-xs text-ink-soft">
                  {t("wine.purchasePriceHint")}
                </span>
              </label>

              {!editing ? (
                <>
                  <label className="sm:col-span-2">
                    <span className="mb-1 block text-[11px] uppercase tracking-[0.14em] text-ink-soft">
                      {t("wine.furniture")}
                    </span>
                    <select
                      className={fieldClass}
                      value={draft.cellarId ?? activeCellarId ?? ""}
                      onChange={(e) => {
                        const nextId = e.target.value ? e.target.value : null;
                        setDraft((prev) => {
                          const loc = parseLocation(prev.location);
                          if (!loc.slot || loc.slot === "abajo") {
                            return { ...prev, cellarId: nextId };
                          }
                          const unit = cellars.find((c) => c.id === nextId);
                          if (!unit) return { ...prev, cellarId: nextId };
                          const stillFree = getEmptySlots(
                            wines,
                            unit.cols,
                            unit.rows,
                            unit.id
                          ).includes(loc.slot);
                          return {
                            ...prev,
                            cellarId: nextId,
                            location: stillFree ? prev.location : "",
                          };
                        });
                      }}
                    >
                      {cellars.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name} ({c.cols}×{c.rows.length})
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="sm:col-span-2">
                    <span className="mb-1 block text-[11px] uppercase tracking-[0.14em] text-ink-soft">
                      {t("wine.location")}
                    </span>
                    <select
                      className={fieldClass}
                      value={draft.location}
                      autoFocus={placingKnown}
                      onChange={(e) => patch("location", e.target.value)}
                    >
                      <option value="">{t("wine.noSlot")}</option>
                      <option value="abajo">{t("wine.belowOut")}</option>
                      {emptySlots.map((slot) => (
                        <option key={slot} value={slot}>
                          {t("wine.slotLabel", { slot })}
                        </option>
                      ))}
                    </select>
                  </label>
                </>
              ) : null}

              <div className={placingKnown && !showCard ? "hidden" : "contents"}>
              <label>
                <span className="mb-1 block text-[11px] uppercase tracking-[0.14em] text-ink-soft">
                  {t("wine.country")} *
                </span>
                <select
                  className={fieldClass}
                  value={draft.country}
                  onChange={(e) => patch("country", e.target.value)}
                >
                  <option value="">{t("wine.choose")}</option>
                  {Object.keys(countryFlagEmoji).map((c) => (
                    <option key={c} value={c}>
                      {countryFlagEmoji[c]} {countryDisplayName(c, locale)}
                    </option>
                  ))}
                  <option value="Otro">{countryDisplayName("Otro", locale)}</option>
                </select>
              </label>

              <label>
                <span className="mb-1 block text-[11px] uppercase tracking-[0.14em] text-ink-soft">
                  {t("wine.region")}
                </span>
                <input
                  className={fieldClass}
                  value={draft.region}
                  onChange={(e) => patch("region", e.target.value)}
                />
              </label>

              <label className="sm:col-span-2">
                <span className="mb-1 block text-[11px] uppercase tracking-[0.14em] text-ink-soft">
                  {t("wine.grape")}
                </span>
                <input
                  className={fieldClass}
                  value={draft.grape}
                  onChange={(e) => patch("grape", e.target.value)}
                  placeholder={t("wine.grapePlaceholder")}
                />
              </label>

              <label>
                <span className="mb-1 block text-[11px] uppercase tracking-[0.14em] text-ink-soft">
                  {t("wine.aging")}
                </span>
                <input
                  className={fieldClass}
                  value={draft.aging}
                  onChange={(e) => patch("aging", e.target.value)}
                  placeholder={t("wine.agingPlaceholder")}
                />
              </label>
              </div>

              {editing ? (
                <>
                  <label className="sm:col-span-2">
                    <span className="mb-1 block text-[11px] uppercase tracking-[0.14em] text-ink-soft">
                      {t("wine.furniture")}
                    </span>
                    <select
                      className={fieldClass}
                      value={draft.cellarId ?? activeCellarId ?? ""}
                      onChange={(e) => {
                        const nextId = e.target.value ? e.target.value : null;
                        setDraft((prev) => {
                          const loc = parseLocation(prev.location);
                          if (!loc.slot || loc.slot === "abajo") {
                            return { ...prev, cellarId: nextId };
                          }
                          const unit = cellars.find((c) => c.id === nextId);
                          if (!unit) return { ...prev, cellarId: nextId };
                          const stillFree = getEmptySlots(
                            wines,
                            unit.cols,
                            unit.rows,
                            unit.id
                          ).includes(loc.slot);
                          const keepOwn =
                            editing.cellarId === unit.id &&
                            editing.slot === loc.slot;
                          return {
                            ...prev,
                            cellarId: nextId,
                            location: stillFree || keepOwn ? prev.location : "",
                          };
                        });
                      }}
                    >
                      {cellars.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name} ({c.cols}×{c.rows.length})
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="sm:col-span-2">
                    <span className="mb-1 block text-[11px] uppercase tracking-[0.14em] text-ink-soft">
                      {t("wine.location")}
                    </span>
                    <select
                      className={fieldClass}
                      value={draft.location}
                      onChange={(e) => patch("location", e.target.value)}
                    >
                      <option value="">{t("wine.noSlot")}</option>
                      <option value="abajo">{t("wine.belowOut")}</option>
                      {emptySlots.map((slot) => (
                        <option key={slot} value={slot}>
                          {t("wine.slotLabel", { slot })}
                        </option>
                      ))}
                    </select>
                  </label>
                </>
              ) : null}
            </div>

            {error ? (
              <p className="mt-3 text-sm text-[var(--wine)]" role="alert">
                {error}
              </p>
            ) : null}

            <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <button
                type="button"
                className="btn btn-ghost min-h-[44px]"
                onClick={onClose}
                disabled={scanning}
              >
                {t("common.cancel")}
              </button>
              {!editing && enriching && !skipPriceWait ? (
                <button
                  type="button"
                  className="btn btn-ghost min-h-[44px]"
                  onClick={() => {
                    setSkipPriceWait(true);
                    enrichAbortRef.current?.abort();
                  }}
                >
                  {t("wine.addWithoutPrice")}
                </button>
              ) : null}
              <button
                type="submit"
                className="btn btn-primary min-h-[44px]"
                disabled={
                  saving ||
                  scanning ||
                  (!editing && enriching && !skipPriceWait)
                }
              >
                {editing
                  ? t("wine.saveChanges")
                  : enriching && !skipPriceWait
                    ? t("wine.addWhileEnriching")
                    : t("wine.addToCellar")}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
