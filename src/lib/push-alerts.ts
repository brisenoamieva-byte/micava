import { wineIdentityKey } from "@/lib/analytics";
import { drinkStatus, isInDrinkWindow } from "@/lib/drink-window";
import { getDictionary, translate } from "@/lib/i18n/translate";
import type { Locale } from "@/lib/i18n/types";
import { PUSH_FOCUS_URL, type PushPayload } from "@/lib/push-payload";
import type { Wine } from "@/lib/types";

export const PEAK_COOLDOWN_MS = 18 * 60 * 60 * 1000;
export const READY_INTERVAL_MS = 7 * 24 * 60 * 60 * 1000;

export type PushAlertState = {
  peakIds: string[];
  lastPeakAt: number | null;
  lastReadyAt: number | null;
  seeded: boolean;
};

export type DrinkPushPlan =
  | { action: "seed"; next: PushAlertState }
  | { action: "skip"; next: PushAlertState }
  | { action: "send"; kind: "peak" | "ready"; payload: PushPayload; next: PushAlertState };

function idsOf(wines: Wine[], year: number): string[] {
  return wines
    .filter((wine) => drinkStatus(wine, year) === "peak")
    .map((wine) => wineIdentityKey(wine));
}

function translator(locale: Locale) {
  const dict = getDictionary(locale);
  return (key: string, params?: Record<string, string | number>) =>
    translate(dict, key, params);
}

/**
 * Decide the next peak / ready push.
 * First run only seeds current peaks, same as the in-app opt-in.
 */
export function planDrinkPush(input: {
  wines: Wine[];
  state: PushAlertState;
  locale: Locale;
  now?: number;
  year?: number;
}): DrinkPushPlan {
  const now = input.now ?? Date.now();
  const year = input.year ?? new Date(now).getFullYear();
  const peakWines = input.wines.filter((wine) => drinkStatus(wine, year) === "peak");
  const peakIds = idsOf(input.wines, year);
  const readyCount = input.wines.filter((wine) => isInDrinkWindow(wine, year)).length;
  const t = translator(input.locale);

  if (!input.state.seeded) {
    return {
      action: "seed",
      next: {
        peakIds,
        lastPeakAt: input.state.lastPeakAt,
        lastReadyAt: input.state.lastReadyAt,
        seeded: true,
      },
    };
  }

  const previous = new Set(input.state.peakIds);
  const newcomers = peakWines.filter((wine) => !previous.has(wineIdentityKey(wine)));
  const seen: PushAlertState = {
    ...input.state,
    peakIds,
    seeded: true,
  };

  const peakDue =
    newcomers.length > 0 &&
    (input.state.lastPeakAt == null || now - input.state.lastPeakAt >= PEAK_COOLDOWN_MS);

  if (peakDue) {
    const names = newcomers
      .slice(0, 2)
      .map((wine) => wine.name)
      .filter(Boolean);
    const body =
      newcomers.length === 1 && names[0]
        ? t("notify.peakBodyOne", { name: names[0] })
        : t("notify.peakBodyMany", {
            count: newcomers.length,
            names: names.join(", "),
          });
    return {
      action: "send",
      kind: "peak",
      payload: { title: t("notify.peakTitle"), body, url: PUSH_FOCUS_URL },
      next: { ...seen, lastPeakAt: now },
    };
  }

  const readyDue =
    readyCount > 0 &&
    (input.state.lastReadyAt == null || now - input.state.lastReadyAt >= READY_INTERVAL_MS);

  if (readyDue) {
    const body =
      peakWines.length > 0
        ? t("notify.drinkBodyPeak", { peak: peakWines.length, count: readyCount })
        : t("notify.drinkBody", { count: readyCount });
    return {
      action: "send",
      kind: "ready",
      payload: { title: t("notify.drinkTitle"), body, url: PUSH_FOCUS_URL },
      next: { ...seen, lastReadyAt: now },
    };
  }

  return { action: "skip", next: seen };
}

export function emptyPushAlertState(): PushAlertState {
  return { peakIds: [], lastPeakAt: null, lastReadyAt: null, seeded: false };
}
