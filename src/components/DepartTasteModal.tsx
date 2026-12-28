"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { AiTheaterStatus } from "@/components/AiTheaterStatus";
import type { KimiResearch } from "@/lib/kimi-research";
import { resolveLabelImageUrl } from "@/lib/label-image";
import { imageFileToDataUrl } from "@/lib/scan-label";
import { buildWineShareText, shareOrCopyText } from "@/lib/share-wine";
import type { DepartAction, DepartExtras, Wine } from "@/lib/types";
import { useLocale, useT } from "@/lib/i18n";
import { clientCountryCodeHint } from "@/lib/market-geo";

type Props = {
  open: boolean;
  wine: Wine | null;
  action: DepartAction;
  onClose: () => void;
  onConfirm: (extras: DepartExtras) => void;
  /** Persist discovery so it stays on the wine / history memory. */
  onSaveDiscovery?: (wine: Wine, research: KimiResearch) => void;
};

type DiscoveryBits = {
  story: string | null;
  curiosity: string | null;
  talkHook: string | null;
};

function bitsFromWine(wine: Wine | null): DiscoveryBits {
  return {
    story: wine?.kimiSummary ?? null,
    curiosity: wine?.kimiCuriosity ?? null,
    talkHook: wine?.kimiTalkHook ?? null,
  };
}

function hasBits(d: DiscoveryBits): boolean {
  return Boolean(d.story || d.curiosity || d.talkHook);
}

export function DepartTasteModal(props: Props) {
  if (!props.open || !props.wine) return null;
  return (
    <DepartTasteSheet
      key={`${props.wine.id}:${props.action}`}
      {...props}
      wine={props.wine}
    />
  );
}

/** Mounted per wine and action, so every opening starts from a clean form. */
function DepartTasteSheet({
  wine,
  action,
  onClose,
  onConfirm,
  onSaveDiscovery,
}: Omit<Props, "open" | "wine"> & { wine: Wine }) {
  const t = useT();
  const { locale } = useLocale();
  const cameraRef = useRef<HTMLInputElement>(null);
  const galleryRef = useRef<HTMLInputElement>(null);
  const [myRating, setMyRating] = useState<number | null>(null);
  const [note, setNote] = useState("");
  const [photoDataUrl, setPhotoDataUrl] = useState<string | null>(null);
  const [existingLabelSrc, setExistingLabelSrc] = useState<string | null>(null);
  const [photoBusy, setPhotoBusy] = useState(false);
  const [discovery, setDiscovery] = useState<DiscoveryBits>(() =>
    bitsFromWine(wine)
  );
  const [loadingStory, setLoadingStory] = useState(
    () => !hasBits(bitsFromWine(wine)) && action !== "removed"
  );
  const [storyError, setStoryError] = useState("");
  const [shareHint, setShareHint] = useState<string | null>(null);

  const titleKey =
    action === "opened"
      ? "depart.openedTitle"
      : action === "gifted"
        ? "depart.giftedTitle"
        : "depart.removedTitle";
  const submitKey =
    action === "opened"
      ? "depart.openedSubmit"
      : action === "gifted"
        ? "depart.giftedSubmit"
        : "depart.removedSubmit";
  const leadKey =
    action === "opened"
      ? "depart.openedLead"
      : action === "gifted"
        ? "depart.giftedLead"
        : "depart.removedLead";

  useEffect(() => {
    let cancelled = false;
    void resolveLabelImageUrl(wine.labelImageUrl).then((src) => {
      if (!cancelled) setExistingLabelSrc(src);
    });

    if (hasBits(bitsFromWine(wine)) || action === "removed") {
      return () => {
        cancelled = true;
      };
    }

    const wineSnapshot = wine;
    void (async () => {
      try {
        const countryCode = clientCountryCodeHint();
        const res = await fetch("/api/research-wine", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name: wineSnapshot.name,
            winery: wineSnapshot.winery,
            country: wineSnapshot.country,
            region: wineSnapshot.region,
            type: wineSnapshot.type,
            grape: wineSnapshot.grape,
            aging: wineSnapshot.aging,
            vintage: wineSnapshot.vintage,
            vivino: wineSnapshot.vivino,
            kimiVivino: wineSnapshot.kimiVivino,
            cavataleRating: wineSnapshot.cavataleRating,
            cavataleEvidence: wineSnapshot.cavataleEvidence,
            price: wineSnapshot.price,
            locale,
            ...(countryCode ? { countryCode } : {}),
          }),
        });
        const raw = await res.text();
        let payload: { error?: string; research?: KimiResearch } = {};
        try {
          payload = JSON.parse(raw) as {
            error?: string;
            research?: KimiResearch;
          };
        } catch {
          throw new Error(
            res.ok ? t("scan.unexpectedFormat") : t("errors.generic")
          );
        }
        if (!res.ok || !payload.research) {
          throw new Error(payload.error || t("scan.couldNotTellStory"));
        }
        if (cancelled) return;
        const research = payload.research;
        setDiscovery({
          story: research.kimiSummary,
          curiosity: research.kimiCuriosity,
          talkHook: research.kimiTalkHook,
        });
        onSaveDiscovery?.(wineSnapshot, research);
      } catch (e) {
        if (!cancelled) {
          setStoryError(
            e instanceof Error ? e.message : t("scan.couldNotTellStory")
          );
        }
      } finally {
        if (!cancelled) setLoadingStory(false);
      }
    })();

    return () => {
      cancelled = true;
    };
    // Intentional: runs once per mount (one wine and action).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    onConfirm({
      myRating,
      note: note.trim() || null,
      photoDataUrl: photoDataUrl || null,
    });
  }

  async function handleShareStory() {
    if (!wine) return;
    const text = buildWineShareText(
      wine,
      {
        story: discovery.story,
        curiosity: discovery.curiosity,
        talkHook: discovery.talkHook,
      },
      locale
    );
    const result = await shareOrCopyText(text, wine.name);
    if (result === "copied") {
      setShareHint(t("depart.copiedWhatsapp"));
      window.setTimeout(() => setShareHint(null), 2500);
    }
  }

  async function onPickFile(file: File | null) {
    if (!file) return;
    setPhotoBusy(true);
    try {
      const { dataUrl } = await imageFileToDataUrl(file, 1280, 0.82);
      setPhotoDataUrl(dataUrl);
    } catch {
      /* ignore bad image */
    } finally {
      setPhotoBusy(false);
    }
  }

  const showDiscovery = action === "opened" || action === "gifted";
  const showTaste = action !== "removed";
  const previewSrc = photoDataUrl || existingLabelSrc;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-[rgba(20,18,16,0.45)] p-4 sm:items-center"
      role="dialog"
      aria-modal="true"
      aria-labelledby="depart-taste-title"
      onClick={onClose}
    >
      <form
        className="panel max-h-[92dvh] w-full max-w-md overflow-y-auto p-5 shadow-lg"
        onClick={(e) => e.stopPropagation()}
        onSubmit={handleSubmit}
      >
        <p className="text-sm font-semibold text-ink-soft">
          {wine.name}
          {wine.winery ? ` · ${wine.winery}` : ""}
          {wine.vintage ? ` · ${wine.vintage}` : ""}
          {wine.slot && wine.slot !== "abajo"
            ? ` · ${wine.slot}`
            : wine.slot === "abajo"
              ? ` · ${t("wine.belowOut")}`
              : ""}
        </p>
        <h2 id="depart-taste-title" className="display mt-1 text-3xl text-ink">
          {t(titleKey)}
        </h2>
        <p className="mt-1 text-sm text-ink-soft">{t(leadKey)}</p>

        {showTaste ? (
          <div className="mt-5 space-y-4 rounded-[12px] border border-[rgba(110,31,44,0.18)] bg-[rgba(110,31,44,0.05)] p-3.5">
            <p className="text-[11px] font-medium uppercase tracking-[0.14em] text-[var(--wine)]">
              {action === "opened"
                ? t("depart.tasteMemory")
                : t("depart.ratingOptional")}
            </p>

            <fieldset>
              <legend className="mb-2 text-[11px] uppercase tracking-[0.14em] text-ink-soft">
                {action === "opened"
                  ? t("depart.yourRating")
                  : t("depart.ratingOptional")}
              </legend>
              <div className="flex flex-wrap gap-2">
                {[1, 2, 3, 4, 5].map((n) => {
                  const active = myRating === n;
                  return (
                    <button
                      key={n}
                      type="button"
                      onClick={() => setMyRating(n)}
                      className={[
                        "min-h-[44px] min-w-[44px] rounded-[10px] border text-sm font-medium transition",
                        active
                          ? "border-[var(--wine)] bg-[rgba(110,31,44,0.12)] text-ink"
                          : "border-[var(--line)] bg-[rgba(255,252,247,0.7)] text-ink-soft hover:border-[rgba(110,31,44,0.3)]",
                      ].join(" ")}
                      aria-pressed={active}
                      aria-label={t("depart.ratingAria", { n })}
                    >
                      {n}
                    </button>
                  );
                })}
              </div>
              <p className="mt-1.5 text-xs text-ink-soft">
                {action === "opened"
                  ? t("depart.ratingScale")
                  : t("depart.ratingMemory")}
              </p>
            </fieldset>

            <label className="block">
              <span className="mb-1 block text-[11px] uppercase tracking-[0.14em] text-ink-soft">
                {t("depart.shortNote")}
              </span>
              <textarea
                value={note}
                onChange={(e) => setNote(e.target.value.slice(0, 220))}
                rows={3}
                placeholder={
                  action === "opened"
                    ? t("depart.openedNotePlaceholder")
                    : t("depart.giftedNotePlaceholder")
                }
                className="w-full rounded-[10px] border border-[var(--line)] bg-[rgba(255,252,247,0.95)] px-3 py-2.5 text-sm outline-none focus:border-[rgba(122,36,48,0.45)]"
              />
              <span className="mt-1 block text-right text-[10px] text-ink-soft">
                {note.length}/220
              </span>
            </label>

            {action === "opened" ? (
              <div>
                <p className="mb-1.5 text-[11px] uppercase tracking-[0.14em] text-ink-soft">
                  {t("depart.tastePhoto")}
                </p>
                {previewSrc ? (
                  <div className="relative overflow-hidden rounded-[10px] border border-[var(--line)] bg-[rgba(20,18,16,0.04)]">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={previewSrc}
                      alt={t("depart.tastePhotoAlt")}
                      className="mx-auto max-h-40 w-full object-contain"
                    />
                    {photoDataUrl ? (
                      <button
                        type="button"
                        className="absolute right-2 top-2 rounded-[8px] bg-[rgba(20,18,16,0.7)] px-2 py-1 text-[11px] text-white"
                        onClick={() => setPhotoDataUrl(null)}
                      >
                        {t("common.remove")}
                      </button>
                    ) : null}
                  </div>
                ) : null}
                <div className="mt-2 flex flex-wrap gap-2">
                  <button
                    type="button"
                    className="btn btn-ghost min-h-[40px] border border-[var(--line)] px-3 text-sm"
                    disabled={photoBusy}
                    onClick={() => cameraRef.current?.click()}
                  >
                    {t("depart.photoCamera")}
                  </button>
                  <button
                    type="button"
                    className="btn btn-ghost min-h-[40px] border border-[var(--line)] px-3 text-sm"
                    disabled={photoBusy}
                    onClick={() => galleryRef.current?.click()}
                  >
                    {t("depart.photoGallery")}
                  </button>
                </div>
                <p className="mt-1.5 text-xs text-ink-soft">
                  {t("depart.tastePhotoHint")}
                </p>
                <input
                  ref={cameraRef}
                  type="file"
                  accept="image/*"
                  capture="environment"
                  className="hidden"
                  onChange={(e) => {
                    void onPickFile(e.target.files?.[0] ?? null);
                    e.target.value = "";
                  }}
                />
                <input
                  ref={galleryRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => {
                    void onPickFile(e.target.files?.[0] ?? null);
                    e.target.value = "";
                  }}
                />
              </div>
            ) : null}
          </div>
        ) : null}

        {showDiscovery ? (
          <div className="mt-5 space-y-3 border-t border-[var(--line)] pt-4">
            <AiTheaterStatus active={loadingStory} />
            {storyError ? (
              <p className="text-sm text-[var(--wine)]">{storyError}</p>
            ) : null}
            {!loadingStory && hasBits(discovery) ? (
              <>
                {discovery.talkHook ? (
                  <div className="tale-hook">
                    <p className="tale-hook-label text-[11px] uppercase tracking-[0.16em]">
                      {action === "opened"
                        ? t("wine.talkHook")
                        : t("depart.tellThem")}
                    </p>
                    <p className="display mt-2 text-[1.25rem] leading-snug">
                      {discovery.talkHook}
                    </p>
                  </div>
                ) : null}
                {discovery.story ? (
                  <div className="reveal-in-delay">
                    <p className="text-[11px] uppercase tracking-[0.14em] text-ink-soft">
                      {t("wine.story")}
                    </p>
                    <p className="mt-1.5 text-sm leading-relaxed text-ink">
                      {discovery.story}
                    </p>
                  </div>
                ) : null}
                {discovery.curiosity ? (
                  <div className="reveal-in-delay">
                    <p className="text-[11px] uppercase tracking-[0.14em] text-ink-soft">
                      {t("wine.curiosity")}
                    </p>
                    <p className="mt-1.5 text-sm leading-relaxed text-ink">
                      {discovery.curiosity}
                    </p>
                  </div>
                ) : null}
                <button
                  type="button"
                  className="btn btn-ghost min-h-[44px] w-full border border-[var(--line)] text-sm"
                  onClick={() => void handleShareStory()}
                >
                  {shareHint ?? t("depart.shareWhatsapp")}
                </button>
              </>
            ) : null}
            {!loadingStory && !hasBits(discovery) && !storyError ? (
              <p className="text-sm text-ink-soft">{t("depart.noStoryYet")}</p>
            ) : null}
          </div>
        ) : null}

        <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <button
            type="button"
            className="btn btn-ghost min-h-[44px]"
            onClick={onClose}
          >
            {t("common.cancel")}
          </button>
          <button type="submit" className="btn btn-primary min-h-[44px]">
            {t(submitKey)}
          </button>
        </div>
      </form>
    </div>
  );
}
