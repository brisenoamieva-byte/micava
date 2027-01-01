"use client";

import { useEffect, useMemo, useState } from "react";
import { wineIdentityKey } from "@/lib/analytics";
import { drinkStatus, isInDrinkWindow } from "@/lib/drink-window";
import { useLocale, useT } from "@/lib/i18n";
import { track } from "@/lib/telemetry";
import type { Wine } from "@/lib/types";
import { useHydrated, useLocalStorage } from "@/lib/use-browser-state";

const PREF_KEY = "cavatale.notify.drinkWindow";
const LAST_DIGEST_KEY = "cavatale.notify.drinkWindow.lastAt";
const PEAK_IDS_KEY = "cavatale.notify.peakIds";
const LAST_PEAK_KEY = "cavatale.notify.peak.lastAt";
const WEEK_MS = 7 * 24 * 60 * 60 * 1000;
const PEAK_COOLDOWN_MS = 18 * 60 * 60 * 1000;
const FOCUS_URL = "/cava?mode=stats&focus=open-tonight";

type Props = {
  wines: Wine[];
};

function vapidPublicKey(): string {
  return process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY?.trim() ?? "";
}

function urlBase64ToUint8Array(base64: string): Uint8Array<ArrayBuffer> {
  const padding = "=".repeat((4 - (base64.length % 4)) % 4);
  const raw = atob((base64 + padding).replace(/-/g, "+").replace(/_/g, "/"));
  const out = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

async function showLocalNotification(title: string, body: string) {
  const reg = await navigator.serviceWorker?.ready;
  if (reg?.showNotification) {
    await reg.showNotification(title, {
      body,
      icon: "/icons/icon-192.png",
      badge: "/icons/icon-192.png",
      tag: "cavatale-drink-window",
      data: { url: FOCUS_URL },
    });
    return;
  }
  if ("Notification" in window) {
    new Notification(title, { body, icon: "/icons/icon-192.png" });
  }
}

function readPeakIds(): Set<string> {
  try {
    const raw = localStorage.getItem(PEAK_IDS_KEY);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return new Set();
    return new Set(parsed.filter((x): x is string => typeof x === "string"));
  } catch {
    return new Set();
  }
}

function writePeakIds(ids: Set<string>) {
  try {
    localStorage.setItem(PEAK_IDS_KEY, JSON.stringify([...ids]));
  } catch {
    /* ignore */
  }
}

async function currentPushEndpoint(): Promise<string | null> {
  if (!("serviceWorker" in navigator) || !("PushManager" in window)) return null;
  const reg = await navigator.serviceWorker.ready;
  const sub = await reg.pushManager.getSubscription();
  return sub?.endpoint ?? null;
}

async function subscribePush(locale: string): Promise<boolean> {
  const key = vapidPublicKey();
  if (!key || !("serviceWorker" in navigator) || !("PushManager" in window)) {
    return false;
  }
  const reg = await navigator.serviceWorker.ready;
  const sub = await reg.pushManager.subscribe({
    userVisibleOnly: true,
    applicationServerKey: urlBase64ToUint8Array(key),
  });
  const json = sub.toJSON();
  const res = await fetch("/api/push/subscribe", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      endpoint: json.endpoint,
      keys: json.keys,
      locale,
    }),
  });
  if (!res.ok) {
    await sub.unsubscribe().catch(() => undefined);
    return false;
  }
  return true;
}

async function unsubscribePush(): Promise<void> {
  if (!("serviceWorker" in navigator) || !("PushManager" in window)) return;
  const reg = await navigator.serviceWorker.ready;
  const sub = await reg.pushManager.getSubscription();
  if (!sub) return;
  const endpoint = sub.endpoint;
  await sub.unsubscribe().catch(() => undefined);
  await fetch("/api/push/subscribe", {
    method: "DELETE",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ endpoint }),
  }).catch(() => undefined);
}

/**
 * Opt-in alerts:
 * - With a VAPID key, the server can ping when the app is closed.
 * - Without it, the previous local pings still run when the app opens.
 */
export function DrinkWindowNotifyOptIn({ wines }: Props) {
  const t = useT();
  const { locale } = useLocale();
  const hydrated = useHydrated();
  const [askedPerm, setPerm] = useState<NotificationPermission | null>(null);
  const perm: NotificationPermission | "unsupported" =
    askedPerm ??
    (!hydrated
      ? "default"
      : "Notification" in window
        ? Notification.permission
        : "unsupported");
  const [enabledStored, setEnabledStored] = useLocalStorage(PREF_KEY);
  const enabled = enabledStored === "1";
  const [busy, setBusy] = useState(false);
  const [pushOn, setPushOn] = useState(false);
  const pushReady = hydrated && Boolean(vapidPublicKey());

  useEffect(() => {
    if (!hydrated || !enabled) return;
    let cancel = false;
    void currentPushEndpoint().then((endpoint) => {
      if (!cancel) setPushOn(Boolean(endpoint));
    });
    return () => {
      cancel = true;
    };
  }, [hydrated, enabled]);

  const readyCount = useMemo(
    () => wines.filter((w) => isInDrinkWindow(w)).length,
    [wines]
  );
  const peakWines = useMemo(
    () => wines.filter((w) => drinkStatus(w) === "peak"),
    [wines]
  );
  const peakCount = peakWines.length;

  // Local peak pings stay as the fallback when push is not subscribed.
  useEffect(() => {
    if (!enabled || perm !== "granted" || pushOn) return;
    if (typeof window === "undefined") return;

    const currentIds = new Set(peakWines.map((w) => wineIdentityKey(w)));
    const previous = readPeakIds();

    if (previous.size === 0 && currentIds.size > 0) {
      writePeakIds(currentIds);
      return;
    }

    const newcomers = peakWines.filter((w) => !previous.has(wineIdentityKey(w)));
    writePeakIds(currentIds);
    if (newcomers.length === 0) return;

    let lastPeak = 0;
    try {
      lastPeak = Number(localStorage.getItem(LAST_PEAK_KEY) || "0");
    } catch {
      lastPeak = 0;
    }
    if (Date.now() - lastPeak < PEAK_COOLDOWN_MS) return;

    const names = newcomers
      .slice(0, 2)
      .map((w) => w.name)
      .filter(Boolean);
    const title = t("notify.peakTitle");
    const body =
      newcomers.length === 1 && names[0]
        ? t("notify.peakBodyOne", { name: names[0] })
        : t("notify.peakBodyMany", {
            count: newcomers.length,
            names: names.join(", "),
          });

    void (async () => {
      try {
        await showLocalNotification(title, body);
        localStorage.setItem(LAST_PEAK_KEY, String(Date.now()));
      } catch {
        /* best-effort */
      }
    })();
  }, [enabled, perm, peakWines, pushOn, t]);

  useEffect(() => {
    if (!enabled || perm !== "granted" || pushOn || readyCount <= 0) return;
    if (typeof window === "undefined") return;

    let last = 0;
    try {
      last = Number(localStorage.getItem(LAST_DIGEST_KEY) || "0");
    } catch {
      last = 0;
    }
    if (Date.now() - last < WEEK_MS) return;

    const title = t("notify.drinkTitle");
    const body =
      peakCount > 0
        ? t("notify.drinkBodyPeak", {
            peak: peakCount,
            count: readyCount,
          })
        : t("notify.drinkBody", { count: readyCount });

    void (async () => {
      try {
        await showLocalNotification(title, body);
        localStorage.setItem(LAST_DIGEST_KEY, String(Date.now()));
      } catch {
        /* best-effort */
      }
    })();
  }, [enabled, perm, readyCount, peakCount, pushOn, t]);

  if (perm === "unsupported") return null;

  async function enable() {
    setBusy(true);
    try {
      const result = await Notification.requestPermission();
      setPerm(result);
      if (result !== "granted") return;
      setEnabledStored("1");
      writePeakIds(
        new Set(
          wines
            .filter((w) => drinkStatus(w) === "peak")
            .map((w) => wineIdentityKey(w))
        )
      );
      localStorage.removeItem(LAST_DIGEST_KEY);
      localStorage.removeItem(LAST_PEAK_KEY);
      if (vapidPublicKey()) {
        const ok = await subscribePush(locale).catch(() => false);
        setPushOn(ok);
        if (ok) track("push_enabled");
      }
    } finally {
      setBusy(false);
    }
  }

  async function disable() {
    setBusy(true);
    try {
      const hadPush = pushOn || Boolean(await currentPushEndpoint());
      await unsubscribePush();
      setPushOn(false);
      setEnabledStored(null);
      if (hadPush) track("push_disabled");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="rounded-[10px] border border-[var(--line)] bg-[rgba(255,252,247,0.65)] px-3 py-3">
      <p className="text-[11px] uppercase tracking-[0.14em] text-ink-soft">
        {t("notify.label")}
      </p>
      <p className="mt-1 text-sm text-ink">
        {t(pushReady ? "notify.leadPush" : "notify.lead")}
      </p>
      {peakCount > 0 ? (
        <p className="mt-1 text-xs text-ink-soft">
          {t("notify.peakNow", { count: peakCount })}
        </p>
      ) : readyCount > 0 ? (
        <p className="mt-1 text-xs text-ink-soft">
          {t("notify.readyNow", { count: readyCount })}
        </p>
      ) : null}
      <div className="mt-2.5 flex flex-wrap gap-2">
        {enabled && perm === "granted" ? (
          <button
            type="button"
            className="btn btn-ghost min-h-[40px] border border-[var(--line)] px-3 text-sm"
            disabled={busy}
            onClick={() => void disable()}
          >
            {t("notify.disable")}
          </button>
        ) : (
          <button
            type="button"
            className="btn btn-primary min-h-[40px] px-3 text-sm"
            disabled={busy || perm === "denied"}
            onClick={() => void enable()}
          >
            {perm === "denied" ? t("notify.denied") : t("notify.enable")}
          </button>
        )}
      </div>
    </section>
  );
}
