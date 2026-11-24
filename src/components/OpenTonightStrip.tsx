"use client";

import { useMemo } from "react";
import { DrinkWindowBadge } from "@/components/DrinkWindowBadge";
import { useT } from "@/lib/i18n";
import { formatOpenTonightWhy, rankOpenTonight } from "@/lib/open-tonight";
import type { Wine } from "@/lib/types";
import { formatCavataleRating } from "@/lib/wines";

type Props = {
  wines: Wine[];
  /** Open the recommended bottle card. */
  onSelectWine: (wine: Wine) => void;
  /** Jump to the bottle on the map. */
  onLocateWine: (wine: Wine) => void;
  /** Start tasting memory / remove from cellar. */
  onOpenedWine: (wine: Wine) => void;
  /** Optional: full Abrir hoy in Resumen (secondary). */
  onOpenTonight?: () => void;
};

/**
 * Mobile shortcut for Abrir hoy — one pick, open or map in one tap.
 */
export function OpenTonightStrip({
  wines,
  onSelectWine,
  onLocateWine,
  onOpenedWine,
  onOpenTonight,
}: Props) {
  const t = useT();
  const top = useMemo(() => rankOpenTonight(wines, 1, "week")[0] ?? null, [wines]);
  if (!top) return null;

  const w = top.wine;
  const why = formatOpenTonightWhy(top, t);

  return (
    <div className="mb-3 rounded-[12px] border border-[rgba(110,31,44,0.22)] bg-[rgba(110,31,44,0.06)] p-3.5">
      <button
        type="button"
        className="flex w-full items-start justify-between gap-2 rounded-[8px] text-left transition hover:bg-[rgba(110,31,44,0.05)]"
        onClick={() => onSelectWine(w)}
      >
        <div className="min-w-0">
          <p className="micro-label text-[var(--wine)]">
            {t("cava.quickOpenTonight")}
          </p>
          <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
            <p className="truncate text-base font-medium text-ink">{w.name}</p>
            <DrinkWindowBadge wine={w} />
          </div>
          {why ? (
            <p className="mt-1.5 text-sm leading-snug text-ink-soft">{why}</p>
          ) : (
            <p className="mt-1.5 text-sm text-ink-soft">
              {t("stats.openTonightHeroLead")}
            </p>
          )}
        </div>
        {w.cavataleRating != null ? (
          <p className="display shrink-0 text-2xl leading-none text-ink">
            {formatCavataleRating(w.cavataleRating)}
          </p>
        ) : null}
      </button>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <button
          type="button"
          className="btn btn-primary min-h-[48px] flex-1 px-3 text-base"
          onClick={() => onOpenedWine(w)}
        >
          {t("wine.opened")}
        </button>
        <button
          type="button"
          className="btn btn-ghost min-h-[48px] border border-[var(--line)] px-3 text-base"
          onClick={() => onLocateWine(w)}
        >
          {t("cava.takeToMap")}
        </button>
        {onOpenTonight ? (
          <button
            type="button"
            className="min-h-[44px] text-sm text-ink-soft underline-offset-2 hover:text-ink hover:underline"
            onClick={onOpenTonight}
          >
            {t("cava.openTonightSeeAll")}
          </button>
        ) : null}
      </div>
    </div>
  );
}
