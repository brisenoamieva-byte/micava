"use client";

import { DrinkWindowBadge } from "@/components/DrinkWindowBadge";
import {
  computeDrinkWindow,
  drinkStatus,
} from "@/lib/drink-window";
import { useLocale, useT, wineTypeLabel } from "@/lib/i18n";
import type { KimiResearch } from "@/lib/kimi-research";
import { useMoney } from "@/lib/money-provider";
import type { EncounterDraft } from "@/lib/types";

type Props = {
  identity: EncounterDraft;
  research: KimiResearch;
};

/** Facts that belong on an unsaved bottle: price, window, pairing, grape. */
export function UnsavedBottleFacts({ identity, research }: Props) {
  const t = useT();
  const { dict } = useLocale();
  const { format, original } = useMoney();
  const price = research.kimiPrice;
  const currency = research.kimiPriceCurrency ?? "MXN";
  const window = computeDrinkWindow(identity);
  const status = drinkStatus(identity);
  const hint = status !== "unknown" ? t(`drinkWindow.hint.${status}`) : "";
  const facts = [
    identity.type ? wineTypeLabel(dict, identity.type) : "",
    identity.grape,
    identity.aging,
    identity.region,
  ]
    .map((value) => value.trim())
    .filter(Boolean);
  const pairings = research.kimiPairings?.filter((item) => item.trim()) ?? [];

  return (
    <div className="space-y-3">
      {facts.length ? (
        <p className="text-sm text-ink-soft">{facts.join(" · ")}</p>
      ) : null}

      <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
        {price != null ? (
          <p className="text-sm text-ink">
            <span className="text-ink-soft">{t("wine.price")}: </span>
            {format(price, currency)}
            {original(price, currency) ? (
              <span className="text-ink-soft"> · {original(price, currency)}</span>
            ) : null}
          </p>
        ) : (
          <p className="text-sm text-ink-soft">{t("wine.priceUnconfirmed")}</p>
        )}
        <DrinkWindowBadge wine={identity} size="md" />
      </div>
      {price != null ? (
        <p className="text-xs leading-relaxed text-ink-soft">
          {research.kimiPriceSource === "international"
            ? t("wine.priceNoteIntl")
            : t("wine.priceNoteLocal")}
        </p>
      ) : null}

      {identity.vintage == null ? (
        <p className="text-xs text-ink-soft">{t("wine.vintageMissingDetail")}</p>
      ) : window ? (
        <p className="text-xs text-ink-soft">
          {t("drinkWindow.range", {
            from: window.drinkFrom,
            peak: window.drinkPeak,
            by: window.drinkBy,
          })}
          {hint ? ` · ${hint}` : ""}
        </p>
      ) : null}

      {pairings.length ? (
        <div>
          <p className="micro-label text-[var(--wine)]">{t("wine.mesaLabel")}</p>
          <p className="mt-1 text-sm text-ink">
            <span className="text-ink-soft">{t("wine.suggestedPairing")}: </span>
            {pairings.join(" · ")}
          </p>
          {research.kimiPairingNote ? (
            <p className="mt-1 text-sm leading-relaxed text-ink-soft">
              {research.kimiPairingNote}
            </p>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
