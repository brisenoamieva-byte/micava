"use client";

import type { ReactNode } from "react";
import { useT } from "@/lib/i18n";

type Scene = "scan" | "story" | "map";

type Props = {
  scene?: Scene;
  /** Compact for step grid; default is hero-scale. */
  size?: "hero" | "step";
  className?: string;
};

function PhoneChrome({
  children,
  size,
  className = "",
}: {
  children: ReactNode;
  size: "hero" | "step";
  className?: string;
}) {
  const hero = size === "hero";
  return (
    <div
      className={[
        "landing-phone relative mx-auto overflow-hidden border border-[rgba(18,16,14,0.18)] bg-[var(--surface-solid)] shadow-[var(--shadow)]",
        hero
          ? "w-[min(100%,280px)] rounded-[2rem] sm:w-[300px]"
          : "w-full max-w-[220px] rounded-[1.35rem]",
        className,
      ]
        .filter(Boolean)
        .join(" ")}
      aria-hidden={true}
    >
      <div
        className={[
          "mx-auto mt-2 rounded-full bg-[rgba(18,16,14,0.2)]",
          hero ? "h-1.5 w-16" : "h-1 w-12",
        ].join(" ")}
      />
      <div className={hero ? "px-3 pb-3 pt-2" : "px-2.5 pb-2.5 pt-1.5"}>
        {children}
      </div>
    </div>
  );
}

function ScanScene({ compact }: { compact?: boolean }) {
  const t = useT();
  return (
    <div className="space-y-2">
      <p className="text-[10px] uppercase tracking-[0.14em] text-[var(--wine)]">
        {t("landing.previewScanLabel")}
      </p>
      <div
        className={[
          "relative overflow-hidden rounded-[12px] border border-[var(--line)]",
          compact ? "aspect-[4/3]" : "aspect-[3/4]",
        ].join(" ")}
      >
        <div className="absolute inset-0 bg-[linear-gradient(160deg,#3a2a28_0%,#6a1a28_45%,#2f4234_100%)] opacity-90" />
        <div className="absolute inset-[18%] rounded-[8px] border border-dashed border-[rgba(255,252,247,0.45)]" />
        <p className="absolute bottom-2 left-2 right-2 text-center text-[10px] text-[rgba(255,252,247,0.9)]">
          {t("landing.previewScanHint")}
        </p>
      </div>
      <div className="rounded-[10px] bg-[rgba(110,31,44,0.08)] px-2.5 py-2">
        <p className="text-[11px] font-medium text-ink">Catena Malbec</p>
        <p className="text-[10px] text-ink-soft">Mendoza · 2021</p>
      </div>
    </div>
  );
}

function StoryScene({ compact }: { compact?: boolean }) {
  const t = useT();
  return (
    <div className="space-y-2">
      <p className="text-[10px] uppercase tracking-[0.14em] text-[var(--wine)]">
        {t("landing.previewStoryLabel")}
      </p>
      <div className="rounded-[10px] border border-[var(--line)] bg-[rgba(255,252,247,0.7)] px-2.5 py-2">
        <p className="text-[12px] font-medium text-ink">Catena Malbec</p>
        <p className="text-[10px] text-ink-soft">Bodega Catena · 2021</p>
      </div>
      <div className="tale-hook rounded-[10px] px-2.5 py-2.5">
        <p className="tale-hook-label text-[9px] uppercase tracking-[0.14em]">
          {t("landing.previewHookLabel")}
        </p>
        <p
          className={[
            "display mt-1 leading-snug text-ink",
            compact ? "text-[0.95rem]" : "text-[1.05rem]",
          ].join(" ")}
        >
          {t("landing.previewHook")}
        </p>
      </div>
      {!compact ? (
        <p className="text-[11px] leading-relaxed text-ink-soft">
          {t("landing.previewStoryBody")}
        </p>
      ) : null}
    </div>
  );
}

function MapScene({ compact }: { compact?: boolean }) {
  const t = useT();
  const cells = [
    "A1",
    "A2",
    "·",
    "B1",
    "·",
    "B3",
    "·",
    "C2",
    "C3",
  ];
  return (
    <div className="space-y-2">
      <p className="text-[10px] uppercase tracking-[0.14em] text-[var(--wine)]">
        {t("landing.previewMapLabel")}
      </p>
      <p className="text-[11px] font-medium text-ink">
        {t("landing.previewMapTitle")}
      </p>
      <div
        className={[
          "grid grid-cols-3 gap-1.5",
          compact ? "" : "gap-2",
        ].join(" ")}
      >
        {cells.map((label, i) => {
          const filled = label !== "·";
          return (
            <div
              key={`${label}-${i}`}
              className={[
                "flex items-center justify-center rounded-[8px] border text-[10px]",
                compact ? "aspect-square" : "min-h-[2.4rem]",
                filled
                  ? "border-[rgba(110,31,44,0.35)] bg-[rgba(110,31,44,0.12)] font-medium text-[var(--wine-deep)]"
                  : "border-[var(--line)] bg-[rgba(255,252,247,0.5)] text-ink-soft",
              ].join(" ")}
            >
              {filled ? label : "+"}
            </div>
          );
        })}
      </div>
      <p className="text-[10px] text-ink-soft">{t("landing.previewMapHint")}</p>
    </div>
  );
}

export function LandingProductPreview({
  scene = "story",
  size = "hero",
  className = "",
}: Props) {
  const compact = size === "step";
  return (
    <PhoneChrome size={size} className={className}>
      {scene === "scan" ? <ScanScene compact={compact} /> : null}
      {scene === "story" ? <StoryScene compact={compact} /> : null}
      {scene === "map" ? <MapScene compact={compact} /> : null}
    </PhoneChrome>
  );
}
