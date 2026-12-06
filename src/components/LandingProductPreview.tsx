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
      viewBox="0 0 140 248"
      className="pointer-events-none absolute left-1/2 top-[44%] h-[92%] w-auto -translate-x-1/2 -translate-y-1/2"
      aria-hidden
    >
      <defs>
        <linearGradient id="lp-glass" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#1a0a0e" />
          <stop offset="0.16" stopColor="#6a2432" />
          <stop offset="0.38" stopColor="#2c1018" />
          <stop offset="0.62" stopColor="#4a1824" />
          <stop offset="0.84" stopColor="#14080c" />
          <stop offset="1" stopColor="#3a1520" />
        </linearGradient>
        <linearGradient id="lp-foil" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#8d3544" />
          <stop offset="0.45" stopColor="#5c1a28" />
          <stop offset="1" stopColor="#3a1018" />
        </linearGradient>
        <linearGradient id="lp-label" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#fbf6ee" />
          <stop offset="1" stopColor="#e6d8c4" />
        </linearGradient>
      </defs>
      <ellipse cx="70" cy="234" rx="38" ry="7" fill="rgba(0,0,0,0.38)" />
      <path
        fill="url(#lp-glass)"
        d="M60 22h20v44c16 12 26 28 28 48v92c0 20-18 28-38 28s-38-8-38-28V114c2-20 12-36 28-48V22z"
      />
      <path
        fill="rgba(255,252,247,0.22)"
        d="M46 124c-1 22-1 58 3 86 6 1 10 1 14-1 1-28 0-58-2-86-5-1-10-1-15 1z"
      />
      <path
        fill="none"
        stroke="rgba(255,252,247,0.28)"
        strokeWidth="1.4"
        strokeLinecap="round"
        d="M108 128c2 24 2 52-1 78"
      />
      <rect x="58" y="8" width="24" height="28" rx="3" fill="url(#lp-foil)" />
      <rect x="58" y="30" width="24" height="2.2" fill="#c4a574" />
      <rect x="64" y="12" width="3" height="16" rx="1" fill="rgba(255,252,247,0.28)" />
      <rect x="44" y="128" width="52" height="68" rx="1.5" fill="url(#lp-label)" />
      <rect
        x="46.2"
        y="130.2"
        width="47.6"
        height="63.6"
        rx="1"
        fill="none"
        stroke="#c4a574"
        strokeWidth="0.7"
      />
      <circle cx="70" cy="142" r="5.5" fill="none" stroke="#7a1929" strokeWidth="0.8" />
      <path
        d="M70 138.2l1.3 2.6 2.8.4-2 2 .5 2.8-2.6-1.4-2.6 1.4.5-2.8-2-2 2.8-.4z"
        fill="#7a1929"
      />
      <text
        x="70"
        y="158"
        textAnchor="middle"
        fill="#7a1929"
        fontSize="6.2"
        letterSpacing="1.6"
        fontFamily="var(--font-outfit), Nunito, sans-serif"
      >
        CATENA
      </text>
      <text
        x="70"
        y="172"
        textAnchor="middle"
        fill="#1c1416"
        fontSize="11"
        fontFamily="var(--font-cormorant), Literata, Georgia, serif"
      >
        Malbec
      </text>
      <text
        x="70"
        y="184"
        textAnchor="middle"
        fill="#1c1416"
        fontSize="6"
        letterSpacing="0.8"
        opacity="0.7"
        fontFamily="var(--font-outfit), Nunito, sans-serif"
      >
        MENDOZA · 2021
      </text>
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
        <div className="absolute inset-0 bg-[#140c0e]" />
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_50%_42%,rgba(196,148,110,0.42)_0%,rgba(90,24,36,0.28)_38%,rgba(8,4,6,0.15)_72%)]" />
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
