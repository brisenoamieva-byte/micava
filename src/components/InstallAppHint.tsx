"use client";

import { useEffect, useState } from "react";
import { useT } from "@/lib/i18n";

type BeforeInstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};

function isIos() {
  if (typeof navigator === "undefined") return false;
  return /iphone|ipad|ipod/i.test(navigator.userAgent);
}

function isStandalone() {
  if (typeof window === "undefined") return false;
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    // iOS Safari
    Boolean((navigator as Navigator & { standalone?: boolean }).standalone)
  );
}

/**
 * Soft prompt: Android/Chrome install, or iOS “Add to Home Screen” tip.
 */
export function InstallAppHint() {
  const t = useT();
  const [deferred, setDeferred] = useState<BeforeInstallPromptEvent | null>(
    null
  );
  const [showIosTip, setShowIosTip] = useState(false);
  const [dismissed, setDismissed] = useState(true);

  useEffect(() => {
    if (isStandalone()) return;
    // Desktop: don't inject a banner (causes a vertical jump on load).
    const desktop =
      window.matchMedia("(pointer: fine)").matches &&
      window.matchMedia("(hover: hover)").matches;
    if (desktop) return;

    const key = "micava.install.dismissed";
    if (localStorage.getItem(key) === "1") return;
    setDismissed(false);

    const onBip = (e: Event) => {
      e.preventDefault();
      setDeferred(e as BeforeInstallPromptEvent);
    };
    window.addEventListener("beforeinstallprompt", onBip);

    if (isIos()) setShowIosTip(true);

    return () => window.removeEventListener("beforeinstallprompt", onBip);
  }, []);

  function dismiss() {
    localStorage.setItem("micava.install.dismissed", "1");
    setDismissed(true);
    setDeferred(null);
    setShowIosTip(false);
  }

  async function install() {
    if (!deferred) return;
    await deferred.prompt();
    await deferred.userChoice;
    dismiss();
  }

  if (dismissed) return null;
  if (!deferred && !showIosTip) return null;

  return (
    <div className="mt-4 rounded-[12px] border border-[rgba(110,31,44,0.22)] bg-[rgba(110,31,44,0.06)] p-3.5 sm:p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <p className="text-base font-medium text-ink">{t("install.homeTitle")}</p>
          {deferred ? (
            <p className="mt-1 text-sm leading-relaxed text-ink-soft">
              {t("install.androidBody")}
            </p>
          ) : (
            <p className="mt-1 text-sm leading-relaxed text-ink-soft">
              {t("install.iosBody")}
            </p>
          )}
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {deferred ? (
            <button
              type="button"
              className="btn btn-primary min-h-[48px] px-4 text-base"
              onClick={() => void install()}
            >
              {t("install.installButton")}
            </button>
          ) : null}
          <button
            type="button"
            className="min-h-[48px] px-3 text-base text-ink-soft hover:text-ink"
            onClick={dismiss}
          >
            {t("guide.skip")}
          </button>
        </div>
      </div>
    </div>
  );
}
