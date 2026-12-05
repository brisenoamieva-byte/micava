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
    <div className="mb-3 rounded-[18px] border border-[var(--line)] bg-[var(--surface-solid)] p-3.5 shadow-[0_8px_24px_rgba(28,22,18,0.06)]">
      <p className="text-lg font-bold leading-none tracking-tight text-[var(--wine-deep)]">
        {place}
      </p>
      <p className="mt-1.5 text-base font-semibold leading-snug text-ink">
        {wine.name}
      </p>
      <div className="mt-3 grid grid-cols-1 gap-2">
        <button
          type="button"
          className="btn btn-primary min-h-[52px] w-full text-base"
          onClick={onOpened}
        >
          {t("wine.opened")}
        </button>
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            className="btn btn-ghost min-h-[48px] border border-[var(--line)] text-base"
            onClick={onRemove}
          >
            {t("wine.remove")}
          </button>
          <button
            type="button"
            className="btn btn-ghost min-h-[48px] border border-[var(--line)] text-base"
            onClick={onMove}
          >
            {t("wine.move")}
          </button>
        </div>
        <button
          type="button"
          className="min-h-[44px] text-base font-medium text-ink underline-offset-2 hover:underline"
          onClick={onView}
        >
          {t("wine.seeBottle")}
        </button>
      </div>
    </div>
  );
}
