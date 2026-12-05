"use client";

import type { Wine } from "@/lib/types";
import { useT } from "@/lib/i18n";

type CellarName = { id: string; name: string };

type Props = {
  wine: Wine;
  cellars: CellarName[];
  onOpened: () => void;
  onRemove: () => void;
  onView: () => void;
  onMove: () => void;
};

function placeLine(wine: Wine, cellars: CellarName[], none: string, below: string) {
  if (!wine.slot || wine.slot === "abajo") {
    return wine.slot === "abajo" ? below : none;
  }
  const unit = cellars.find((c) => c.id === wine.cellarId)?.name;
  return unit ? `${unit} · ${wine.slot}` : wine.slot;
}

/** Phone actions for the bottle you just tapped on the map. */
export function SelectedBottleBar({
  wine,
  cellars,
  onOpened,
  onRemove,
  onView,
  onMove,
}: Props) {
  const t = useT();
  const place = placeLine(
    wine,
    cellars,
    t("wine.noLocation"),
    t("wine.belowOut")
  );

  return (
    <div className="map-bottle-dock" role="region" aria-label={wine.name}>
      <div className="mx-auto max-w-lg">
        <div className="flex items-baseline justify-between gap-3">
          <p className="min-w-0 truncate text-base font-bold text-ink">
            {wine.name}
          </p>
          <p className="shrink-0 text-sm font-bold text-[var(--wine-deep)]">
            {place}
          </p>
        </div>
        <div className="mt-2 grid grid-cols-3 gap-2">
          <button
            type="button"
            className="btn btn-primary min-h-[48px] w-full px-2 text-base"
            onClick={onOpened}
          >
            {t("wine.opened")}
          </button>
          <button
            type="button"
            className="btn btn-ghost min-h-[48px] w-full px-2 text-base"
            onClick={onRemove}
          >
            {t("wine.remove")}
          </button>
          <button
            type="button"
            className="btn btn-ghost min-h-[48px] w-full px-2 text-base"
            onClick={onMove}
          >
            {t("wine.move")}
          </button>
        </div>
        <button
          type="button"
          className="mt-1 min-h-[36px] w-full text-sm font-semibold text-[var(--wine)]"
          onClick={onView}
        >
          {t("wine.seeBottle")}
        </button>
      </div>
    </div>
  );
}
