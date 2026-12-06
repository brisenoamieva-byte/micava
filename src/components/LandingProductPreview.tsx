"use client";

import type { ReactNode } from "react";
import { CountryFlag } from "@/components/CountryFlag";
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
          : "flex h-[22.5rem] w-full flex-col rounded-[1.35rem]",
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
      <div
        className={
          hero
            ? "px-3 pb-3 pt-2"
            : "flex min-h-0 flex-1 flex-col px-2.5 pb-2.5 pt-1.5"
        }
      >
        {children}
      </div>
    </div>
  );
}

function ExampleBottle() {
  return (
    <svg
      viewBox="0 0 100 190"
      className="pointer-events-none absolute left-1/2 top-[46%] h-[88%] w-auto -translate-x-1/2 -translate-y-1/2"
      aria-hidden
    >
      <rect x="34" y="4" width="32" height="7" rx="2" fill="#2a0c14" />
      <path
        fill="#3d121c"
        d="M40 10h20v26c7 2 12 9 12 18v10H28V54c0-9 5-16 12-18V10z"
      />
      <path
        fill="#5c1a28"
        d="M20 64h60c7 12 12 28 12 48v48c0 16-14 24-42 24S8 176 8 160v-48c0-20 5-36 12-48z"
      />
      <path
        fill="rgba(255,252,247,0.16)"
        d="M26 78c-1 18-1 48 2 78 10 2 18 2 24-1 2-26 1-54-2-78-8-2-16-2-24 1z"
      />
      <rect x="30" y="102" width="40" height="48" rx="2" fill="#f4efe6" />
      <rect x="36" y="110" width="20" height="3" rx="1" fill="#7a1929" />
      <rect x="36" y="118" width="28" height="2" fill="#1c1416" opacity="0.35" />
      <rect x="36" y="124" width="24" height="2" fill="#1c1416" opacity="0.22" />
      <rect x="36" y="134" width="16" height="7" rx="1" fill="#7a1929" />
    </svg>
  );
}

function ScanScene({ compact }: { compact?: boolean }) {
  const t = useT();
  return (
    <div className={compact ? "flex h-full min-h-0 flex-col gap-2" : "space-y-2"}>
      <p className="text-[10px] uppercase tracking-[0.14em] text-[var(--wine)]">
        {t("landing.previewScanLabel")}
      </p>
      <div
        className={[
          "relative overflow-hidden rounded-[12px] border border-[var(--line)]",
          compact ? "min-h-0 flex-1" : "aspect-[3/4]",
        ].join(" ")}
      >
        <div className="absolute inset-0 bg-[linear-gradient(160deg,#3a2a28_0%,#6a1a28_45%,#2f4234_100%)]" />
        <ExampleBottle />
        <div className="absolute inset-[18%] rounded-[8px] border border-dashed border-[rgba(255,252,247,0.55)]" />
        <p className="absolute bottom-2.5 left-2 right-2 z-10 text-center text-[13px] text-[rgba(255,252,247,0.95)] [text-shadow:0_1px_2px_rgba(28,12,16,0.65)]">
          {t("landing.previewScanHint")}
        </p>
      </div>
      <div className="flex items-center gap-2.5 rounded-[10px] bg-[rgba(110,31,44,0.08)] px-2.5 py-2.5">
        <CountryFlag country="Argentina" size="sm" />
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-medium text-ink">Catena Malbec</p>
          <p className="truncate text-xs text-ink-soft">Mendoza · 2021</p>
        </div>
        <p className="shrink-0 text-sm font-medium tabular-nums text-ink">4.6</p>
      </div>
    </div>
  );
}

function StoryScene({ compact }: { compact?: boolean }) {
  const t = useT();
  return (
    <div className={compact ? "flex h-full min-h-0 flex-col gap-2" : "space-y-2"}>
      <p className="text-[10px] uppercase tracking-[0.14em] text-[var(--wine)]">
        {t("landing.previewStoryLabel")}
      </p>
      <div className="flex items-center gap-2.5 rounded-[10px] border border-[var(--line)] bg-[rgba(255,252,247,0.7)] px-2.5 py-2.5">
        <CountryFlag country="Argentina" size="sm" />
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-medium text-ink">Catena Malbec</p>
          <p className="truncate text-xs text-ink-soft">Bodega Catena · 2021</p>
        </div>
        <p className="shrink-0 text-sm font-medium tabular-nums text-ink">4.6</p>
      </div>
      <div
        className={[
          "tale-hook flex flex-col rounded-[10px]",
          compact ? "min-h-0 flex-1" : "",
        ].join(" ")}
      >
        <p className="tale-hook-label text-[11px] uppercase tracking-[0.14em]">
          {t("landing.previewHookLabel")}
        </p>
        <p
          className={[
            "display mt-2 leading-snug text-ink",
            compact ? "text-[1.35rem]" : "text-[1.15rem]",
          ].join(" ")}
        >
          {t("landing.previewHook")}
        </p>
        <p className="mt-auto pt-4 text-sm leading-relaxed text-ink-soft">
          {t("landing.previewStoryBody")}
        </p>
      </div>
    </div>
  );
}

const PREVIEW_SLOTS: Array<{
  name: string;
  country: string;
  rating: string;
  accent: string;
  top: string;
  dot: string;
} | null> = [
  {
    name: "Catena",
    country: "Argentina",
    rating: "4.6",
    accent: "#6a1a28",
    top: "var(--wine)",
    dot: "bg-[var(--wine)]",
  },
  {
    name: "Rioja",
    country: "España",
    rating: "4.2",
    accent: "#6a1a28",
    top: "var(--leaf)",
    dot: "bg-[var(--leaf)]",
  },
  null,
  {
    name: "Barolo",
    country: "Italia",
    rating: "4.8",
    accent: "#6a1a28",
    top: "#3a6a8c",
    dot: "bg-[#3a6a8c]",
  },
  null,
  {
    name: "Margaux",
    country: "Francia",
    rating: "4.5",
    accent: "#6a1a28",
    top: "var(--leaf)",
    dot: "bg-[var(--leaf)]",
  },
  null,
  {
    name: "Casilla",
    country: "Chile",
    rating: "4.0",
    accent: "#6a1a28",
    top: "var(--oak)",
    dot: "bg-[var(--oak)]",
  },
  {
    name: "Álamos",
    country: "Argentina",
    rating: "4.1",
    accent: "#6a1a28",
    top: "var(--leaf)",
    dot: "bg-[var(--leaf)]",
  },
];

function MapScene({ compact }: { compact?: boolean }) {
  const t = useT();
  return (
    <div className={compact ? "flex h-full min-h-0 flex-col gap-2" : "space-y-2"}>
      <p className="text-[10px] uppercase tracking-[0.14em] text-[var(--wine)]">
        {t("landing.previewMapLabel")}
      </p>
      <p className="text-[11px] font-medium text-ink">
        {t("landing.previewMapTitle")}
      </p>
      <div
        className={[
          "grid grid-cols-3 gap-1.5",
          compact ? "min-h-0 flex-1 grid-rows-3" : "gap-2",
        ].join(" ")}
      >
        {PREVIEW_SLOTS.map((wine, i) =>
          wine ? (
            <div
              key={wine.name}
              className="relative flex min-h-0 flex-col justify-center gap-1 overflow-hidden rounded-[8px] border border-[rgba(122,36,48,0.18)] bg-[linear-gradient(160deg,rgba(122,36,48,0.14),rgba(255,252,247,0.55))] px-1.5 py-1.5"
              style={{
                borderLeftColor: wine.accent,
                borderLeftWidth: 3,
                borderTopColor: wine.top,
                borderTopWidth: 2,
              }}
            >
              <span
                className={[
                  "pointer-events-none absolute right-1.5 top-1.5 h-2 w-2 rounded-full",
                  wine.dot,
                ].join(" ")}
              />
              <CountryFlag country={wine.country} size="sm" />
              <span className="block truncate text-[13px] font-semibold leading-tight text-ink">
                {wine.name}
              </span>
              <span className="block text-[13px] font-medium tabular-nums leading-none text-ink">
                {wine.rating}
              </span>
            </div>
          ) : (
            <div
              key={`empty-${i}`}
              className="flex min-h-[2.4rem] items-center justify-center rounded-[8px] border border-[var(--line)] bg-[rgba(255,252,247,0.5)] text-lg text-ink-soft"
            >
              +
            </div>
          )
        )}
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
